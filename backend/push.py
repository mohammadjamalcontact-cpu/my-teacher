"""Send push notifications through the Expo Push Service.

Rules:
- Send in batches of at most 100 messages.
- Never write a push token to a log. Log the token id and the user id only.
- The address is read from EXPO_PUSH_URL, so tests can use a fake server.
"""
import logging
import os
from typing import Any, Dict, List, Optional

import httpx

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
BATCH_SIZE = 100
PUSH_TIMEOUT_SECONDS = 10.0


def push_url() -> str:
    return os.environ.get("EXPO_PUSH_URL") or EXPO_PUSH_URL


def build_payload(
    token: str,
    title: str,
    body: str,
    data: Optional[Dict[str, Any]] = None,
    channel: str = "default",
) -> Dict[str, Any]:
    """One Expo message. The app uses data.route to open the right screen."""
    return {
        "to": token,
        "title": title,
        "body": body,
        "sound": "default",
        "channelId": channel,
        "data": data or {},
    }


async def send_push(
    messages: List[Dict[str, Any]],
    url: Optional[str] = None,
) -> Dict[str, Any]:
    """Send messages in batches of up to 100.

    Each message is {"token_id", "user_id", "payload"}. The answer is
    {"sent", "failed", "removed_token_ids"}. A token in removed_token_ids
    answers DeviceNotRegistered, so the caller can delete it.
    """
    summary: Dict[str, Any] = {"sent": 0, "failed": 0, "removed_token_ids": []}
    if not messages:
        return summary
    target = url or push_url()
    async with httpx.AsyncClient(timeout=PUSH_TIMEOUT_SECONDS) as http:
        for start in range(0, len(messages), BATCH_SIZE):
            batch = messages[start : start + BATCH_SIZE]
            await _send_batch(http, target, batch, summary)
    return summary


async def _send_batch(
    http: httpx.AsyncClient,
    url: str,
    batch: List[Dict[str, Any]],
    summary: Dict[str, Any],
) -> None:
    payload = [message["payload"] for message in batch]
    try:
        response = await http.post(
            url,
            json=payload,
            headers={"Accept": "application/json", "Content-Type": "application/json"},
        )
    except Exception as error:
        # No token and no message text here: only the error type and the count.
        summary["failed"] += len(batch)
        logger.warning("Push batch failed: %s (%d messages, not resent)", type(error).__name__, len(batch))
        return

    if response.status_code != 200:
        summary["failed"] += len(batch)
        logger.warning("Push service answered %s for %d messages, not resent", response.status_code, len(batch))
        return

    try:
        body = response.json()
    except Exception:
        summary["failed"] += len(batch)
        logger.warning("Push service sent a reply that is not JSON (%d messages)", len(batch))
        return

    tickets = body.get("data") if isinstance(body, dict) else None
    if not isinstance(tickets, list) or len(tickets) != len(batch):
        summary["failed"] += len(batch)
        logger.warning("Push service sent an unexpected reply for %d messages", len(batch))
        return

    for message, ticket in zip(batch, tickets):
        if not isinstance(ticket, dict):
            summary["failed"] += 1
            continue
        if ticket.get("status") == "ok":
            summary["sent"] += 1
            continue
        summary["failed"] += 1
        details = ticket.get("details")
        code = details.get("error") if isinstance(details, dict) else None
        if code == "DeviceNotRegistered":
            summary["removed_token_ids"].append(message["token_id"])
        # Log the error code only. The vendor text can contain the token.
        logger.info(
            "Push not delivered for token_id=%s user_id=%s: %s",
            message.get("token_id"),
            message.get("user_id"),
            code or "error",
        )
