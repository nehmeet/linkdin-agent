"""Background scheduler worker for queued LinkedIn posts.

Runs with: PYTHONPATH=. uvicorn scheduler.worker:app --reload
"""

import logging
import os
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import httpx

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from sqlmodel import select

from database.db import init_db, get_session
from database.models import Post, ScheduledJob
from scheduler.linkedin_poster import publish_post

logger = logging.getLogger("scheduler.worker")

app = FastAPI(title="LinkedIn Scheduler Worker")
scheduler = AsyncIOScheduler()


IST = ZoneInfo("Asia/Kolkata")
EXPRESS_BASE_URL = os.getenv("EXPRESS_BASE_URL", "http://localhost:5001")


def process_pending_jobs():
    """Poll pending ScheduledJob rows and publish when due (IST)."""
    now = datetime.now(IST)
    with get_session() as session:
        jobs = session.exec(
            select(ScheduledJob).where(ScheduledJob.status == "pending")
        ).all()

        for job in jobs:
            try:
                fire_at = datetime.fromisoformat(job.fire_at)
                if fire_at.tzinfo is None:
                    fire_at = fire_at.replace(tzinfo=IST)
                else:
                    fire_at = fire_at.astimezone(IST)
            except Exception:
                logger.error(f"Job {job.id} has invalid fire_at: {job.fire_at}")
                job.status = "failed"
                session.add(job)
                session.commit()
                continue

            if fire_at > now:
                continue

            post = session.get(Post, job.post_id)
            if not post or post.is_deleted:
                logger.error(f"Job {job.id} missing post {job.post_id}")
                job.status = "failed"
                session.add(job)
                session.commit()
                continue

            text = post.approved_text or post.selected_draft or post.draft_1 or post.draft_2 or post.draft_3
            if not text:
                logger.error(f"Job {job.id} has no text to publish")
                job.status = "failed"
                session.add(job)
                session.commit()
                continue

            result = publish_post(text)
            if result.get("status") == "posted":
                post.status = "posted"
                post.posted_at = datetime.now(IST).isoformat()
                job.status = "done"
                session.add(post)
                session.add(job)
                session.commit()
                logger.info(f"Posted job {job.id} for post {post.id}")
                # Inform Express (Mongo) to mark as posted by threadId
                try:
                    httpx.post(
                        f"{EXPRESS_BASE_URL}/api/posts/mark-posted",
                        json={"threadId": post.thread_id, "postedAt": post.posted_at},
                        timeout=10,
                    )
                except Exception as e:
                    logger.error(f"Failed to mark Mongo post as posted: {e}")
            else:
                job.status = "failed"
                session.add(job)
                session.commit()
                logger.error(f"Job {job.id} failed: {result}")

def process_mongo_scheduled():
    """Poll MongoDB (via Express) for scheduled posts that are now due and publish them."""
    now = datetime.now(IST)
    try:
        # Get all scheduled posts from Express/MongoDB
        resp = httpx.get(f"{EXPRESS_BASE_URL}/api/posts?limit=50&offset=0", timeout=10)
        if resp.status_code != 200:
            return
        data = resp.json()
        posts_list = data.get("posts", data) if isinstance(data, dict) else data

        for post in posts_list:
            if post.get("status") != "scheduled":
                continue
            if post.get("isDeleted"):
                continue

            scheduled_at_raw = post.get("scheduledAt") or post.get("scheduled_at")
            if not scheduled_at_raw:
                continue

            try:
                fire_at = datetime.fromisoformat(scheduled_at_raw.replace("Z", "+00:00"))
                if fire_at.tzinfo is None:
                    fire_at = fire_at.replace(tzinfo=IST)
                else:
                    fire_at = fire_at.astimezone(IST)
            except Exception:
                continue

            if fire_at > now:
                continue

            # Time to publish!
            text = post.get("approvedText") or post.get("selectedDraft") or post.get("draft1") or post.get("draft2") or post.get("draft3")
            if not text:
                continue

            logger.info(f"Publishing scheduled Mongo post {post.get('_id')} (due: {fire_at})")
            result = publish_post(text)

            if result.get("status") == "posted":
                # Mark as posted in MongoDB
                try:
                    httpx.post(
                        f"{EXPRESS_BASE_URL}/api/posts/mark-posted",
                        json={"threadId": post.get("threadId"), "postedAt": datetime.now(IST).isoformat()},
                        timeout=10,
                    )
                    logger.info(f"Mongo post {post.get('_id')} published successfully!")
                except Exception as e:
                    logger.error(f"Failed to mark Mongo post as posted: {e}")
            else:
                logger.error(f"Failed to publish Mongo post {post.get('_id')}: {result}")

    except Exception as e:
        logger.error(f"process_mongo_scheduled error: {e}")


@app.on_event("startup")
def startup_event():
    init_db()
    scheduler.add_job(
        process_pending_jobs,
        "interval",
        seconds=15,
        id="poller",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=300,
    )
    scheduler.add_job(
        process_mongo_scheduled,
        "interval",
        seconds=15,
        id="mongo_poller",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=300,
    )
    scheduler.start()
    logger.info("Scheduler worker started — polling every 15 seconds (SQLite + MongoDB)")


@app.get("/health")
def health():
    return {"status": "ok", "scheduler_running": scheduler.running}


@app.post("/run-once")
def run_once():
    """Manually trigger a poll for due jobs."""
    process_pending_jobs()
    process_mongo_scheduled()
    return {"status": "ok", "message": "Both pollers executed"}

