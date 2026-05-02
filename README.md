# LinkedIn Content Agent (MERN Architecture)

An automated, AI-powered agent designed strictly for zero blind posts and maximum LinkedIn engagement mapping custom RAG style memory directly against explicit `.li_at` cookie constraints.

## Live Demo
- **React frontend**: `https://your-railway-url.up.railway.app`
- *(LinkedIn posting requires your own credentials — demo mode available in settings)*

## Architecture
**Browser (React)** → **Express/Node (5000)** → **Python FastAPI (8000)** → **LangGraph + FAISS**
- **MongoDB**: Post history, ScheduledJob metadata
- **SQLite**: Dedicated strictly to LangGraph checkpoints ensuring graph persistence

## Quick Start
**Prerequisites:** Node 20+, Python 3.11+, MongoDB 7+

1. `git clone <repo>`
2. `cp .env.example .env` and set `MONGODB_URI=mongodb://localhost:27017/linkedin_agent`
3. `make install` *(creates Python venv, installs Python + npm deps)*
5. `make all` *(starts all 3 services natively)*
6. Open `http://localhost:3000`

### Local Notes
- Keep `VITE_API_URL=/api` for local development so Vite proxy routes to Express cleanly.
- If you see `FAISS index not found`, build it via `POST /api/memory/build-index` or `POST /api/memory/build-index-csv`.
