# CONTEXT.md — Why We Made These Decisions
# When Antigravity sees an "obviously better" alternative, it checks here first.
# Every major choice has a reason. Understand the reason before suggesting a change.

---

## Who Is Building This and Why

A 3rd-year CS student at IIT (ISM) Dhanbad building a portfolio project for
on-campus AI/ML internship recruiting. Hard constraints:
- $0 budget — no paid APIs, no cloud databases, no hosted LLMs
- Mac M1 locally, Kaggle T4 for GPU-heavy batch work
- Must be deployed publicly so recruiters can see it live
- Must demonstrate: RAG pipeline, agentic state machines, HITL design patterns

The technical decisions below are all shaped by these constraints.
Do not suggest paid alternatives. Do not suggest cloud infrastructure.

---

## Why LangGraph (not AutoGen, not CrewAI, not raw Python)

AutoGen: designed for multi-agent LLM conversations. We have one agent.
Overkill, harder to reason about, and the HITL mechanism is less clean.

CrewAI: role-based multi-agent. Same problem — built for orchestrating
multiple specialized agents, not a single stateful workflow.

Raw Python: we'd rebuild state persistence, resumability, and the interrupt
mechanism ourselves. A week of work that LangGraph gives us for free.

LangGraph specifically: `interrupt_before` is a compile-time guarantee, not
a runtime conditional. This is architecturally significant — the HITL gate
cannot be bypassed by a bug. That's the exact property we need for a system
that posts publicly on behalf of users.

---

## Why RAG (not LoRA fine-tuning) for style personalization

Fine-tuning needs 50-100+ high-quality examples minimum to avoid catastrophic
forgetting. Most users don't have that many LinkedIn posts.

Fine-tuning on Kaggle T4: 4-8 hours per session, uses all free GPU quota.
Any style update requires retraining. The style bakes in statically.

RAG with FAISS: runs on CPU at inference time (M1 or HF Spaces). Style updates
happen in real time — approving a new post adds it to the index immediately.
Retrieval is interpretable: we can show the user "I'm using these 5 posts as
your style reference." Debugging is trivial.

This student already built FAISS + cross-encoder reranking for a multimodal
fashion search engine. The memory/ module is essentially the same pipeline
adapted for text. Don't introduce a new paradigm.

---

## Why FAISS (not ChromaDB, not Weaviate, not Qdrant)

ChromaDB: adds a server process, persistent storage configuration, and a
client/server separation that's unnecessary for <1000 posts. Operational
overhead with zero benefit at this scale.

Weaviate / Qdrant: cloud-native, designed for production scale. Overkill,
and they have free tiers with usage limits that could break a demo.

FAISS: a single `.faiss` file committed to the repo. Loads in <1 second.
Zero infrastructure. The student already knows it. The kaggle notebooks
build the index and output a file — it doesn't get simpler than that.

---

## Why Ollama locally + Groq on HF Spaces (not one LLM for both)

Ollama runs on M1 via Metal acceleration at ~25 tok/s with 7B models.
Zero API calls, zero latency variance, works offline. Ideal for development.

On HuggingFace Spaces: no GPU on free tier, no Ollama install.
Groq's free tier: 30 req/min on llama-3.1-70b-versatile — actually higher
quality than local 7B. Free. No credit card.

The `get_llm()` factory in `config/settings.py` makes this a one-env-var
switch. The nodes never know which backend they're using. This is also
what makes the project genuinely deployable at $0.

---

## Why Streamlit (not Gradio, not FastAPI + React, not Flask)

Gradio: excellent for single-model demos. Poor session state management
for multi-turn conversational workflows. The feedback loop requires
persisting state across multiple button clicks — Gradio's state model
fights this.

FastAPI + React: a full-stack separation. Correct for production, completely
wrong for a solo student project. We'd spend more time on the frontend than
the AI systems.

Flask: lighter than FastAPI but no async, harder to serve alongside Streamlit.

Streamlit: `st.session_state` maps naturally to LangGraph thread IDs.
Multi-page apps with `st.switch_page()` handle our 4-page flow cleanly.
The home page (00_home.py) doubles as the recruiter landing page — one deploy,
one URL, no separate static site needed.

Note: we still run a SEPARATE FastAPI process for `scheduler/worker.py`.
This is intentional — the scheduler must survive Streamlit session resets.
Two processes is fine. Embedding APScheduler in Streamlit is not.

---

## Why APScheduler + SQLite (not Celery, not Redis, not RQ)

Celery requires Redis or RabbitMQ as a broker. That's two more services
to run locally and zero free hosting options for the demo.

RQ (Redis Queue): same problem. Redis dependency.

APScheduler with SQLJobStore: the scheduler and its jobs live in the same
SQLite database as everything else. One file. Jobs survive restarts.
`scheduler.add_job(fn, 'date', run_date=dt)` is three lines. For a student
project that schedules ~1-5 posts at a time, this is exactly right.

---

## Why SQLite + SQLModel (not PostgreSQL, not MongoDB)

PostgreSQL: requires a running server. Overkill. Not available on HF Spaces
free tier without a managed service (costs money).

MongoDB: document store adds flexibility we don't need. Our schema is
simple and fixed. SQL is more appropriate and more impressive on a resume.

SQLModel: combines SQLAlchemy's power with Pydantic's type safety. One
library for both the ORM and data validation. The `Post` model is a valid
Pydantic model AND a SQLAlchemy table — clean.

---

## Why the FAISS index is built on Kaggle (not locally)

The embedding step (encoding 100+ posts through sentence-transformers) is
embarrassingly parallelizable on a T4 GPU. On M1 CPU it takes ~30 seconds.
On T4 it takes ~2 seconds. The real reason: we need documented evidence that
GPU infrastructure was used. The Kaggle notebook with Recall@K evaluation
metrics is a resume talking point, not just a technical step.

The index is committed to the repo as a binary file (~50MB for 1000 posts).
This is acceptable — it's static data that changes only when we deliberately
re-index. Treat it like model weights.

---

## Why GitHub Pages is removed (Streamlit home page instead)

Original design had a separate HTML/CSS landing page on GitHub Pages.
Problem: two URLs to maintain, potential link rot, and the recruiter has to
navigate from the marketing site to the actual demo manually.

Replacement: `app/pages/00_home.py` is the landing page. Streamlit renders
metrics, feature cards, and a "Try Live Demo" button that directly loads
the onboarding page. One URL. Zero HTML. One deploy target. The recruiter
sees the professional landing page and can immediately enter the live tool.

---

## Deployed URLs (update these when live)

- Live demo: https://huggingface.co/spaces/YOUR_USERNAME/linkedin-agent
- GitHub repo: https://github.com/YOUR_USERNAME/linkedin-agent
- Both URLs go in: README.md, landing page hero section, resume bullet points
