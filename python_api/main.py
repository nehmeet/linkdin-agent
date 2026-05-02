"""FastAPI wrapper exposing the Python AI engine as HTTP endpoints.

This is the sole bridge between the Node.js Express server and all
Python-side logic (LangGraph, FAISS, auth, scheduling).  Express
proxies AI calls here; React never talks to this directly.

Run:  PYTHONPATH=. uvicorn python_api.main:app --host 0.0.0.0 --port 8000 --reload
"""

import logging
import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ── Layer-1 imports (read-only, never modified) ─────────────────────
from agent.graph import graph
from config.settings import settings
from database.db import init_db, get_session
from database.models import Post
from sqlmodel import select
from memory.faiss_store import PostFAISSStore
from memory.scraper import parse_pasted_posts, parse_csv_export
from scheduler.linkedin_poster import publish_post
from auth.oauth import (
    get_stored_token,
    is_authenticated,
    revoke_token,
    save_manual_token,
    start_oauth_flow,
    exchange_code_for_token,
)
from auth.webhook_auth import (
    save_webhook_auth,
    get_auth_method,
    get_webhook_url
)
from scheduler.client import dispatch

# ── Logging ─────────────────────────────────────────────────────────
logger = logging.getLogger("python_api")


# ====================================================================
#  Pydantic request / response models
# ====================================================================

class StartRequest(BaseModel):
    user_idea: str
    thread_id: str


class FeedbackRequest(BaseModel):
    thread_id: str
    feedback: str


class SelectDraftRequest(BaseModel):
    thread_id: str
    draft_index: int  # 0, 1, or 2
    custom_text: Optional[str] = None


class ApproveRequest(BaseModel):
    thread_id: str
    scheduled_at: str  # ISO 8601


class PublishNowRequest(BaseModel):
    text: str
    thread_id: Optional[str] = None


class BuildIndexRequest(BaseModel):
    posts: List[str]


class WebhookAuthRequest(BaseModel):
    webhook_url: str


class OAuthStartRequest(BaseModel):
    client_id: str
    client_secret: str
    redirect_uri: str


class OAuthCallbackRequest(BaseModel):
    code: str


class AgentStateResponse(BaseModel):
    thread_id: str
    status: str
    drafts: List[str]
    selected_draft: Optional[str]
    style_summary: str
    feedback_history: List[dict]
    iteration_count: int
    error_message: Optional[str]


# ====================================================================
#  App initialisation
# ====================================================================

