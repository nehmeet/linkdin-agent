# LinkedIn Content Agent — Internal Architecture & Deployment

## 1. Module Import Hierarchy (Strict Boundaries)
To ensure the backend graph cleanly executes without cyclic resolution crashes, structural imports must rigidly adhere to this dependency flow:

- **Layer 0 (`config/`)**: Environment bootstrapping and payload schemas. Cannot import any inner application code.
- **Layer 1 (`database/`, `auth/`)**: Pure DB bindings and external credential handling. Depends strictly on `config/`.
- **Layer 2 (`memory/`)**: FAISS interactions and Scraper pipelines. May depend on `database/` bindings.
- **Layer 3 (`agent/`)**: The LangGraph AI logic core. Depends heavily upon `memory/` and `config/`.
- **Layer 4 (`python_api/`, `scheduler/`)**: Top-level exposure endpoints. Connects `agent/` out to external networks via FastAPI.

---

## 2. The LangGraph DAG Pipeline
The Stateful iterative loop handling payload generation natively transitions through this graph:

```mermaid
graph TD
    Start["START"]
    Retrieve["retrieve (FAISS Style Memory)"]
    Generate["generate (drafts)"]
    Refine["refine (Draft Editor)"]
    Select["select_draft (Lock payload)"]
    AwaitFeedback[["interrupt: await_feedback"]]
    HITLGate[["interrupt: hitl_gate"]]
    ScheduleOut["schedule_post"]
    End["END"]

    Start --> Retrieve
    Retrieve --> Generate
    Generate --> AwaitFeedback
    AwaitFeedback -- "Send Feedback" --> Refine
    Refine --> AwaitFeedback
    AwaitFeedback -- "Select Index" --> Select
    Select --> HITLGate
    HITLGate -- "Approve" --> ScheduleOut
    ScheduleOut --> End
```

---

## 3. Production Deployment Targets
The entire MERN cluster has been abstracted securely utilizing Railway.app Nixpacks boundaries integrating Express static hosting logic.
- **Python Backend Engine**: Deployed natively out of `/python_api` mapping `uvicorn python_api.main:app --port $PORT`
- **Express / Node Gateway**: Deployed directly from `/server` utilizing standard `node index.js`. This proxy server also serves static files resolving standard `GET /*` mapped directly into `/client/dist/index.html` bypassing CORS structures totally.
- **React UI**: Client is pre-built natively into `client/dist/` utilizing standard `npm run build` and inherently mapped directly onto the Express runtime target.
- **Databases**: M0 Free-Tier Atlas MongoDB mapped dynamically alongside native ephemeral SQLite bindings explicitly resolving LangGraph memory threading persistence loops.
