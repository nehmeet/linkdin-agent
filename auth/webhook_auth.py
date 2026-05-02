"""Make.com Webhook Authentication module.

Stores the webhook URL in the database.
"""

import logging
from typing import Optional
from sqlmodel import select
from database.db import get_session
from database.models import LinkedInToken

logger = logging.getLogger(__name__)

def save_webhook_auth(webhook_url: str) -> None:
    """Save Make.com webhook URL to the database."""
    if not webhook_url:
        raise ValueError("webhook_url is required")
    
    with get_session() as session:
        existing = session.exec(select(LinkedInToken)).all()
        for old in existing:
            session.delete(old)
        
        new_auth = LinkedInToken(
            linkedin_id="webhook_user",
            webhook_url=webhook_url,
            auth_method="webhook"
        )
        session.add(new_auth)
        session.commit()
        logger.info(f"Webhook URL saved")

def get_auth_method() -> str:
    """Check which authentication method is currently configured."""
    with get_session() as session:
        tokens = session.exec(select(LinkedInToken)).all()
        if not tokens:
            return "none"
        return tokens[0].auth_method

def get_webhook_url() -> Optional[str]:
    """Retrieve stored webhook URL."""
    with get_session() as session:
        tokens = session.exec(select(LinkedInToken).where(LinkedInToken.auth_method == "webhook")).all()
        if not tokens:
            return None
        return tokens[0].webhook_url
