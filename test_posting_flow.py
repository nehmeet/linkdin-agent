#!/usr/bin/env python3
"""
Comprehensive test suite for the LinkedIn Agent posting flow.

Tests:
1. Database initialization
2. Token storage and retrieval (both OAuth and Cookie)
3. Auth method switching
4. Posting logic with mock credentials
5. End-to-end flow validation
"""

import sys
import os
import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

# Set up logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def test_database_initialization():
    """Test that the database initializes properly."""
    logger.info("=" * 60)
    logger.info("TEST 1: Database Initialization")
    logger.info("=" * 60)
    
    try:
        from database.db import init_db, get_session
        from database.models import LinkedInToken, Post, ScheduledJob
        
        # Initialize the database
        init_db()
        logger.info("✓ Database initialized successfully")
        
        # Verify we can create a session
        with get_session() as session:
            logger.info("✓ Database session created successfully")
        
        return True
    except Exception as e:
        logger.error(f"✗ Database initialization failed: {e}", exc_info=True)
        return False


def test_oauth_token_flow():
    """Test OAuth token storage and retrieval."""
    logger.info("=" * 60)
    logger.info("TEST 2: OAuth Token Storage & Retrieval")
    logger.info("=" * 60)
    
    try:
        from auth.oauth import _save_token, get_stored_token
        from database.db import get_session
        from database.models import LinkedInToken
        
        # Clear existing tokens
        with get_session() as session:
            session.query(LinkedInToken).delete()
            session.commit()
        logger.info("✓ Cleared existing tokens")
        
        # Save a test token
        test_linkedin_id = "123456789"
        test_access_token = "test_token_abc123"
        test_expires_in = 3600  # 1 hour
        
        _save_token(test_access_token, test_expires_in, test_linkedin_id)
        logger.info(f"✓ Saved OAuth token for user {test_linkedin_id}")
        
        # Retrieve the token
        retrieved = get_stored_token()
        if not retrieved:
            logger.error("✗ Failed to retrieve token")
            return False
        
        if retrieved.get("access_token") != test_access_token:
            logger.error(f"✗ Access token mismatch: expected {test_access_token}, got {retrieved.get('access_token')}")
            return False
        
        if retrieved.get("linkedin_id") != test_linkedin_id:
            logger.error(f"✗ LinkedIn ID mismatch: expected {test_linkedin_id}, got {retrieved.get('linkedin_id')}")
            return False
        
        logger.info(f"✓ Retrieved OAuth token successfully")
        logger.info(f"  - Access Token: {test_access_token}")
        logger.info(f"  - LinkedIn ID: {test_linkedin_id}")
        
        return True
    except Exception as e:
        logger.error(f"✗ OAuth token flow failed: {e}", exc_info=True)
        return False


def test_cookie_auth_flow():
    """Test cookie-based authentication storage and retrieval."""
    logger.info("=" * 60)
    logger.info("TEST 3: Cookie-Based Auth Storage & Retrieval")
    logger.info("=" * 60)
    
    try:
        from auth.cookie_auth import save_cookie_auth, get_cookie_auth
        from database.db import get_session
        from database.models import LinkedInToken
        
        # Clear existing tokens
        with get_session() as session:
            session.query(LinkedInToken).delete()
            session.commit()
        logger.info("✓ Cleared existing tokens")
        
        # Save test cookies
        test_linkedin_id = "987654321"
        test_li_at = "AQEDAREs5cgBp_3lAAABjXKvJ4wAAAGNd4MrEw8AQED"
        test_jsessionid = '"2F403E2B20E73D4B5C0E1234567890"'
        
        save_cookie_auth(test_li_at, test_jsessionid, test_linkedin_id)
        logger.info(f"✓ Saved cookie auth for user {test_linkedin_id}")
        
        # Retrieve the cookies
        retrieved = get_cookie_auth()
        if not retrieved:
            logger.error("✗ Failed to retrieve cookie auth")
            return False
        
        if retrieved.get("li_at") != test_li_at:
            logger.error(f"✗ li_at mismatch")
            return False
        
        if retrieved.get("linkedin_id") != test_linkedin_id:
            logger.error(f"✗ LinkedIn ID mismatch")
            return False
        
        logger.info(f"✓ Retrieved cookie auth successfully")
        logger.info(f"  - li_at: {test_li_at[:30]}...")
        logger.info(f"  - JSESSIONID: {test_jsessionid[:30]}...")
        logger.info(f"  - LinkedIn ID: {test_linkedin_id}")
        logger.info(f"  - CSRF Token: {retrieved.get('csrf_token', 'N/A')[:30]}...")
        
        return True
    except Exception as e:
        logger.error(f"✗ Cookie auth flow failed: {e}", exc_info=True)
        return False


