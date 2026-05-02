"""Checkpointer for LangGraph state persistence.

Provides a configured SqliteSaver instance for thread state persistence.
"""

import sqlite3
import threading
from langgraph.checkpoint.sqlite import SqliteSaver
from config.settings import settings

_CHECKPOINTER_LOCK = threading.Lock()
_CHECKPOINTER = None

def get_checkpointer() -> SqliteSaver:
    """Create and return a LangGraph Checkpointer using SQLite.
    
    Returns:
        A SqliteSaver instance mapped to the main database file.
    """
    global _CHECKPOINTER
    if _CHECKPOINTER is None:
        with _CHECKPOINTER_LOCK:
            if _CHECKPOINTER is None:
                conn = sqlite3.connect(settings.DB_PATH, check_same_thread=False)
                _CHECKPOINTER = SqliteSaver(conn)
    return _CHECKPOINTER
