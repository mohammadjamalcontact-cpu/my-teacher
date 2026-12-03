import asyncio
from types import SimpleNamespace

import httpx
import pytest

import llm_resilient


class FakeTextDelta:
    def __init__(self, content):
        self.content = content


class FakeUserMessage:
    def __init__(self, text):
        self.text = text


class FakeStreamDone:
    pass


class UsageCollection:
    def __init__(self):
        self.count = 0

    async def find_one_and_update(self, query, update, **kwargs):
        self.count += update["$inc"]["count"]
        return {"_id": query["_id"], "count": self.count}


def status_error(status, headers=None, text=""):
    request = httpx.Request("POST", "https://primary.test")
    response = httpx.Response(status, request=request, headers=headers, text=text)
    return httpx.HTTPStatusError("provider error", request=request, response=response)


def make_complete_chat(callback, attempts):
    class FakeChat:
        def __init__(self, **kwargs):
            pass

        def with_model(self, *model):
            return self

        async def send_message(self, message):
            attempts["count"] += 1
            return await callback()

    return FakeChat


def install_usage_collection(monkeypatch):
    monkeypatch.setattr(llm_resilient, "_usage_collection", UsageCollection())
    monkeypatch.delenv("LLM_DAILY_SOFT_LIMIT", raising=False)


@pytest.fixture(autouse=True)
def install_provider_message_types(monkeypatch):
    monkeypatch.setattr(llm_resilient, "TextDelta", FakeTextDelta)
    monkeypatch.setattr(llm_resilient, "UserMessage", FakeUserMessage)
    monkeypatch.setattr(llm_resilient, "StreamDone", FakeStreamDone)


def disable_omniroute(monkeypatch, tmp_path):
    env_path = tmp_path / "backend.env"
    monkeypatch.setattr(llm_resilient, "ENV_PATH", env_path)


def configure_omniroute(monkeypatch, tmp_path):
    env_path = tmp_path / "backend.env"
    env_path.write_text(
        "OMNIROUTE_BASE_URL=https://gateway.test/v1\n"
        "OMNIROUTE_API_KEY=mock-key\n"
        "OMNIROUTE_MODEL=mock-model\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(llm_resilient, "ENV_PATH", env_path)


def install_no_sleep(monkeypatch):
    async def no_sleep(delay):
        return None

    monkeypatch.setattr(llm_resilient.asyncio, "sleep", no_sleep)


def test_complete_retries_429_then_succeeds(monkeypatch, tmp_path):
    install_usage_collection(monkeypatch)
    install_no_sleep(monkeypatch)
    disable_omniroute(monkeypatch, tmp_path)
    monkeypatch.setenv("EMERGENT_LLM_KEY", "test-only")
    attempts = {"count": 0}

    async def respond():
        if attempts["count"] == 1:
            raise status_error(429, {"Retry-After": "0"})
        return SimpleNamespace(content="answer")

    monkeypatch.setattr(llm_resilient, "LlmChat", make_complete_chat(respond, attempts))
    result = asyncio.run(llm_resilient.complete_text("prompt", "system"))

    assert result == "answer"
    assert attempts["count"] == 2


def test_retry_delay_honors_retry_after_header():
    exc = status_error(429, {"Retry-After": "5"})
    assert llm_resilient._retry_delay(0, exc) >= 5


def test_complete_falls_back_after_three_503_responses(monkeypatch, tmp_path):
    install_usage_collection(monkeypatch)
    install_no_sleep(monkeypatch)
    monkeypatch.setenv("EMERGENT_LLM_KEY", "test-only")
    configure_omniroute(monkeypatch, tmp_path)
    attempts = {"count": 0}

    async def fail_primary():
        raise status_error(503)

    monkeypatch.setattr(llm_resilient, "LlmChat", make_complete_chat(fail_primary, attempts))

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": "fallback answer"}}]}

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers, json):
            assert url == "https://gateway.test/v1/chat/completions"
            assert headers["Authorization"] == "Bearer mock-key"
            assert json["model"] == "mock-model"
            return FakeResponse()

    monkeypatch.setattr(llm_resilient.httpx, "AsyncClient", lambda timeout: FakeClient())
    result = asyncio.run(llm_resilient.complete_text("prompt", "system"))

    assert result == "fallback answer"
    assert attempts["count"] == 3


