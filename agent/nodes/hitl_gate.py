"""Human-In-The-Loop gate node.

Validates that a draft was selected before scheduling.
"""

from agent.state import AgentState

def hitl_gate(state: AgentState) -> dict:
    """Validate HITL prerequisites for scheduling.
    
    Args:
        state: Current graph state.
        
    Returns:
        State dictionary updates validating readiness.
    """
    selected = state.get("selected_draft")
    if not selected or not selected.strip():
        return {
            "status": "error",
            "error_message": "A selected draft is required before scheduling."
        }
        
    if state.get("status") != "awaiting_approval":
        return {
            "status": "error",
            "error_message": "Status must be 'awaiting_approval' to pass the HITL gate."
        }
        
    return {"status": "scheduled"}
