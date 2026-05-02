"""Retrieve node for the LangGraph agent.

Queries FAISS, applies cross-encoder reranking, and generates a style summary.
"""

import logging
from langchain_core.messages import HumanMessage
from agent.state import AgentState
from memory.faiss_store import PostFAISSStore
from memory.reranker import reranker
from config.settings import get_llm
from config.prompts import STYLE_SUMMARY_PROMPT
from config.settings import settings

# Instantiate the FAISS store natively here
faiss_store = PostFAISSStore()

DEMO_RETRIEVED = [
    "A concise, story-driven LinkedIn post about leading a migration and the lessons learned.",
    "A bullet-list style post highlighting 3 takeaways from a recent engineering project.",
    "A friendly, actionable post that blends personal experience with clear recommendations."
]

DEMO_STYLE_SUMMARY = (
    "Conversational, first-person tone with crisp, scannable structure. "
    "Use short paragraphs, numbered takeaways, and a clear call-to-action."
)

def retrieve(state: AgentState) -> dict:
    """Retrieve similar posts, rerank, and summarize stylistic tone.
    
    Args:
        state: Current graph state.
        
    Returns:
        State dictionary updates.
    """
    try:
        coarse_results = faiss_store.query(state["user_idea"], top_k=15)
        candidates = [post for post, _ in coarse_results]
        
        top_posts = reranker.rerank(state["user_idea"], candidates, top_k=5)
        
        formatted_posts = "\n\n".join(f"[{i+1}]: {post}" for i, post in enumerate(top_posts))
        
        prompt = STYLE_SUMMARY_PROMPT.format(retrieved_posts_formatted=formatted_posts)
        llm = get_llm()
        
        response = llm.invoke([HumanMessage(content=prompt)])
        
        return {
            "retrieved_posts": top_posts,
            "style_summary": response.content.strip(),
            "status": "generating"
        }
    except Exception as e:
        logging.error(f"Retrieve node failed: {e}")
        
        # Graceful demo fallback so draft generation can continue locally
        fallback_posts = DEMO_RETRIEVED
        style_summary = DEMO_STYLE_SUMMARY
        if state.get("user_idea"):
            style_summary = f"{DEMO_STYLE_SUMMARY} Anchor it to this idea: {state['user_idea']}"
        
        return {
            "retrieved_posts": fallback_posts,
            "style_summary": style_summary,
            "status": "generating",
            "error_message": None
        }
