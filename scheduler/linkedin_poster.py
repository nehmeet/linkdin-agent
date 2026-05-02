"""LinkedIn post publisher.

Posts content to LinkedIn via Make.com Webhook.
"""

import logging
from typing import Dict

import httpx

logger = logging.getLogger(__name__)

def publish_post(text: str) -> Dict[str, str]:
    """Publish a text post to LinkedIn via Make.com webhook.

    Args:
        text: The post content to publish.

    Returns:
        Dict with 'status' ('posted' or 'error') and 'message'.
    """
    from auth.webhook_auth import get_webhook_url
    
    if not text or not text.strip():
        logger.error("Cannot publish empty post.")
        return {"status": "error", "message": "Post text cannot be empty."}

    webhook_url = get_webhook_url()
    if not webhook_url:
        error_msg = "Make.com Webhook URL is not configured. Please set it in Settings."
        logger.error(error_msg)
        return {"status": "error", "message": error_msg}

    logger.info("Publishing post using Make.com webhook...")
    
    payload = {
        "text": text
    }

    try:
        response = httpx.post(webhook_url, json=payload, timeout=30)
        
        if response.status_code in (200, 201):
            logger.info("Successfully published to Make.com Webhook.")
            return {"status": "posted", "message": "Post sent to Make.com successfully!"}
        else:
            error_msg = f"Webhook error {response.status_code}: {response.text[:200]}"
            logger.error(error_msg)
            return {"status": "error", "message": error_msg}

    except httpx.TimeoutException as e:
        logger.error(f"Webhook timeout: {e}")
        return {"status": "error", "message": "Webhook timeout. Please try again."}
    except Exception as e:
        logger.error(f"Webhook exception: {e}", exc_info=True)
        return {"status": "error", "message": f"Webhook Exception: {str(e)}"}
