# Antigravity Bootstrap Prompt
# Copy everything between the --- markers and paste it into Antigravity's Agent Manager.
# Do NOT modify it before your first run. After the scaffold is built, you can iterate.

---

You are building a "Stateful LinkedIn Content Agent" — a Python application that
generates LinkedIn posts in the user's writing style, iterates on them via
conversational feedback, and posts only after explicit human approval.

## Step 0 — Read your context (do this before writing a single line of code)

Read these three files completely. They are your architectural contract:
- `.antigravity/SKILLS.md`   — module boundaries, data contracts, DAG spec
- `.antigravity/rules.md`    — coding standards you must follow without exception
- `.antigravity/CONTEXT.md`  — why every major decision was made

If anything in a user request contradicts SKILLS.md, follow SKILLS.md and flag the conflict.

## Step 1 — Scaffold the directory structure

Create empty directories and empty `__init__.py` files for:
  agent/nodes/   app/pages/   auth/   config/   database/
  memory/        scheduler/   kaggle/ tests/

Do not create any code yet. Just the skeleton.

## Step 2 — Config layer first (everything depends on this)

Build these two files completely before anything else:

### `config/settings.py`
Pydantic BaseSettings class with all env vars from SKILLS.md § 8.
Include a `get_llm()` factory function that switches between ChatOllama
and ChatGroq based on `LLM_PROVIDER`. Include a `get_faiss_paths()` helper.

### `config/prompts.py`
Define these prompt constants (all as Python strings, no f-strings at module level):
  - `STYLE_SUMMARY_PROMPT` — asks LLM to write a 2-sentence summary of a user's
    writing style given 5 example posts
  - `GENERATION_SYSTEM_PROMPT` — system prompt for draft generation: instructs the
    LLM to act as a ghostwriter who has studied the user's style, generates exactly
    3 numbered drafts, each under 3000 characters (LinkedIn limit), distinct in tone
  - `GENERATION_USER_TEMPLATE` — user message template with placeholders:
    {user_idea}, {style_summary}, {retrieved_posts_formatted}, {draft_number_instructions}
  - `REFINEMENT_SYSTEM_PROMPT` — system prompt for the refinement node: aware of
    full feedback history, generates 3 new variants incorporating the feedback
  - `REFINEMENT_USER_TEMPLATE` — includes {feedback_history_formatted}, {previous_drafts},
    {new_feedback}
  - `DRAFT_SEPARATOR` — the string used to split LLM output into 3 separate drafts

Create `.env.example` listing all env vars with empty or default values and a comment
explaining each one.

## Step 3 — Database layer

### `database/models.py`
Two SQLModel table classes:
  - `Post`: id, thread_id, user_idea, draft_1, draft_2, draft_3, selected_draft,
    approved_text, status, scheduled_at, posted_at, is_deleted, created_at
  - `ScheduledJob`: id, post_id (FK), job_id (APScheduler job id), fire_at, status

### `database/db.py`
`init_db()` — creates tables if they don't exist.
`get_session()` — context manager returning a SQLModel Session.

## Step 4 — Memory layer (FAISS + RAG pipeline)

Build in this exact order:

### `memory/embedder.py`
Class `PostEmbedder`:
  - `__init__`: loads `all-MiniLM-L6-v2`, auto-detects device (cuda/mps/cpu)
  - `embed(texts: List[str]) -> np.ndarray`: returns L2-normalized vectors
  - Instantiated at module level as `embedder = PostEmbedder()`

### `memory/faiss_store.py`
Class `PostFAISSStore`:
  - `build_index(posts: List[str]) -> None`: embeds + builds IndexFlatIP, saves both files
  - `load_index() -> None`: loads from settings paths, called lazily on first query
  - `query(text: str, top_k: int = 15) -> List[Tuple[str, float]]`: returns (post, score)
  - `add_post(text: str) -> None`: adds one post, saves both files immediately
  - `__len__() -> int`: number of indexed posts

### `memory/reranker.py`
Class `PostReranker`:
  - `__init__`: loads `cross-encoder/ms-marco-MiniLM-L-6-v2`
  - `rerank(query: str, candidates: List[str], top_k: int = 5) -> List[str]`: returns
    the top_k most relevant candidates, in descending relevance order
  - Instantiated at module level as `reranker = PostReranker()`

### `memory/scraper.py`
Function `parse_linkedin_export(export_path: str) -> List[str]`:
  LinkedIn data export contains a `Shares.csv`. Parse it, extract post text,
  filter out reposts and posts under 50 characters. Return clean List[str].

