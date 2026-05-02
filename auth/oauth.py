"""LinkedIn OAuth 2.0 authentication module.

Implements the 3-legged OAuth flow for LinkedIn API access.
Uses the database to persist tokens across sessions.
"""

import logging
import time
from typing import Optional, Dict
from urllib.parse import urlencode

import httpx
from sqlmodel import select
from config.settings import settings
from database.db import get_session
from database.models import LinkedInToken

__all__ = [
    "start_oauth_flow",
    "exchange_code_for_token",
    "get_stored_token",
    "is_authenticated",
    "revoke_token",
    "save_manual_token",
]

logger = logging.getLogger(__name__)

LINKEDIN_AUTH_URL = "https://www.linkedin.com/oauth/v2/authorization"
LINKEDIN_TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken"
LINKEDIN_PROFILE_URL = "https://api.linkedin.com/v2/userinfo"

# Required scopes for posting content
SCOPES = ["openid", "profile", "w_member_social"]


def start_oauth_flow() -> str:
    """Generate the LinkedIn OAuth authorization URL.

    Returns:
        The full authorization URL to redirect the user to.
    """
    params = {
        "response_type": "code",
        "client_id": settings.LINKEDIN_CLIENT_ID,
        "redirect_uri": settings.LINKEDIN_REDIRECT_URI,
        "scope": " ".join(SCOPES),
    }
    return f"{LINKEDIN_AUTH_URL}?{urlencode(params)}"


def exchange_code_for_token(auth_code: str) -> Dict[str, str]:
    """Exchange the authorization code for an access token.

    Args:
        auth_code: The authorization code returned from LinkedIn redirect.

    Returns:
        Dict with 'access_token', 'expires_in', and 'linkedin_id'.

    Raises:
        ValueError: If the token exchange fails.
    """
    payload = {
        "grant_type": "authorization_code",
        "code": auth_code,
        "redirect_uri": settings.LINKEDIN_REDIRECT_URI,
        "client_id": settings.LINKEDIN_CLIENT_ID,
        "client_secret": settings.LINKEDIN_CLIENT_SECRET,
    }

    response = httpx.post(LINKEDIN_TOKEN_URL, data=payload)

    if response.status_code != 200:
        logger.error(f"Token exchange failed: {response.text}")
        raise ValueError(f"LinkedIn token exchange failed: {response.text}")

    token_data = response.json()
    access_token = token_data["access_token"]
    expires_in = token_data.get("expires_in", 5184000)  # Default 60 days

    # Fetch the user's LinkedIn ID (sub)
    linkedin_id = _fetch_linkedin_id(access_token)

    # Persist to database
    _save_token(access_token, expires_in, linkedin_id)

    return {
        "access_token": access_token,
        "expires_in": str(expires_in),
        "linkedin_id": linkedin_id,
    }


def _fetch_linkedin_id(access_token: str) -> str:
    """Fetch the authenticated user's LinkedIn sub (unique ID)."""
    headers = {"Authorization": f"Bearer {access_token}"}
    response = httpx.get(LINKEDIN_PROFILE_URL, headers=headers)

    if response.status_code != 200:
        logger.error(f"Profile fetch failed: {response.text}")
        raise ValueError(f"Could not fetch LinkedIn profile: {response.text}")

    return response.json().get("sub", "")


def _save_token(access_token: str, expires_in: int, linkedin_id: str) -> None:
    """Persist the OAuth token to the database."""
    expires_at = int(time.time()) + expires_in

    with get_session() as session:
        # Remove old tokens for this user
        existing = session.exec(
            select(LinkedInToken).where(LinkedInToken.linkedin_id == linkedin_id)
        ).all()
        for old in existing:
            session.delete(old)

        token = LinkedInToken(
            linkedin_id=linkedin_id,
            access_token=access_token,
            expires_at=str(expires_at),
            auth_method="oauth"
        )
        session.add(token)
        session.commit()
        logger.info(f"OAuth token saved for LinkedIn user {linkedin_id} (expires at {expires_at})")


def get_stored_token() -> Optional[Dict[str, str]]:
    """Retrieve a valid stored token from the database.

    Returns:
        Dict with 'access_token' and 'linkedin_id', or None if no valid token exists.
    """
    with get_session() as session:
        # Only look for OAuth-based tokens here
        tokens = session.exec(
            select(LinkedInToken).where(LinkedInToken.auth_method == "oauth")
        ).all()
        
        if not tokens:
            return None

        token = tokens[0]
        if not token.expires_at:
            return None
            
        expires_at = int(token.expires_at)

        if time.time() >= expires_at:
            logger.warning("Stored LinkedIn token has expired.")
            session.delete(token)
            session.commit()
            return None

        return {
            "access_token": token.access_token,
            "linkedin_id": token.linkedin_id,
        }


def is_authenticated() -> bool:
    """Check if a valid LinkedIn token exists."""
    return get_stored_token() is not None


def revoke_token() -> None:
    """Remove all stored tokens (logout)."""
    with get_session() as session:
        tokens = session.exec(select(LinkedInToken)).all()
        for t in tokens:
            session.delete(t)
        session.commit()
        logger.info("All LinkedIn tokens revoked.")


def save_manual_token(access_token: str, linkedin_id: str) -> None:
    """Save a manually provided access token (Quick Setup method).

    Args:
        access_token: A valid LinkedIn access token.
        linkedin_id: The user's LinkedIn identifier.
    """
    # Default to 60-day expiry for manually entered tokens
    _save_token(access_token, 5184000, linkedin_id)
    logger.info(f"Manual token saved for LinkedIn user {linkedin_id}")

