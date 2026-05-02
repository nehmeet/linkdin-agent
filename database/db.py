"""Database connection management and initialization.

Provides the database engine and the get_session context manager.
"""

from typing import Iterator
from contextlib import contextmanager
from sqlmodel import SQLModel, Session, create_engine
from config.settings import settings

# Construct the SQLite database URL
# Adding four slashes for absolute paths or three for relative relative to CWD
db_url = f"sqlite:///{settings.DB_PATH.lstrip('./')}"
engine = create_engine(db_url, connect_args={"check_same_thread": False})

def init_db() -> None:
    """Create all SQLModel tables in the database if they do not exist.
    
    This function must be called on application startup to ensure schema safety.
    """
    # Import models locally to ensure they are registered with SQLModel.metadata
    from database import models
    
    SQLModel.metadata.create_all(engine)

@contextmanager
def get_session() -> Iterator[Session]:
    """Provide a scoped session context manager for database operations.
    
    Yields:
        A ready-to-use SQLModel Session object.
    """
    with Session(engine) as session:
        yield session
