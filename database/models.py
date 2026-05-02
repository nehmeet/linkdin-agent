"""Database models using SQLModel for the LinkedIn Agent.

Defines the core persistence structures: Post (for drafts and approved text)
and ScheduledJob (for tracking APScheduler tasks).
"""

from typing import Optional
from datetime import datetime, timezone
from sqlmodel import SQLModel, Field

class Post(SQLModel, table=True):
    """Stores the complete lifecycle of a LinkedIn post."""
    __table_args__ = {"extend_existing": True}
    id: Optional[int] = Field(default=None, primary_key=True)
    thread_id: str = Field(index=True)
    user_idea: str
    draft_1: Optional[str] = None
    draft_2: Optional[str] = None
    draft_3: Optional[str] = None
    selected_draft: Optional[str] = None
    approved_text: Optional[str] = None
    status: str
    scheduled_at: Optional[str] = None
    posted_at: Optional[str] = None
    is_deleted: bool = Field(default=False)
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class ScheduledJob(SQLModel, table=True):
    """Tracks scheduled APScheduler jobs linked to a Post."""
    __table_args__ = {"extend_existing": True}
    id: Optional[int] = Field(default=None, primary_key=True)
    post_id: int = Field(foreign_key="post.id")
    job_id: str = Field(index=True)
    fire_at: str
    status: str

class LinkedInToken(SQLModel, table=True):
    """Stores LinkedIn credentials (either OAuth tokens or session cookies)."""
    __table_args__ = {"extend_existing": True}
    id: Optional[int] = Field(default=None, primary_key=True)
    linkedin_id: str = Field(index=True)
    
    # OAuth Fields
    access_token: Optional[str] = None
    expires_at: Optional[str] = None
    
    # Cookie Fields (The 'No Headache' method)
    li_at: Optional[str] = None
    jsessionid: Optional[str] = None
    
    # Webhook Fields
    webhook_url: Optional[str] = None
    
    # Metadata
    auth_method: str = Field(default="oauth")  # 'oauth', 'cookie', or 'webhook'
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
