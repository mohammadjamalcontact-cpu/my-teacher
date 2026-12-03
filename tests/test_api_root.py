import asyncio

import httpx
import pytest

import server


@pytest.mark.parametrize("path", ["/api", "/api/"])
def test_api_root_returns_ok(path):
    async def send_request():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get(path)

    response = asyncio.run(send_request())

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