app = FastAPI(
    title="LinkedIn Agent – AI Engine",
    version="1.0.0",
    docs_url="/ai/docs",
    redoc_url="/ai/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi.security import APIKeyHeader
from fastapi.responses import JSONResponse
from fastapi import Request
import os

api_key_header = APIKeyHeader(name="X-Internal-Key", auto_error=False)

@app.middleware("http")
async def verify_internal_api_key(request: Request, call_next):
    """Enforce internal API key validation preventing raw public access."""
    internal_key = os.getenv("INTERNAL_API_KEY")
    if request.url.path == "/api/health" and not internal_key:
        return await call_next(request)

    if internal_key:
        provided_key = request.headers.get("X-Internal-Key")
        if not provided_key or provided_key != internal_key:
            return JSONResponse(
                status_code=403,
                content={"detail": "Forbidden: Invalid X-Internal-Key"}
            )

    return await call_next(request)

# Module-level FAISS store singleton (shared across requests)
faiss_store = PostFAISSStore()


@app.on_event("startup")
def on_startup():
    """Bootstrap database tables and eagerly load the FAISS index."""
    init_db()
    try:
        faiss_store.load_index()
        logger.info(f"FAISS index loaded – {len(faiss_store)} posts in memory.")
    except FileNotFoundError:
        logger.warning(
            "FAISS index not found on disk – run /api/memory/build-index "
            "or /api/memory/build-index-csv to create one."
        )


# ====================================================================
#  Helpers
# ====================================================================

def _cfg(thread_id: str) -> dict:
    """Return the configurable dict expected by LangGraph."""
    return {"configurable": {"thread_id": thread_id}}


def _state_to_response(thread_id: str, state: dict) -> AgentStateResponse:
    """Convert a raw LangGraph state dict into a serialisable response."""
    return AgentStateResponse(
        thread_id=thread_id,
        status=state.get("status", "unknown"),
        drafts=state.get("drafts", []),
        selected_draft=state.get("selected_draft"),
        style_summary=state.get("style_summary", ""),
        feedback_history=state.get("feedback_history", []),
        iteration_count=state.get("iteration_count", 0),
        error_message=state.get("error_message"),
    )


def _get_current_state(thread_id: str) -> dict:
    """Fetch the current LangGraph state for a thread (may be empty)."""
    try:
        snapshot = graph.get_state(_cfg(thread_id))
        return snapshot.values if snapshot and snapshot.values else {}
    except Exception as e:
        logger.error(f"Failed to fetch current state for {thread_id}: {e}", exc_info=True)
        return {}


# ====================================================================
#  Agent endpoints
# ====================================================================

@app.post("/ai/generate", response_model=AgentStateResponse)
def generate(req: StartRequest):
    """Kick off a brand-new generation thread.

    Runs:  START → retrieve → generate → (interrupt before await_feedback)
    """
    try:
        result = graph.invoke(
            {"user_idea": req.user_idea},
            _cfg(req.thread_id),
        )
        return _state_to_response(req.thread_id, result)
    except Exception as e:
        logger.error(f"/ai/generate failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/ai/refine", response_model=AgentStateResponse)
def refine(req: FeedbackRequest):
    """Send user feedback and receive 3 refined drafts.

    Resumes the graph from the await_feedback interrupt, passes the
    new feedback via ``feedback_history``, and blocks until the next
    interrupt (another await_feedback).
    """
    try:
        fb_msg = {
            "role": "user",
            "content": req.feedback.strip(),
            "timestamp": datetime.utcnow().isoformat(),
        }
        result = graph.invoke(
            {"feedback_history": [fb_msg]},
            _cfg(req.thread_id),
        )
        return _state_to_response(req.thread_id, result)
    except Exception as e:
        logger.error(f"/ai/refine failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/ai/select-draft", response_model=AgentStateResponse)
def select_draft(req: SelectDraftRequest):
    """Lock-in a draft by index (0-2) and advance to the HITL gate.

    Steps:
    1.  Read current drafts from the graph state.
    2.  Validate the index.
    3.  ``update_state`` with ``selected_draft``.
    4.  ``invoke(None)`` to resume – refine sees the selection,
        returns ``awaiting_approval``, conditional edge routes to
        ``hitl_gate``, which is blocked by ``interrupt_before``.
    """
    try:
        state = _get_current_state(req.thread_id)
        drafts = state.get("drafts", [])

        if not drafts:
            raise HTTPException(
                status_code=400,
                detail="No drafts available. Run /ai/generate first.",
            )
        if req.draft_index < 0 or req.draft_index >= len(drafts):
            raise HTTPException(
                status_code=400,
                detail=f"draft_index must be 0-{len(drafts) - 1}.",
            )

        chosen = drafts[req.draft_index]
        cfg = _cfg(req.thread_id)

        graph.update_state(cfg, {"selected_draft": chosen})
        result = graph.invoke(None, cfg)

        return _state_to_response(req.thread_id, result)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/ai/select-draft failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/ai/approve", response_model=AgentStateResponse)
def approve(req: ApproveRequest):
    """Final approval – advance through HITL gate → schedule → END.

    After the graph completes, the scheduler ``dispatch()`` is called
    to either publish immediately or queue the post for later.
    """
    try:
        state = _get_current_state(req.thread_id)
        selected = state.get("selected_draft")

        if not selected:
            raise HTTPException(
                status_code=400,
                detail="No draft selected. Call /ai/select-draft first.",
            )

        cfg = _cfg(req.thread_id)

        # Satisfy hitl_gate pre-conditions
        graph.update_state(cfg, {
            "status": "awaiting_approval",
            "scheduled_at": req.scheduled_at,
            "selected_draft": selected,
        })

        # Resume graph: hitl_gate → schedule → END
        result = graph.invoke(None, cfg)

        # If the graph finished cleanly, dispatch to the real poster (immediate or scheduled)
        if result.get("status") != "error":
            dispatch_result = dispatch(
                thread_id=req.thread_id,
                selected_draft=selected,
                scheduled_at=req.scheduled_at,
            )
            # Merge dispatch info into the response
            if dispatch_result.get("status") == "posted":
                result["status"] = "posted"
            result["dispatch"] = dispatch_result

        return _state_to_response(req.thread_id, result)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/ai/approve failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/ai/status/{thread_id}", response_model=AgentStateResponse)
def get_status(thread_id: str):
    """Return the current LangGraph state for a thread."""
    state = _get_current_state(thread_id)
    if not state:
        raise HTTPException(status_code=404, detail="Thread not found.")
    return _state_to_response(thread_id, state)


# ====================================================================
#  Express-facing agent endpoints  (/api/agent/*)
# ====================================================================

@app.post("/api/agent/start", response_model=AgentStateResponse)
def agent_start(req: StartRequest):
    """Start a new generation thread with a fully initialised AgentState.

    1. Build the initial state dict with all AgentState fields at defaults.
    2. Invoke the graph  →  START → retrieve → generate → pause at
       the ``await_feedback`` interrupt.
    3. Read back the checkpointed state and return it.
    """
    try:
        # Input validation
        if not req.user_idea or not req.user_idea.strip():
            raise HTTPException(status_code=400, detail="user_idea is required and cannot be empty")
        
        if not req.thread_id or not req.thread_id.strip():
            raise HTTPException(status_code=400, detail="thread_id is required")
        
        initial_state = {
            "user_idea": req.user_idea.strip(),
            "retrieved_posts": [],
            "style_summary": "",
            "drafts": [],
            "selected_draft": None,
            "feedback_history": [],
            "iteration_count": 0,
            "status": "retrieving",
            "error_message": None,
            "scheduled_at": None,
            "thread_id": req.thread_id,
            "post_db_id": None,
        }

        cfg = _cfg(req.thread_id)
        logger.info(f"Starting agent for thread {req.thread_id} with idea: {req.user_idea[:50]}...")
        
        # Invoke graph (may take time if LLM is slow)
        try:
            graph.invoke(initial_state, config=cfg)
        except Exception as invoke_err:
            logger.warning(f"Graph invoke error for {req.thread_id}: {invoke_err}")
            # Still try to return what state we have
            snapshot = graph.get_state(cfg)
            state = snapshot.values if snapshot and snapshot.values else initial_state
            state["error_message"] = f"Generation error: {str(invoke_err)[:100]}"
            return _state_to_response(req.thread_id, state)

        # Read the authoritative post-interrupt state from the checkpoint
        snapshot = graph.get_state(cfg)
        state = snapshot.values if snapshot and snapshot.values else initial_state
        
        logger.info(f"Agent created {len(state.get('drafts', []))} drafts for thread {req.thread_id}")
        return _state_to_response(req.thread_id, state)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/agent/start failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to start agent: {str(e)[:100]}")


@app.get("/api/agent/state/{thread_id}", response_model=AgentStateResponse)
def agent_state(thread_id: str):
    """Return the current LangGraph checkpoint state for a thread."""
    try:
        snapshot = graph.get_state(_cfg(thread_id))
        if not snapshot or not snapshot.values:
            raise HTTPException(status_code=404, detail="Thread not found.")
        return _state_to_response(thread_id, snapshot.values)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/agent/state failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/agent/feedback", response_model=AgentStateResponse)
def agent_feedback(req: FeedbackRequest):
    """Resume graph execution to incorporate user feedback."""
    try:
        cfg = _cfg(req.thread_id)
        snapshot = graph.get_state(cfg)
        if not snapshot or not snapshot.values:
            raise HTTPException(status_code=404, detail="Thread not found.")
        if not req.feedback or not req.feedback.strip():
            raise HTTPException(status_code=400, detail="feedback is required")
        if len(req.feedback) > 10000:
            raise HTTPException(status_code=400, detail="feedback exceeds 10000 characters")

        existing_history = snapshot.values.get("feedback_history", [])
        fb_msg = {
            "role": "user",
            "content": req.feedback.strip(),
            "timestamp": datetime.utcnow().isoformat(),
        }

        graph.update_state(cfg, {"feedback_history": existing_history + [fb_msg]})
        graph.invoke(None, cfg)
        
        new_snapshot = graph.get_state(cfg)
        return _state_to_response(req.thread_id, new_snapshot.values)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/agent/feedback failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/agent/publish-now")
def agent_publish_now(req: PublishNowRequest):
    """Immediately attempt to publish provided text to LinkedIn."""
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="text is required")
    try:
        result = publish_post(text)
        status = result.get("status")
        message = result.get("message")
        if status != "posted":
            raise HTTPException(status_code=502, detail=message or "LinkedIn publish failed")
        return {"status": status, "message": message, "thread_id": req.thread_id}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/agent/publish-now failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/agent/select-draft", response_model=AgentStateResponse)
