"""Refine node for the LangGraph agent.

Iterates on the drafts based on user feedback.
"""

import logging
from langchain_core.messages import SystemMessage, HumanMessage
from agent.state import AgentState
from config.settings import settings, get_llm
from config.prompts import (
    REFINEMENT_SYSTEM_PROMPT,
    REFINEMENT_USER_TEMPLATE,
    DRAFT_SEPARATOR
)

DEMO_REFINED_DRAFTS = [
    "⚠️ ERROR: The AI failed to refine Draft 1 correctly. Please hit 'Regenerate'.",
    "⚠️ ERROR: The AI failed to refine Draft 2 correctly. Please hit 'Regenerate'.",
    "⚠️ ERROR: The AI failed to refine Draft 3 correctly. Please hit 'Regenerate'."
]

def refine(state: AgentState) -> dict:
    """Refine a draft incorporating recent user feedback.
    
    Args:
        state: Current graph state.
        
    Returns:
        State dictionary updates with new drafts and incremented iteration count.
    """
    try:
        if state.get("selected_draft"):
            return {
                "status": "awaiting_approval"
            }
            
        current_iter = state.get("iteration_count", 0)
        if current_iter >= settings.MAX_ITERATIONS:
            return {
                "status": "error",
                "error_message": f"Maximum refinement iterations ({settings.MAX_ITERATIONS}) reached."
            }
            
        llm = get_llm()
        # Ensure 0.7 temperature configuration for refinement phase specifically
        try:
            llm.temperature = 0.7
        except Exception:
            pass  # Fallback to provider default if re-assignment isn't perfectly supported
            
        history = state.get("feedback_history", [])
        
        if history:
            new_feedback = history[-1].get("content", "")
            formatted_history = "\n".join(
                f"[{item.get('timestamp', '')}] {item.get('role', 'unknown').upper()}: {item.get('content', '')}" 
                for item in history[:-1]
            )
        else:
            # First time hitting loop natively cleanly! Wait natively.
            return {"status": "awaiting_feedback"}
            
        previous_drafts = "\n\n".join(
            f"Draft {i+1}:\n{d}" for i, d in enumerate(state.get("drafts", []))
        )
        
        user_message = REFINEMENT_USER_TEMPLATE.format(
            feedback_history_formatted=formatted_history,
            previous_drafts=previous_drafts if previous_drafts else "No previous drafts.",
            new_feedback=new_feedback
        )
        
        messages = [
            SystemMessage(content=REFINEMENT_SYSTEM_PROMPT),
            HumanMessage(content=user_message)
        ]
        
        response = llm.invoke(messages)
        content = response.content.strip()
        
        import re
        raw_drafts = [d.strip() for d in re.split(r'===DRAFT_SEPARATOR===|\n-{3,}\n|\n={3,}\n', content) if d.strip()]
        drafts = [d for d in raw_drafts if len(d) > 40]
        
        if not drafts:
            if len(content) > 100:
                drafts = [content]
            else:
                err_msg = f"Refinement generated no valid drafts."
                logging.error(err_msg)
                return {
                    "drafts": DEMO_REFINED_DRAFTS,
                    "iteration_count": current_iter + 1,
                    "status": "awaiting_feedback",
                    "error_message": err_msg
                }
            
        return {
            "drafts": drafts[:3],
            "iteration_count": current_iter + 1,
            "status": "awaiting_feedback"
        }
    except Exception as e:
        current_iter = state.get("iteration_count", 0)
        error_str = str(e).lower()
        if "429" in error_str or "exhausted" in error_str or "503" in error_str or "busy" in error_str:
            err_msg = "The Gemini AI model is currently busy or rate-limited. Please wait a few seconds and try again."
            busy_drafts = [
                "⚠️ ERROR: " + err_msg,
                "⚠️ ERROR: " + err_msg,
                "⚠️ ERROR: " + err_msg
            ]
            logging.error(f"Refine node rate-limited: {e}")
            return {
                "drafts": busy_drafts,
                "iteration_count": current_iter + 1,
                "status": "awaiting_feedback",
                "error_message": err_msg
            }

        logging.error(f"Refine node failed: {e}")
        # Graceful demo fallback so the UI remains functional
        return {
            "drafts": DEMO_REFINED_DRAFTS,
            "iteration_count": current_iter + 1,
            "status": "awaiting_feedback",
            "error_message": "Refinement failed; using demo drafts."
        }

