"""LinkedIn Cookie Authentication module.

Implements the "No Headache" method using session cookies (li_at and JSESSIONID).
"""

import logging
from typing import Optional, Dict
from sqlmodel import select
from database.db import get_session
from database.models import LinkedInToken

logger = logging.getLogger(__name__)

def save_cookie_auth(li_at: str, jsessionid: str, linkedin_id: str) -> None:
    """Save LinkedIn session cookies to the database."""
    if not li_at or not jsessionid or not linkedin_id:
        logger.error("Cannot save cookie auth: missing li_at, jsessionid, or linkedin_id")
        raise ValueError("li_at, jsessionid, and linkedin_id are all required")
    
    with get_session() as session:
        # Remove any existing LinkedIn authentication records (OAuth or cookie)
        existing = session.exec(select(LinkedInToken)).all()
        for old in existing:
            session.delete(old)
        
        # Save new cookie-based auth
        new_auth = LinkedInToken(
            linkedin_id=linkedin_id,
            li_at=li_at,
            jsessionid=jsessionid,
            auth_method="cookie"
        )
        session.add(new_auth)
        session.commit()
        logger.info(f"Cookie-based auth saved for user {linkedin_id}")

def get_auth_method() -> str:
    """Check which authentication method is currently configured."""
    with get_session() as session:
        tokens = session.exec(select(LinkedInToken)).all()
        if not tokens:
            return "none"
        return tokens[0].auth_method

def get_cookie_auth() -> Optional[Dict[str, str]]:
    """Retrieve stored cookies and generate CSRF token."""
    with get_session() as session:
        tokens = session.exec(select(LinkedInToken).where(LinkedInToken.auth_method == "cookie")).all()
        if not tokens:
            logger.warning("No cookie-based authentication found in database.")
            return None
        
        token = tokens[0]
        if not token.li_at or not token.jsessionid:
            logger.error("Cookie-based auth is incomplete (missing li_at or jsessionid).")
            return None
        
        # CSRF token generation for Voyager API - use JSESSIONID directly or from header
        csrf_token = token.jsessionid.strip('"')
        
        return {
            "li_at": token.li_at,
            "jsessionid": token.jsessionid,
            "csrf_token": csrf_token,
            "linkedin_id": token.linkedin_id
        }

def is_cookie_authenticated() -> bool:
    """Check if cookie-based auth is configured."""
    return get_cookie_auth() is not None