def api_agent_select_draft(req: SelectDraftRequest):
    """Select a draft and advance state to hitl_gate."""
    try:
        cfg = _cfg(req.thread_id)
        snapshot = graph.get_state(cfg)
        if not snapshot or not snapshot.values:
            raise HTTPException(status_code=404, detail="Thread not found.")
            
        state_vals = snapshot.values
        drafts = state_vals.get("drafts", [])
        if not drafts:
            raise HTTPException(status_code=400, detail="No drafts available.")
        if req.draft_index < 0 or req.draft_index >= len(drafts):
            raise HTTPException(status_code=400, detail="draft_index out of bounds.")
            
        selected = req.custom_text if req.custom_text is not None else drafts[req.draft_index]
        
        graph.update_state(cfg, {
            "selected_draft": selected,
            "status": "awaiting_approval"
        })
        
        graph.invoke(None, cfg)
        
        new_snapshot = graph.get_state(cfg)
        return _state_to_response(req.thread_id, new_snapshot.values)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/agent/select-draft failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


class ResetRequest(BaseModel):
    thread_id: str

@app.post("/api/agent/approve", response_model=AgentStateResponse)
def api_agent_approve(req: ApproveRequest):
    """Approve a selected draft and schedule/post to LinkedIn."""
    try:
        cfg = _cfg(req.thread_id)
        snapshot = graph.get_state(cfg)
        if not snapshot or not snapshot.values:
            raise HTTPException(status_code=404, detail="Thread not found.")
            
        state_vals = snapshot.values
        selected_draft = state_vals.get("selected_draft")
        status = state_vals.get("status")
        
        if not selected_draft:
            raise HTTPException(status_code=400, detail="No selected_draft found.")
        if status != "awaiting_approval":
            raise HTTPException(status_code=400, detail="Status must be awaiting_approval.")
            
        graph.update_state(cfg, {
            "scheduled_at": req.scheduled_at,
            "status": "awaiting_approval"
        })
        
        graph.invoke(None, cfg)
        
        if not settings.DEMO_MODE:
            dispatch_result = dispatch(
                req.thread_id,
                selected_draft,
                req.scheduled_at
            )
            
            final_snapshot = graph.get_state(cfg)
            new_state = final_snapshot.values
            if dispatch_result.get("status") == "posted":
                new_state["status"] = "posted"
                
            return _state_to_response(req.thread_id, new_state)
            
        final_snapshot = graph.get_state(cfg)
        return _state_to_response(req.thread_id, final_snapshot.values)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/agent/approve failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/agent/reset")
