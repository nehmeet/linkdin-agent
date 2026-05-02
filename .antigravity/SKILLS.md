# SKILLS.md — LinkedIn Agent: Architectural Contract
# Antigravity must read this file completely before writing any code.
# This document is the single source of truth for module boundaries,
# allowed imports, data flow, and design decisions.

---

## 0. Project Identity

**Name:** LinkedIn Content Agent
**Goal:** Autonomous LinkedIn post generation with FAISS-based style memory
         and a hard Human-in-the-Loop approval gate before any post goes live.
**Runtime targets:**
  - Local (Mac M1/M2): full OAuth + Ollama LLM + APScheduler worker
  - HuggingFace Spaces (deployed demo): Groq LLM + demo mode (no real posting)
**Budget:** $0. No paid APIs, no cloud databases, no managed queues.

---

## 1. Module Map & Strict Import Rules

Each module has exactly ONE responsibility. Cross-module imports follow
a strict directed acyclic graph. Violating these rules breaks the
separation of concerns and will cause Antigravity to fail the review step.

```
config/          ← imported by EVERYONE. No business logic here.
database/        ← imported by: agent/, scheduler/, app/
memory/          ← imported by: agent/nodes/retrieve.py ONLY
agent/           ← imported by: app/ ONLY
scheduler/       ← imported by: app/pages/03_approve.py ONLY
auth/            ← imported by: app/pages/01_onboarding.py ONLY
app/             ← top-level, imports from all others
kaggle/          ← STANDALONE notebooks. Zero imports from project modules.
```

**Hard import bans (never do these):**
- `memory/` must never import from `agent/`
- `scheduler/` must never import from `agent/` or `memory/`
- `auth/` must never import from `agent/` or `scheduler/`
- `kaggle/` notebooks must be self-contained — copy any shared logic inline
- No module imports from `app/` (app is always a leaf consumer)

---

## 2. Module Responsibilities (one paragraph each)

### `config/`
Owns ALL configuration and ALL prompt strings. `settings.py` uses
Pydantic BaseSettings to read from environment variables with sane
defaults. `prompts.py` contains every system prompt and user prompt
template as named constants. No business logic. No I/O. No LLM calls.

### `database/`
Owns SQLite schema via SQLModel. Two tables: `Post` (stores drafts,
approved text, status, thread_id) and `ScheduledJob` (job_id, post_id,
fire_at, status). Provides a `get_session()` context manager. Never
called directly from `memory/` or `auth/`.

### `memory/`
Owns the entire RAG pipeline. Four files, four responsibilities:
- `embedder.py` — sentence-transformer wrapper, device-aware (cuda/mps/cpu)
- `faiss_store.py` — index build, query, add_post (incremental update)
- `reranker.py` — cross-encoder reranking, top-k selection
- `scraper.py` — LinkedIn export parser, outputs List[str] of post texts
This module has NO knowledge of LangGraph, Streamlit, or the LLM.

### `agent/`
Owns the LangGraph state machine. `state.py` defines AgentState as a
TypedDict. `graph.py` compiles the DAG with `interrupt_before=["hitl_gate"]`.
Each file in `nodes/` is one graph node and one node only. The graph
singleton is created once and reused across Streamlit sessions.

### `auth/`
Owns OAuth 2.0 + PKCE flow and token lifecycle. Runs a temporary
localhost:8080 server for the callback. Stores tokens via OS keyring.
Never runs on HuggingFace Spaces — guarded by `settings.DEMO_MODE`.

### `scheduler/`
Owns APScheduler configuration and the LinkedIn posting API call.
`worker.py` is a standalone FastAPI process (not embedded in Streamlit).
`linkedin_poster.py` is the only file allowed to call the LinkedIn API.

### `app/`
Owns Streamlit UI only. Pages call into `agent/`, `memory/`, `auth/`,
and `scheduler/` — they never contain business logic themselves.
`theme.py` is the only file allowed to call `st.markdown(..., unsafe_allow_html=True)`.

### `kaggle/`
Three standalone Jupyter notebooks. Self-contained. They output two
artifacts that get committed to the repo: `memory/linkedin_index.faiss`
and `memory/posts_store.pkl`. Nothing else in the project is built on Kaggle.

---

## 3. AgentState — The Single Source of Truth

```python
# agent/state.py — do not add fields without updating this spec
from typing import TypedDict, Optional, List, Annotated, Literal
import operator

class AgentState(TypedDict):
    # Input
    user_idea: str                  # raw idea text from the user
    
    # Memory
    retrieved_posts: List[str]      # top-5 posts from FAISS+reranker
    style_summary: str              # 2-sentence LLM-generated style summary
    
    # Generation
    drafts: List[str]               # always exactly 3 strings
    selected_draft: Optional[str]   # set by user before HITL gate
    
    # Iteration
    feedback_history: Annotated[    # append-only, never overwrite
        List[dict], operator.add
    ]
    iteration_count: int            # max 8, enforced in refine.py
    
    # Control flow
    status: Literal[
        "retrieving",
        "generating",
        "awaiting_feedback",
        "awaiting_approval",
        "scheduled",
        "posted",
        "error"
    ]
    error_message: Optional[str]    # populated when status="error"
    
    # Scheduling
    scheduled_at: Optional[str]     # ISO 8601 string
    thread_id: str                  # LangGraph checkpoint key
    post_db_id: Optional[int]       # SQLite Post.id after save
```

Rules:
- `drafts` is always a list of exactly 3 strings. Never 1, never 2.
- `feedback_history` uses `Annotated[List, operator.add]` — items are
  appended, never replaced. This is how LangGraph accumulates conversation.
