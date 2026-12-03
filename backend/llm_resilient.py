import asyncio
import json
import logging
import math
import os
import random
import uuid
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, AsyncIterator, Awaitable, Callable, Dict, List, Optional

import httpx
from dotenv import dotenv_values
from pymongo import ReturnDocument

try:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
except ModuleNotFoundError as exc:
    if exc.name != "emergentintegrations":
        raise
    LlmChat = None
    StreamDone = None
    TextDelta = None
    UserMessage = None

logger = logging.getLogger(__name__)
ENV_PATH = Path(__file__).with_name(".env")

TUTOR_MODEL = ("openai", "gpt-5.6-terra")
FEEDBACK_MODEL = ("openai", "gpt-5.4-mini")
STREAM_TIMEOUT_SECONDS = 60
MAX_RETRIES = 2
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504, 529}

_usage_collection: Optional[Any] = None


def configure_usage_collection(collection: Any) -> None:
    global _usage_collection
    _usage_collection = collection


def _omniroute_config() -> Optional[Dict[str, str]]:
    values = dotenv_values(ENV_PATH, interpolate=False)
    base_url = (values.get("OMNIROUTE_BASE_URL") or "").strip().rstrip("/")
    api_key = (values.get("OMNIROUTE_API_KEY") or "").strip()
    model = (values.get("OMNIROUTE_MODEL") or "").strip()
    if not base_url or not api_key or not model:
        return None
    return {"base_url": base_url, "api_key": api_key, "model": model}


