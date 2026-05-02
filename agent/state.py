"""Agent state defining the single source of truth for the LangGraph state machine."""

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