- `status` transitions are one-directional. Never go backwards except
  from `awaiting_feedback` → `generating` (the refinement loop).
- No node may read `scheduled_at` except `hitl_gate.py` and `checkpointer.py`.

---

## 4. LangGraph DAG — Node Execution Order

```
[START]
   │
   ▼
retrieve          (agent/nodes/retrieve.py)
   │
   ▼
generate          (agent/nodes/generate.py)
   │
   ▼
await_feedback    (agent/nodes/refine.py — sets status="awaiting_feedback")
   │
   ├── [feedback received] → generate (loop back, max 8 iterations)
   │
   └── [draft selected] ──▶ hitl_gate   ← interrupt_before fires HERE
                                │        Human must call graph.update_state()
                                │        before execution resumes
                                ▼
                            schedule    (agent/nodes/schedule.py)
                                │
                                ▼
                             [END]
```

**The HITL guarantee:** `graph.compile(interrupt_before=["hitl_gate"])`.
This is set at compile time in `agent/graph.py`. It is NOT a conditional
check in the node. The scheduler node is architecturally unreachable
without a human resuming the graph. Do not remove or soften this.

---

## 5. LLM Provider Abstraction

`config/settings.py` exposes `settings.LLM_PROVIDER` (default: "ollama").
`config/settings.py` also exposes `get_llm()` — a factory function that
returns a LangChain-compatible chat model:

```python
def get_llm():
    if settings.LLM_PROVIDER == "groq":
        from langchain_groq import ChatGroq
        return ChatGroq(model="llama-3.1-70b-versatile", temperature=0.8)
    else:
        from langchain_ollama import ChatOllama
        return ChatOllama(model="mistral:7b-instruct", temperature=0.8)
```

**Rule:** `get_llm()` is called ONLY inside `agent/nodes/generate.py` and
`agent/nodes/refine.py`. Nowhere else. Never import a LLM class directly
in any other file.

---

## 6. FAISS Index Contract

- Index type: `faiss.IndexFlatIP` (inner product, after L2 normalization)
- Embedding model: `sentence-transformers/all-MiniLM-L6-v2` (384-dim)
- Index file: `memory/linkedin_index.faiss` (committed to repo)
- Corpus file: `memory/posts_store.pkl` — List[str], same order as index
- Reranker model: `cross-encoder/ms-marco-MiniLM-L-6-v2`
- Query flow: embed query → FAISS top-15 → reranker top-5 → return List[str]
- `add_post(text)` adds to both the index and the pkl. Called after a post
  is approved (status → "posted") to keep memory fresh.

---

## 7. Streamlit Session State Contract

All persistent state lives in exactly these `st.session_state` keys:

```python
st.session_state["thread_id"]      # str — LangGraph checkpoint identifier
st.session_state["agent_state"]    # AgentState dict — last graph output
st.session_state["page"]           # str — current page name (for manual routing)
st.session_state["demo_mode"]      # bool — True on HF Spaces
```

**Rules:**
- Pages read `st.session_state["agent_state"]` but never mutate it directly.
- All mutations go through `graph.invoke()` or `graph.update_state()`.
- `thread_id` is generated once on app start with `uuid.uuid4()` and never changes.

---

## 8. Environment Variables (all optional with defaults)

```
LLM_PROVIDER          = "ollama"          # or "groq"
GROQ_API_KEY          = ""               # required if LLM_PROVIDER=groq
OLLAMA_BASE_URL       = "http://localhost:11434"
LINKEDIN_CLIENT_ID    = ""
LINKEDIN_CLIENT_SECRET= ""
LINKEDIN_REDIRECT_URI = "http://localhost:8080/callback"
DB_PATH               = "./database/agent.db"
FAISS_INDEX_PATH      = "./memory/linkedin_index.faiss"
POSTS_STORE_PATH      = "./memory/posts_store.pkl"
DEMO_MODE             = "false"          # set "true" on HF Spaces
MAX_ITERATIONS        = "8"
SCHEDULER_PORT        = "8001"
```

---

## 9. Deployment Modes

### Local (Mac M1)
- `DEMO_MODE=false`
- `LLM_PROVIDER=ollama` (Ollama must be running)
- Auth module active, real LinkedIn posting enabled
- Run two processes: `streamlit run app/main.py` + `uvicorn scheduler.worker:app --port 8001`

### HuggingFace Spaces
- `DEMO_MODE=true` (set as HF Space secret)
- `LLM_PROVIDER=groq` (GROQ_API_KEY set as HF Space secret)
- Auth module skipped — onboarding uses manual post paste
- Scheduler shows UI but logs "Demo mode — post simulated" instead of calling LinkedIn API
- Single process: Streamlit only (no FastAPI worker)

---

## 10. What Antigravity Must Never Do

1. Never add a new dependency without adding it to `requirements.txt`
2. Never write CSS outside `app/theme.py`
3. Never call `st.markdown(unsafe_allow_html=True)` outside `app/theme.py`
4. Never hardcode a prompt string outside `config/prompts.py`
5. Never create a LangGraph node that modifies `scheduled_at` or calls the LinkedIn API
6. Never make `agent/` import from `app/` — this direction is forbidden
7. Never store secrets in code — always read from `settings.py`
8. Never build the FAISS index inside the app — it is built in `kaggle/` only
9. Never skip the `interrupt_before=["hitl_gate"]` compile option
10. Never let `iteration_count` exceed `settings.MAX_ITERATIONS` — raise a graceful error