Function `parse_pasted_posts(raw_text: str) -> List[str]`:
  For demo mode. Splits a block of pasted text by double-newline, filters
  out entries under 50 chars. Return clean List[str].

## Step 5 — Agent state and graph

### `agent/state.py`
Exact TypedDict from SKILLS.md § 3. No additions, no removals.

### `agent/nodes/retrieve.py`
Node function `retrieve(state: AgentState) -> dict`:
  1. Query FAISS store with `state["user_idea"]`, top_k=15
  2. Rerank with cross-encoder, top_k=5
  3. Call LLM with STYLE_SUMMARY_PROMPT to generate a 2-sentence style summary
  4. Return: `{"retrieved_posts": [...], "style_summary": "...", "status": "generating"}`

### `agent/nodes/generate.py`
Node function `generate(state: AgentState) -> dict`:
  1. Build the prompt using GENERATION_SYSTEM_PROMPT + GENERATION_USER_TEMPLATE
  2. Call get_llm() and invoke
  3. Parse the response into exactly 3 drafts using DRAFT_SEPARATOR
  4. If parsing fails (not exactly 3 drafts), return `{"status": "error", "error_message": "..."}`
  5. Return: `{"drafts": [d1, d2, d3], "status": "awaiting_feedback"}`

### `agent/nodes/refine.py`
Node function `refine(state: AgentState) -> dict`:
  1. Check `state["iteration_count"] >= settings.MAX_ITERATIONS` — if so, return error
  2. Build prompt with full feedback_history (all prior turns)
  3. Call get_llm() and invoke
  4. Parse into 3 new drafts
  5. Return: `{"drafts": [d1, d2, d3], "iteration_count": state["iteration_count"] + 1,
              "status": "awaiting_feedback"}`

### `agent/nodes/hitl_gate.py`
Node function `hitl_gate(state: AgentState) -> dict`:
  Validate that `state["selected_draft"]` is not None and not empty.
  Validate that `state["status"] == "awaiting_approval"`.
  If either fails, return `{"status": "error", "error_message": "..."}`.
  Otherwise return `{"status": "scheduled"}`.
  This node does nothing else. The real gate is `interrupt_before` at compile time.

### `agent/checkpointer.py`
Function `get_checkpointer()`:
  Returns `SqliteSaver.from_conn_string(settings.DB_PATH)`.
  Call once at app startup, reuse the instance.

### `agent/graph.py`
Assemble and compile the full graph:
  1. Create `StateGraph(AgentState)`
  2. Add nodes: retrieve, generate, refine, hitl_gate, schedule (stub for now)
  3. Add edges per the DAG in SKILLS.md § 4
  4. Add conditional edge from `refine` node:
     - if `state["selected_draft"]` is set → `hitl_gate`
     - else → `generate`
  5. Compile with `checkpointer=get_checkpointer()` AND `interrupt_before=["hitl_gate"]`
  6. Export as module-level singleton: `graph = compile_graph()`

## Step 6 — Streamlit app (UI only, no business logic)

### `app/theme.py`
`setup_page(title, icon)` — calls st.set_page_config.
`inject_css()` — injects the minimal CSS block (only file allowed to do this).

### `app/ui_components.py`
`draft_card(draft_text: str, index: int, on_select: callable)`:
  Renders one draft in a styled container with a "Select this draft" button.
`feedback_message(role: str, content: str)`:
  Renders one message in the feedback chat history.
`status_badge(status: str)`:
  Renders a colored st.badge showing current agent status.

### `app/main.py`
App entry point:
  1. Call `init_db()` on startup
  2. Initialize session state keys if not present (thread_id, agent_state, demo_mode)
  3. Render sidebar with: app title, current status badge, nav links to each page
  4. Route to the correct page based on st.session_state["page"]

### `app/pages/00_home.py`
Full recruiter landing page as designed. Include:
  - Hero section with app name and tagline
  - st.metric() row: Approval Gate 100%, Recall@5 metric (leave as TBD until eval),
    Budget $0, LLM Drafts 3 variants
  - Three st.info/warning/success cards: Style Memory, HITL Gate, Smart Scheduler
  - Expandable 5-step workflow stepper
  - Tech stack columns
  - CTA buttons: "Try Live Demo" (st.switch_page) + "View on GitHub" (st.link_button)

