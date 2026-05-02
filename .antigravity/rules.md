# rules.md — Non-Negotiable Coding Standards
# Antigravity must follow every rule here without exception.
# If a rule conflicts with a "cleaner" approach, the rule wins.

---

## Code Style

- Python 3.11+. Use `match` statements for status transitions (not if/elif chains).
- Type hints on every function signature. No `Any` unless wrapping an external lib.
- Docstring on every public function: one line what it does, then Args/Returns if non-obvious.
- Max line length: 88 chars (Black-compatible).
- No commented-out code. No TODO comments. No print() debugging — use `logging`.
- f-strings only. No `.format()`, no `%` formatting.

## Naming Conventions

- Files: `snake_case.py`
- Classes: `PascalCase`
- Functions and variables: `snake_case`
- Constants (in config/): `UPPER_SNAKE_CASE`
- LangGraph nodes: named exactly as they appear in the DAG in SKILLS.md
- Streamlit pages: prefixed with two-digit number (`00_home.py`, `01_onboarding.py`)

## State Machine Rules

- Every LangGraph node function signature: `def node_name(state: AgentState) -> dict:`
- Nodes return ONLY the keys they modified. Never return the full state.
- Status transitions must be explicit: always set `"status": "next_status"` in the return dict.
- If a node can fail, return `"status": "error"` with an `"error_message"` key — never raise.
- `feedback_history` items are dicts: `{"role": "user"|"agent", "content": str, "timestamp": str}`

## LLM Call Rules

- Every LLM call is wrapped in a try/except. On failure: log the error, return status="error".
- Temperature for generation nodes: 0.8 (creative variance for 3 distinct drafts).
- Temperature for refine node: 0.7 (slightly more controlled for targeted edits).
- Max tokens: 600 per draft. Three drafts = max 1800 tokens per generation call.
- Always pass the full `feedback_history` to the refine node — never truncate conversation.

## Memory / FAISS Rules

- `faiss_store.py` always normalizes vectors before adding: `faiss.normalize_L2(vectors)`.
- `query()` always returns exactly `top_k` results or raises `ValueError` if index is smaller.
- `add_post()` immediately saves both `.faiss` and `.pkl` after insertion — no deferred writes.
- Embedder is instantiated once at module level, not inside function calls (expensive load).

## Streamlit Rules

- No business logic in page files. Pages call functions, display results.
- Every page starts with: `from app.theme import setup_page; setup_page("Page Title")`.
- Use `st.session_state` only for the four keys defined in SKILLS.md § 7.
- Every button that triggers an LLM call must disable itself during execution:
  `with st.spinner("Generating..."):` wrapping the call.
- Never use `st.experimental_rerun()` — use `st.rerun()` (Streamlit 1.28+).
- Forms (`st.form`) for all multi-field inputs to prevent partial-state re-runs.

## Database Rules

- Always use `get_session()` as a context manager — never create raw sessions.
- `Post` table owns the canonical draft text. `AgentState` is ephemeral (LangGraph checkpoint).
- After a post is approved, always write to both `Post` table AND the FAISS index.
- Never delete rows — use soft deletes: `Post.is_deleted = True`.

## Secrets and Config Rules

- Zero hardcoded strings for: API keys, URLs, model names, file paths, port numbers.
- All of the above come from `config/settings.py` via `settings.FIELD_NAME`.
- `.env.example` must be updated every time a new env var is added to `settings.py`.
- Never log secret values. Log `"GROQ_API_KEY: set"` not the actual key.

## Testing Rules

- Every node in `agent/nodes/` has a corresponding unit test in `tests/test_graph.py`.
- Tests use a mock LLM: `from unittest.mock import patch` on `config.settings.get_llm`.
- FAISS tests use a 10-post synthetic dataset, not real LinkedIn data.
- Auth tests mock the `keyring` library — never write to the real OS credential store in tests.
- Minimum: one happy path test + one error path test per node.

## File Creation Rules (for Antigravity)

- Create files in the exact paths specified in SKILLS.md. No new directories without approval.
- Each file gets a module-level docstring: first line = what this file owns.
- `__init__.py` files are empty — no star imports, no convenience re-exports.
- `requirements.txt` is updated immediately when a new import is added.

## Review Checklist (Antigravity runs this before marking a file complete)

- [ ] All imports resolve (no circular imports, no missing packages)
- [ ] Every function has a type hint and docstring
- [ ] No hardcoded strings (prompts, keys, paths, ports)
- [ ] Status transitions follow the DAG in SKILLS.md
- [ ] `interrupt_before=["hitl_gate"]` is present in graph.py
- [ ] No CSS outside theme.py, no unsafe HTML outside theme.py
- [ ] New env vars added to .env.example
- [ ] New dependencies added to requirements.txt