def test_complete_does_not_retry_401(monkeypatch, tmp_path):
    install_usage_collection(monkeypatch)
    disable_omniroute(monkeypatch, tmp_path)
    monkeypatch.setenv("EMERGENT_LLM_KEY", "test-only")
    monkeypatch.setenv("OMNIROUTE_BASE_URL", "https://ambient.test")
    monkeypatch.setenv("OMNIROUTE_API_KEY", "ambient-only")
    monkeypatch.setenv("OMNIROUTE_MODEL", "ambient-model")
    assert llm_resilient._omniroute_config() is None
    attempts = {"count": 0}

    async def fail_auth():
        raise status_error(401)

    monkeypatch.setattr(llm_resilient, "LlmChat", make_complete_chat(fail_auth, attempts))
    with pytest.raises(httpx.HTTPStatusError):
        asyncio.run(llm_resilient.complete_text("prompt", "system"))

    assert attempts["count"] == 1


def test_complete_uses_omniroute_when_emergent_integration_is_missing(monkeypatch, tmp_path):
    install_usage_collection(monkeypatch)
    configure_omniroute(monkeypatch, tmp_path)
    monkeypatch.setattr(llm_resilient, "LlmChat", None)

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": "gateway answer"}}]}

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers, json):
            assert url == "https://gateway.test/v1/chat/completions"
            return FakeResponse()

    monkeypatch.setattr(llm_resilient.httpx, "AsyncClient", lambda timeout: FakeClient())

    result = asyncio.run(llm_resilient.complete_text("prompt", "system"))

    assert result == "gateway answer"


def test_complete_reports_unconfigured_ai_when_integrations_are_missing(monkeypatch, tmp_path):
    install_usage_collection(monkeypatch)
    disable_omniroute(monkeypatch, tmp_path)
    monkeypatch.setattr(llm_resilient, "LlmChat", None)

    with pytest.raises(RuntimeError, match="no AI provider is configured"):
        asyncio.run(llm_resilient.complete_text("prompt", "system"))


def test_daily_soft_limit_routes_new_requests_to_omniroute_first(monkeypatch, tmp_path):
    usage = UsageCollection()
    usage.count = 8
    monkeypatch.setattr(llm_resilient, "_usage_collection", usage)
    monkeypatch.setenv("LLM_DAILY_SOFT_LIMIT", "10")
    monkeypatch.setenv("EMERGENT_LLM_KEY", "test-only")
    configure_omniroute(monkeypatch, tmp_path)
    primary_attempts = {"count": 0}
    gateway_attempts = {"count": 0}

    async def primary_answer():
        return SimpleNamespace(content="primary answer")

    monkeypatch.setattr(
        llm_resilient,
        "LlmChat",
        make_complete_chat(primary_answer, primary_attempts),
    )

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": "gateway answer"}}]}

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers, json):
            gateway_attempts["count"] += 1
            return FakeResponse()

    monkeypatch.setattr(llm_resilient.httpx, "AsyncClient", lambda timeout: FakeClient())

    first = asyncio.run(llm_resilient.complete_text("prompt", "system"))
    second = asyncio.run(llm_resilient.complete_text("prompt", "system"))

    assert first == "primary answer"
    assert second == "gateway answer"
    assert primary_attempts["count"] == 1
    assert gateway_attempts["count"] == 1


def test_stream_failure_after_first_token_does_not_fall_back(monkeypatch, tmp_path):
    install_usage_collection(monkeypatch)
    monkeypatch.setenv("EMERGENT_LLM_KEY", "test-only")
    configure_omniroute(monkeypatch, tmp_path)
    attempts = {"count": 0}

    class FakeChat:
        def __init__(self, **kwargs):
            pass

        def with_model(self, *model):
            return self

        async def stream_message(self, message):
            attempts["count"] += 1
            yield llm_resilient.TextDelta("first")
            raise httpx.ReadTimeout("stream interrupted")

    async def forbidden_fallback(*args, **kwargs):
        raise AssertionError("OmniRoute must not be used after a token was sent")

    monkeypatch.setattr(llm_resilient, "LlmChat", FakeChat)
    monkeypatch.setattr(llm_resilient, "_omniroute_stream", forbidden_fallback)

    async def collect():
        deltas = []
        with pytest.raises(httpx.ReadTimeout):
            async for delta in llm_resilient.stream_tutor(
                [{"role": "user", "content": "question"}],
                "system",
            ):
                deltas.append(delta)
        return deltas

    deltas = asyncio.run(collect())
    assert deltas == ["first"]
    assert attempts["count"] == 1