### `app/pages/01_onboarding.py`
Two modes based on `settings.DEMO_MODE`:
  - Demo mode: st.text_area for pasting 10+ past posts, "Build My Style Index" button
    that calls `parse_pasted_posts()` then `faiss_store.build_index()`
  - Local mode: "Connect LinkedIn" button that calls `oauth.run_oauth_flow()`
Show a progress bar during indexing. After success, auto-navigate to page 02.

### `app/pages/02_generate.py`
  1. st.text_area for user idea input
  2. "Generate 3 Drafts" button — calls `graph.invoke({"user_idea": idea, ...})`
     with spinner
  3. Render 3 draft_card() components
  4. Feedback chat: st.text_input + "Send Feedback" button — appends to
     feedback_history and re-invokes graph
  5. When user selects a draft: set `selected_draft` in state, offer
     "Proceed to Approval" button that switches to page 03

### `app/pages/03_approve.py`
  1. Guard: if `state["status"] != "awaiting_feedback"` with a selected draft, show error
  2. Display selected draft in st.success() box
  3. st.date_input + st.time_input for scheduling
  4. Large "Finalize & Approve" button (type="primary"):
     - Calls `graph.update_state(thread_id, {"status": "awaiting_approval", "scheduled_at": ...})`
     - Calls `graph.invoke(None, thread_id)` to resume past the interrupt
     - In local mode: calls scheduler API to register the job
     - In demo mode: shows "Scheduled! (Demo — no real post)" success message

## Step 7 — requirements.txt

Generate `requirements.txt` for the app (HF Spaces):
```
langgraph>=0.2.0
langchain-groq>=0.1.0
langchain-ollama>=0.1.0
langchain-core>=0.2.0
streamlit>=1.35.0
sentence-transformers>=3.0.0
faiss-cpu>=1.8.0
torch>=2.3.0
numpy>=1.26.0
sqlmodel>=0.0.19
pydantic-settings>=2.3.0
apscheduler>=3.10.0
fastapi>=0.111.0
uvicorn>=0.30.0
httpx>=0.27.0
keyring>=25.2.0
python-dotenv>=1.0.0
```

Generate `requirements-kaggle.txt` (for Kaggle notebooks):
```
faiss-gpu
sentence-transformers>=3.0.0
torch>=2.3.0
numpy>=1.26.0
```

## Step 8 — Kaggle notebook stubs

Create stub notebooks (markdown cells only, no code yet) for:
  - `kaggle/build_faiss_index.ipynb`
  - `kaggle/evaluate_retrieval.ipynb`
  - `kaggle/benchmark_reranker.ipynb`

Each stub should have cells for: setup/install, load data, core logic (TBD),
save outputs, and a results summary section.

## Step 9 — Test scaffolding

Create test files with function stubs (pass bodies) for:
  - `tests/test_graph.py`: test_retrieve_node, test_generate_node,
    test_refine_node, test_hitl_gate_blocks_without_approval,
    test_iteration_limit_enforced
  - `tests/test_memory.py`: test_build_index, test_query_returns_top_k,
    test_reranker_improves_precision, test_add_post_updates_index
  - `tests/test_auth.py`: test_token_save_and_retrieve, test_refresh_expired_token

## Step 10 — Makefile

Create a Makefile with these targets:
  - `make run` — starts Streamlit
  - `make worker` — starts FastAPI scheduler worker
  - `make build-index` — runs the Kaggle notebook locally (requires jupyter)
  - `make test` — runs pytest
  - `make lint` — runs ruff check .
  - `make format` — runs black .
  - `make demo` — sets DEMO_MODE=true and starts Streamlit

## Execution Order

Build in this exact sequence. Do not skip ahead:
  1. Directory skeleton
  2. config/settings.py + config/prompts.py + .env.example
  3. database/models.py + database/db.py
  4. memory/ (all 4 files)
  5. agent/state.py → agent/nodes/ (all 4) → agent/checkpointer.py → agent/graph.py
  6. app/theme.py → app/ui_components.py → app/main.py → app/pages/ (all 4)
  7. scheduler/linkedin_poster.py → scheduler/worker.py
  8. auth/token_store.py → auth/oauth.py
  9. requirements.txt + requirements-kaggle.txt
  10. kaggle/ notebook stubs
  11. tests/ stubs
  12. Makefile + README.md

After each file, verify: imports resolve, type hints present, docstrings present,
no hardcoded strings. Flag any issue before moving to the next file.

---