def api_agent_reset(req: ResetRequest):
    """Generate a clean thread context ID."""
    try:
        new_id = str(uuid.uuid4())
        return {"new_thread_id": new_id}
    except Exception as e:
        logger.error(f"/api/agent/reset failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ====================================================================
#  Memory / FAISS endpoints
# ====================================================================

@app.post("/api/memory/build-index")
def api_memory_build_index(req: BuildIndexRequest):
    """Parse, clean, embed, and index pasted posts into FAISS."""
    try:
        valid_posts = parse_pasted_posts(req.posts)
        faiss_store.build_index(valid_posts)
        return {"message": "Index built", "post_count": len(valid_posts)}
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"/api/memory/build-index failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/memory/build-index-csv")
async def api_memory_build_index_csv(file: UploadFile = File(...)):
    """Parse, clean, embed, and index posts from a CSV file uploaded."""
    try:
        contents = await file.read()
        valid_posts = parse_csv_export(contents)
        faiss_store.build_index(valid_posts)
        return {"message": "Index built from CSV", "post_count": len(valid_posts)}
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"/api/memory/build-index-csv failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/memory/status")
def api_memory_status():
    """Return the status of the FAISS index and the post count."""
    try:
        faiss_store.load_index()
        return {"indexed": True, "post_count": len(faiss_store)}
    except FileNotFoundError:
        return {"indexed": False, "post_count": 0}


