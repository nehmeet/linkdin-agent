"""Generate node for the LangGraph agent.

Writes 3 distinct initial drafts based on the retrieved style and user idea.
"""

import logging
from langchain_core.messages import SystemMessage, HumanMessage
from agent.state import AgentState
from config.settings import get_llm
from config.prompts import (
    GENERATION_SYSTEM_PROMPT,
    GENERATION_USER_TEMPLATE,
    DRAFT_SEPARATOR
)
from config.settings import settings

DEMO_DRAFTS = [
    "⚠️ ERROR: The AI failed to generate Draft 1 correctly. The AI model output could not be parsed. Please hit 'Regenerate' or try a different idea.",
    "⚠️ ERROR: The AI failed to generate Draft 2 correctly. The AI model output could not be parsed. Please hit 'Regenerate' or try a different idea.",
    "⚠️ ERROR: The AI failed to generate Draft 3 correctly. The AI model output could not be parsed. Please hit 'Regenerate' or try a different idea."
]

def generate(state: AgentState) -> dict:
    """Generate exactly 3 diverse drafts of the LinkedIn post.
    
    Args:
        state: Current graph state.
        
    Returns:
        State dictionary updates with drafted content.
    """
    try:
        llm = get_llm()
        
        formatted_posts = "\n\n".join(
            f"[{i+1}]: {post}" for i, post in enumerate(state.get("retrieved_posts", []))
        )
        
        user_message = GENERATION_USER_TEMPLATE.format(
            style_summary=state.get("style_summary", ""),
            retrieved_posts_formatted=formatted_posts,
            user_idea=state["user_idea"],
            draft_number_instructions=f"Output EXACTLY 3 drafts separated by {DRAFT_SEPARATOR}."
        )
        
        messages = [
            SystemMessage(content=GENERATION_SYSTEM_PROMPT),
            HumanMessage(content=user_message)
        ]
        
        response = llm.invoke(messages)
        content = response.content.strip()
        
        import re
        # Parse drafts robustly: split by custom separator or standard markdown horizontal rules
        raw_drafts = [d.strip() for d in re.split(r'===DRAFT_SEPARATOR===|\n-{3,}\n|\n={3,}\n', content) if d.strip()]
        # Filter out short preambles like "Here are your 3 drafts:"
        drafts = [d for d in raw_drafts if len(d) > 40]
        
        if not drafts:
            # Fallback if the separator wasn't used at all
            if len(content) > 100:
                drafts = [content]
            else:
                err_msg = f"LLM generated no valid drafts. Raw output: {content[:100]}"
                logging.error(err_msg)
                return {
                    "drafts": DEMO_DRAFTS,
                    "status": "awaiting_feedback",
                    "error_message": err_msg
                }
        
        return {
            "drafts": drafts[:3],
            "status": "awaiting_feedback"
        }
    except Exception as e:
        error_str = str(e).lower()
        if "429" in error_str or "exhausted" in error_str or "503" in error_str or "busy" in error_str:
            err_msg = "The Gemini AI model is currently busy or rate-limited. Please wait a few seconds and try again."
            busy_drafts = [
                "⚠️ ERROR: " + err_msg,
                "⚠️ ERROR: " + err_msg,
                "⚠️ ERROR: " + err_msg
            ]
            logging.error(f"Generate node rate-limited: {e}")
            return {
                "drafts": busy_drafts,
                "status": "awaiting_feedback",
                "error_message": err_msg
            }
            
        logging.error(f"Generate node failed: {e}")
        return {
            "drafts": DEMO_DRAFTS,
            "status": "awaiting_feedback",
            "error_message": "Draft generation failed; using demo drafts."
        }