async def _record_daily_request() -> tuple[int, bool]:
    if _usage_collection is None:
        raise RuntimeError("LLM usage collection has not been configured")

    today = datetime.now(timezone.utc).date().isoformat()
    usage = await _usage_collection.find_one_and_update(
        {"_id": today},
        {"$inc": {"count": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    if not usage or not isinstance(usage.get("count"), int):
        raise RuntimeError("Failed to record daily LLM usage")

    raw_limit = os.getenv("LLM_DAILY_SOFT_LIMIT")
    if not raw_limit:
        return usage["count"], False
    try:
        daily_limit = int(raw_limit)
    except ValueError as exc:
        raise ValueError("LLM_DAILY_SOFT_LIMIT must be a positive integer") from exc
    if daily_limit <= 0:
        raise ValueError("LLM_DAILY_SOFT_LIMIT must be a positive integer")
    previous_count = usage["count"] - 1
    return usage["count"], previous_count >= math.ceil(daily_limit * 0.9)


def _status_code(exc: Exception) -> Optional[int]:
    status = getattr(exc, "status_code", None)
    if status is None:
        status = getattr(getattr(exc, "response", None), "status_code", None)
    return status if isinstance(status, int) else None


def _is_quota_error(exc: Exception) -> bool:
    messages = [str(exc)]
    response = getattr(exc, "response", None)
    if response is not None:
        messages.append(getattr(response, "text", ""))
    combined = " ".join(messages).lower()
    return "insufficient balance" in combined or "quota" in combined


def _is_retryable(exc: Exception) -> bool:
    status = _status_code(exc)
    if status is not None:
        return status in RETRYABLE_STATUS_CODES
    return isinstance(
        exc,
        (httpx.RequestError, asyncio.TimeoutError, TimeoutError, ConnectionError, OSError),
    )


def _failure_reason(exc: Exception) -> str:
    if _is_quota_error(exc):
        return "quota_or_billing"
    if _is_retryable(exc):
        return "retries_exhausted"
    return "non_retryable_error"


def _retry_after_seconds(exc: Exception) -> Optional[float]:
    headers = getattr(getattr(exc, "response", None), "headers", {})
    value = headers.get("retry-after") if headers else None
    if value is None:
        return None
    try:
        return max(0.0, float(value))
    except ValueError:
        try:
            retry_at = parsedate_to_datetime(value)
            if retry_at.tzinfo is None:
                retry_at = retry_at.replace(tzinfo=timezone.utc)
            return max(0.0, (retry_at - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError, OverflowError):
            return None


def _retry_delay(attempt: int, exc: Exception) -> float:
    backoff = min(0.5 * (2**attempt) + random.uniform(0.0, 0.25), 10.0)
    retry_after = _retry_after_seconds(exc)
    return max(backoff, retry_after or 0.0)


async def _with_retries(
    provider: str,
    operation: Callable[[], Awaitable[str]],
    timeout: float,
) -> str:
    for attempt in range(MAX_RETRIES + 1):
        try:
            return await asyncio.wait_for(operation(), timeout=timeout)
        except Exception as exc:
            if _is_quota_error(exc) or not _is_retryable(exc) or attempt >= MAX_RETRIES:
                raise
            logger.warning(
                "LLM retry provider=%s attempt=%s status=%s",
                provider,
                attempt + 1,
                _status_code(exc),
            )
            await asyncio.sleep(_retry_delay(attempt, exc))
    raise RuntimeError("LLM retry loop exhausted unexpectedly")


async def _with_stream_retries(
    provider: str,
    operation: Callable[[], AsyncIterator[str]],
    timeout: float,
) -> AsyncIterator[str]:
    for attempt in range(MAX_RETRIES + 1):
        sent_token = False
        try:
            async with asyncio.timeout(timeout):
                async for delta in operation():
                    sent_token = True
                    yield delta
            return
        except Exception as exc:
            if sent_token or _is_quota_error(exc) or not _is_retryable(exc) or attempt >= MAX_RETRIES:
                raise
            logger.warning(
                "LLM retry provider=%s attempt=%s status=%s",
                provider,
                attempt + 1,
                _status_code(exc),
            )
            await asyncio.sleep(_retry_delay(attempt, exc))


async def _primary_complete(prompt: str, system: str) -> str:
    chat = LlmChat(
        api_key=os.environ["EMERGENT_LLM_KEY"],
        session_id=f"feedback-{uuid.uuid4().hex[:8]}",
        system_message=system,
    ).with_model(*FEEDBACK_MODEL)
    response = await chat.send_message(UserMessage(text=prompt))
    return (response.content if hasattr(response, "content") else str(response)) or ""


async def _primary_stream(messages: List[Dict[str, str]], system: str) -> AsyncIterator[str]:
    history = [message for message in messages if message.get("role") != "system"]
    if not history:
        return
    latest = history[-1]
    chat = LlmChat(
        api_key=os.environ["EMERGENT_LLM_KEY"],
        session_id=f"tutor-{uuid.uuid4().hex[:8]}",
        system_message=system,
        initial_messages=history[:-1],
    ).with_model(*TUTOR_MODEL)
    async for event in chat.stream_message(UserMessage(text=latest["content"])):
        if isinstance(event, TextDelta) and event.content:
            yield event.content
        elif isinstance(event, StreamDone):
            return


def _chat_messages(prompt: str, system: str) -> List[Dict[str, str]]:
    return [{"role": "system", "content": system}, {"role": "user", "content": prompt}]


async def _omniroute_complete(prompt: str, system: str, config: Dict[str, str], timeout: float) -> str:
    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.post(
            f"{config['base_url']}/chat/completions",
            headers={"Authorization": f"Bearer {config['api_key']}"},
            json={
                "model": config["model"],
                "messages": _chat_messages(prompt, system),
            },
        )
    response.raise_for_status()
    return response.json()["choices"][0]["message"]["content"]


async def _omniroute_stream(
    messages: List[Dict[str, str]],
    system: str,
    config: Dict[str, str],
) -> AsyncIterator[str]:
    history = [message for message in messages if message.get("role") != "system"]
    payload_messages = [{"role": "system", "content": system}, *history]
    async with httpx.AsyncClient(timeout=STREAM_TIMEOUT_SECONDS) as client:
        async with asyncio.timeout(STREAM_TIMEOUT_SECONDS):
            async with client.stream(
                "POST",
                f"{config['base_url']}/chat/completions",
                headers={"Authorization": f"Bearer {config['api_key']}"},
                json={"model": config["model"], "messages": payload_messages, "stream": True},
            ) as response:
                if response.is_error:
                    await response.aread()
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if not data:
                        continue
                    if data == "[DONE]":
                        return
                    chunk = json.loads(data)
                    delta = chunk.get("choices", [{}])[0].get("delta", {}).get("content")
                    if delta:
                        yield delta


async def complete_text(prompt: str, system: str, timeout: float = 20) -> str:
    count, prefer_omniroute = await _record_daily_request()
    config = _omniroute_config()
    if LlmChat is None:
        if not config:
            raise RuntimeError("AI features are unavailable because no AI provider is configured")
        text = await _with_retries(
            "omniroute",
            lambda: _omniroute_complete(prompt, system, config, timeout),
            timeout,
        )
        logger.info("LLM provider=omniroute answered requests_today=%s", count)
        return text

    try_omniroute_first = bool(config and prefer_omniroute)

    if try_omniroute_first:
        logger.info("LLM provider order=omniroute-first reason=daily_soft_limit")
        try:
            text = await _with_retries(
                "omniroute",
                lambda: _omniroute_complete(prompt, system, config, timeout),
                timeout,
            )
            logger.info("LLM provider=omniroute answered requests_today=%s", count)
            return text
        except Exception as exc:
            logger.warning("LLM preferred provider failed provider=omniroute reason=%s", _failure_reason(exc))

    try:
        text = await _with_retries(
            "emergentintegrations",
            lambda: _primary_complete(prompt, system),
            timeout,
        )
    except Exception as exc:
        if try_omniroute_first or not config or not (_is_quota_error(exc) or _is_retryable(exc)):
            raise
        logger.warning("LLM fallback provider=omniroute reason=%s", _failure_reason(exc))
        text = await _with_retries(
            "omniroute",
            lambda: _omniroute_complete(prompt, system, config, timeout),
            timeout,
        )
        logger.info("LLM provider=omniroute answered requests_today=%s", count)
        return text

    logger.info("LLM provider=emergentintegrations answered requests_today=%s", count)
    return text


async def stream_tutor(messages: List[Dict[str, str]], system: str) -> AsyncIterator[str]:
    count, prefer_omniroute = await _record_daily_request()
    config = _omniroute_config()
    if LlmChat is None:
        if not config:
            raise RuntimeError("AI features are unavailable because no AI provider is configured")
        async for delta in _with_stream_retries(
            "omniroute",
            lambda: _omniroute_stream(messages, system, config),
            STREAM_TIMEOUT_SECONDS,
        ):
            yield delta
        logger.info("LLM provider=omniroute answered requests_today=%s", count)
        return

    try_omniroute_first = bool(config and prefer_omniroute)
    omniroute_attempted = False

    if try_omniroute_first:
        omniroute_attempted = True
        logger.info("LLM provider order=omniroute-first reason=daily_soft_limit")
        sent_token = False
        try:
            async for delta in _with_stream_retries(
                "omniroute",
                lambda: _omniroute_stream(messages, system, config),
                STREAM_TIMEOUT_SECONDS,
            ):
                sent_token = True
                yield delta
            logger.info("LLM provider=omniroute answered requests_today=%s", count)
            return
        except Exception as exc:
            if sent_token:
                raise
            logger.warning("LLM preferred provider failed provider=omniroute reason=%s", _failure_reason(exc))

    sent_token = False
    try:
        async for delta in _with_stream_retries(
            "emergentintegrations",
            lambda: _primary_stream(messages, system),
            STREAM_TIMEOUT_SECONDS,
        ):
            sent_token = True
            yield delta
        logger.info("LLM provider=emergentintegrations answered requests_today=%s", count)
        return
    except Exception as exc:
        if sent_token or omniroute_attempted or not config or not (_is_quota_error(exc) or _is_retryable(exc)):
            raise
        logger.warning("LLM fallback provider=omniroute reason=%s", _failure_reason(exc))

    async for delta in _with_stream_retries(
        "omniroute",
        lambda: _omniroute_stream(messages, system, config),
        STREAM_TIMEOUT_SECONDS,
    ):
        yield delta
    logger.info("LLM provider=omniroute answered requests_today=%s", count)