# ====================================================================
#  Auth endpoints
# ====================================================================

@app.get("/api/auth/status")
def api_auth_status():
    """Return the current auth status according to exact format requested."""
    try:
        method = get_auth_method()
        if method == "webhook":
            url = get_webhook_url()
            return {"method": "webhook", "connected": url is not None, "user_id": "webhook_user"}
        else:
            return {"method": "none", "connected": False, "user_id": None}
    except Exception as e:
        logger.error(f"/api/auth/status failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/auth/webhook")
def api_auth_webhook(req: WebhookAuthRequest):
    """Save user webhook directly."""
    try:
        save_webhook_auth(req.webhook_url)
        return {"status": "saved"}
    except Exception as e:
        logger.error(f"/api/auth/webhook failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/auth/oauth/start")
def api_auth_oauth_start(req: OAuthStartRequest):
    """Mutate settings and start the OAuth 2.0 flow for LinkedIn API."""
    try:
        if not settings.LINKEDIN_CLIENT_ID or not settings.LINKEDIN_CLIENT_SECRET or not settings.LINKEDIN_REDIRECT_URI:
            raise HTTPException(status_code=500, detail="OAuth settings are not configured on the server")
        if (
            req.client_id != settings.LINKEDIN_CLIENT_ID
            or req.client_secret != settings.LINKEDIN_CLIENT_SECRET
            or req.redirect_uri != settings.LINKEDIN_REDIRECT_URI
        ):
            raise HTTPException(status_code=400, detail="OAuth settings mismatch with server configuration")

        auth_url = start_oauth_flow()
        return {"auth_url": auth_url}
    except Exception as e:
        logger.error(f"/api/auth/oauth/start failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/auth/oauth/callback")
def api_auth_oauth_callback(req: OAuthCallbackRequest):
    """Exchange code for auth token via LinkedIn flow."""
    try:
        exchange_code_for_token(req.code)
        return {"status": "connected"}
    except Exception as e:
        logger.error(f"/api/auth/oauth/callback failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/auth/disconnect")
def api_auth_disconnect():
    """Wipe tokens and cookies for LinkedIn API access."""
    try:
        revoke_token()
        return {"status": "disconnected"}
    except Exception as e:
        logger.error(f"/api/auth/disconnect failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ====================================================================
#  Posts endpoints
# ====================================================================

@app.get("/api/posts")
def api_posts_list(limit: int = 20, offset: int = 0):
    try:
        with get_session() as session:
            statement = select(Post).where(Post.is_deleted.is_(False)).order_by(Post.created_at.desc()).offset(offset).limit(limit)
            results = session.exec(statement).all()
            return [r.model_dump() for r in results]
    except Exception as e:
        logger.error(f"/api/posts failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to list posts: {str(e)}")

@app.get("/api/posts/{post_id}")
def api_post_get(post_id: int):
    try:
        with get_session() as session:
            post = session.get(Post, post_id)
            if not post or post.is_deleted:
                raise HTTPException(status_code=404, detail="Post not found")
            return post.model_dump()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/posts get failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to get post: {str(e)}")

@app.delete("/api/posts/{post_id}")
def api_post_delete(post_id: int):
    try:
        with get_session() as session:
            post = session.get(Post, post_id)
            if not post or post.is_deleted:
                raise HTTPException(status_code=404, detail="Post not found")
            post.is_deleted = True
            session.add(post)
            session.commit()
            logger.info(f"Post {post_id} soft-deleted")
            return {"status": "deleted", "post_id": post_id}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"/api/posts delete failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to delete post: {str(e)}")

# ====================================================================
#  Health
# ====================================================================

@app.get("/api/health")
def api_health_check():
    """Basic liveness probe."""
    return {
        "status": "ok",
        "llm_provider": settings.LLM_PROVIDER
    }

# ====================================================================
#  Entrypoint
# ====================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("python_api.main:app", host="0.0.0.0", port=8000, reload=True)
