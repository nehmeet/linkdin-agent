"""LangGraph state machine structure.

Compiles the node DAG into an executable graph strictly adhering to SKILLS.md.
"""

from langgraph.graph import StateGraph, START, END
from agent.state import AgentState
from agent.checkpointer import get_checkpointer

from agent.nodes.retrieve import retrieve
from agent.nodes.generate import generate
from agent.nodes.refine import refine
from agent.nodes.hitl_gate import hitl_gate
from agent.nodes.schedule import schedule


def decide_next_from_refine(state: AgentState) -> str:
    """Determine the next step post-refinement based on draft selection.
    
    Args:
        state: Current graph state.
        
    Returns:
        The name of the next edge step.
    """
    if state.get("selected_draft"):
        return "hitl_gate"
    return "await_feedback"


def compile_graph():
    """Build and compile the StateGraph.
    
    Returns:
        A compiled LangGraph instance.
    """
    workflow = StateGraph(AgentState)
    
    # Registration
    workflow.add_node("retrieve", retrieve)
    workflow.add_node("generate", generate)
    workflow.add_node("await_feedback", refine)
    workflow.add_node("hitl_gate", hitl_gate)
    workflow.add_node("schedule", schedule)
    
    # Static edges
    workflow.add_edge(START, "retrieve")
    workflow.add_edge("retrieve", "generate")
    workflow.add_edge("generate", "await_feedback")
    
    # Conditional edge handles loop or exit
    workflow.add_conditional_edges(
        "await_feedback",
        decide_next_from_refine,
        {
            "hitl_gate": "hitl_gate",
            "await_feedback": "await_feedback"
        }
    )
    
    workflow.add_edge("hitl_gate", "schedule")
    workflow.add_edge("schedule", END)
    
    # Compiling graph with checkpoint persistence and the strict HITL interrupt
    return workflow.compile(
        checkpointer=get_checkpointer(),
        interrupt_before=["hitl_gate", "await_feedback"]
    )

# Export the module-level singleton
graph = compile_graph()
