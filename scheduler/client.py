"""Scheduler client for dispatching approved posts.

In single-user local mode, this directly publishes the post
or stores it for later scheduled delivery. No external FastAPI
worker is required.
"""

import logging
from typing import Dict
from datetime import datetime
from zoneinfo import ZoneInfo

from database.db import get_session
from database.models import Post, ScheduledJob
from scheduler.linkedin_poster import publish_post

logger = logging.getLogger(__name__)


IST = ZoneInfo("Asia/Kolkata")


def dispatch(thread_id: str, selected_draft: str, scheduled_at: str) -> Dict[str, str]:
    """Save the approved post to the database and optionally publish immediately.

    If scheduled_at is in the past or within 1 minute from now, publishes immediately.
    Otherwise, saves the job for the background scheduler to pick up.

    Args:
        thread_id: The LangGraph thread ID.
        selected_draft: The approved post text.
        scheduled_at: ISO 8601 timestamp for when to publish.

    Returns:
        Dict with 'status' and 'message'.
    """
    try:
        # Normalize scheduled_at to IST
        scheduled_dt = datetime.fromisoformat(scheduled_at)
        if scheduled_dt.tzinfo is None:
            scheduled_dt = scheduled_dt.replace(tzinfo=IST)
        else:
            scheduled_dt = scheduled_dt.astimezone(IST)
        scheduled_at_ist = scheduled_dt.isoformat()

        # Save to database
        with get_session() as session:
            post = Post(
                thread_id=thread_id,
                user_idea="",
                selected_draft=selected_draft,
                approved_text=selected_draft,
                status="approved",
                scheduled_at=scheduled_at_ist,
            )
            session.add(post)
            session.commit()
            session.refresh(post)
            post_id = post.id

        # Check if we should publish now or later
        now = datetime.now(IST)
        diff_seconds = (scheduled_dt - now).total_seconds()

        if diff_seconds <= 60:
            # Publish immediately
            result = publish_post(selected_draft)

            if result["status"] == "posted":
                with get_session() as session:
                    db_post = session.get(Post, post_id)
                    if db_post:
                        db_post.status = "posted"
                        db_post.posted_at = datetime.now().isoformat()
                        session.commit()

            return result
        else:
            # Save for later execution; worker will pick it up
            with get_session() as session:
                job = ScheduledJob(
                    post_id=post_id,
                    job_id=f"post_{post_id}_{thread_id[:8]}",
                    fire_at=scheduled_at_ist,
                    status="pending",
                )
                session.add(job)
                session.commit()

            logger.info(f"Post {post_id} scheduled for {scheduled_at_ist}")
            return {
                "status": "scheduled",
                "message": (
                    f"Post queued for {scheduled_at_ist}. "
                    "Run `make worker` (scheduler.worker) and keep it running to auto-post."
                ),
            }

    except Exception as e:
        logger.error(f"Dispatch failed: {e}")
        return {"status": "error", "message": str(e)}