def test_auth_method_detection():
    """Test that auth method detection works correctly."""
    logger.info("=" * 60)
    logger.info("TEST 4: Auth Method Detection")
    logger.info("=" * 60)
    
    try:
        from auth.cookie_auth import get_auth_method, save_cookie_auth
        from auth.oauth import _save_token
        from database.db import get_session
        from database.models import LinkedInToken
        
        # Test with no auth
        with get_session() as session:
            session.query(LinkedInToken).delete()
            session.commit()
        
        method = get_auth_method()
        if method != "none":
            logger.error(f"✗ Expected 'none' auth method, got '{method}'")
            return False
        logger.info("✓ Correctly detected 'none' when no credentials stored")
        
        # Test with OAuth
        _save_token("test_token", 3600, "123456")
        method = get_auth_method()
        if method != "oauth":
            logger.error(f"✗ Expected 'oauth' auth method, got '{method}'")
            return False
        logger.info("✓ Correctly detected 'oauth' auth method")
        
        # Test with Cookie (switches from OAuth)
        save_cookie_auth("test_li_at", "test_jsessionid", "987654")
        method = get_auth_method()
        if method != "cookie":
            logger.error(f"✗ Expected 'cookie' auth method, got '{method}'")
            return False
        logger.info("✓ Correctly detected 'cookie' auth method after switching")
        
        return True
    except Exception as e:
        logger.error(f"✗ Auth method detection failed: {e}", exc_info=True)
        return False


def test_post_dispatch_logic():
    """Test the post dispatch logic and database operations."""
    logger.info("=" * 60)
    logger.info("TEST 5: Post Dispatch & Database Logic")
    logger.info("=" * 60)
    
    try:
        from scheduler.client import dispatch
        from database.db import get_session
        from database.models import Post, ScheduledJob
        from zoneinfo import ZoneInfo
        
        # Clear existing posts
        with get_session() as session:
            session.query(Post).delete()
            session.query(ScheduledJob).delete()
            session.commit()
        logger.info("✓ Cleared existing posts")
        
        # Test immediate dispatch (within 60 seconds)
        thread_id = "test-thread-123"
        selected_draft = "Test post content for immediate posting"
        
        # Schedule for 30 seconds from now (should publish immediately since we don't have auth)
        now = datetime.now(ZoneInfo("Asia/Kolkata"))
        future_time = now + timedelta(seconds=30)
        
        # This should fail gracefully because we have no valid auth
        result = dispatch(thread_id, selected_draft, future_time.isoformat())
        logger.info(f"✓ Dispatch returned: {result}")
        
        # Verify post was saved to database
        with get_session() as session:
            posts = session.query(Post).all()
            if not posts:
                logger.error("✗ Post was not saved to database")
                return False
        
        logger.info(f"✓ Post saved to database: {posts[0].id}")
        
        # Test future dispatch (more than 60 seconds away)
        thread_id_future = "test-thread-456"
        selected_draft_future = "Test post for scheduled delivery"
        far_future = now + timedelta(hours=1)
        
        result = dispatch(thread_id_future, selected_draft_future, far_future.isoformat())
        logger.info(f"✓ Future dispatch returned: {result}")
        
        # Verify scheduled job was created
        with get_session() as session:
            jobs = session.query(ScheduledJob).all()
            if not jobs:
                logger.error("✗ Scheduled job was not created")
                return False
        
        logger.info(f"✓ Scheduled job created: {jobs[0].job_id}")
        
        return True
    except Exception as e:
        logger.error(f"✗ Post dispatch logic failed: {e}", exc_info=True)
        return False


def test_posting_error_handling():
    """Test that posting error handling works correctly with missing auth."""
    logger.info("=" * 60)
    logger.info("TEST 6: Posting Error Handling")
    logger.info("=" * 60)
    
    try:
        from scheduler.linkedin_poster import publish_post
        from database.db import get_session
        from database.models import LinkedInToken
        
        # Clear all auth
        with get_session() as session:
            session.query(LinkedInToken).delete()
            session.commit()
        logger.info("✓ Cleared all auth credentials")
        
        # Attempt to publish without auth
        result = publish_post("Test post")
        
        if result.get("status") == "error":
            logger.info(f"✓ Correctly returned error: {result.get('message')}")
            return True
        else:
            logger.error(f"✗ Expected error status, got: {result}")
            return False
    except Exception as e:
        logger.error(f"✗ Posting error handling failed: {e}", exc_info=True)
        return False


def run_all_tests():
    """Run all tests and report results."""
    logger.info("\n" + "=" * 60)
    logger.info("LINKEDIN AGENT - POSTING FLOW TEST SUITE")
    logger.info("=" * 60 + "\n")
    
    tests = [
        ("Database Initialization", test_database_initialization),
        ("OAuth Token Flow", test_oauth_token_flow),
        ("Cookie Auth Flow", test_cookie_auth_flow),
        ("Auth Method Detection", test_auth_method_detection),
        ("Post Dispatch Logic", test_post_dispatch_logic),
        ("Posting Error Handling", test_posting_error_handling),
    ]
    
    results = {}
    for test_name, test_func in tests:
        try:
            results[test_name] = test_func()
        except Exception as e:
            logger.error(f"Test '{test_name}' crashed: {e}", exc_info=True)
            results[test_name] = False
    
    # Print summary
    logger.info("\n" + "=" * 60)
    logger.info("TEST RESULTS SUMMARY")
    logger.info("=" * 60)
    
    passed = sum(1 for v in results.values() if v)
    total = len(results)
    
    for test_name, result in results.items():
        status = "✓ PASS" if result else "✗ FAIL"
        logger.info(f"{status}: {test_name}")
    
    logger.info("=" * 60)
    logger.info(f"Total: {passed}/{total} tests passed")
    logger.info("=" * 60 + "\n")
    
    return passed == total


if __name__ == "__main__":
    success = run_all_tests()
    sys.exit(0 if success else 1)
