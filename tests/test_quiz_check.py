import asyncio
from types import SimpleNamespace

import httpx
import pytest

import server

QUIZ = {
    "quiz_id": "quiz_test",
    "published": True,
    "deleted_at": None,
    "questions": [
        {
            "question_id": "question_1",
            "correct_index": 1,
            "explanation_en": "The correct explanation.",
            "explanation_ar": "الشرح الصحيح.",
        }
    ],
}


@pytest.mark.parametrize(
    ("answer_index", "expected_correct"),
    [(1, True), (0, False)],
)
def test_check_quiz_answer_returns_correctness(monkeypatch, answer_index, expected_correct):
    async def find_one(*args, **kwargs):
        return QUIZ

    monkeypatch.setattr(server, "db", SimpleNamespace(quizzes=SimpleNamespace(find_one=find_one)))
    server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "user_test"}

    async def send_request():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.post(
                "/api/quizzes/quiz_test/check",
                json={"question_id": "question_1", "answer_index": answer_index},
            )

    try:
        response = asyncio.run(send_request())
    finally:
        server.app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {
        "correct": expected_correct,
        "correct_index": 1,
        "explanation_en": "The correct explanation.",
        "explanation_ar": "الشرح الصحيح.",
    }


def test_check_quiz_answer_returns_404_for_unknown_question(monkeypatch):
    async def find_one(*args, **kwargs):
        return QUIZ

    monkeypatch.setattr(server, "db", SimpleNamespace(quizzes=SimpleNamespace(find_one=find_one)))
    server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "user_test"}

    async def send_request():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.post(
                "/api/quizzes/quiz_test/check",
                json={"question_id": "missing", "answer_index": 0},
            )

    try:
        response = asyncio.run(send_request())
    finally:
        server.app.dependency_overrides.clear()

    assert response.status_code == 404
    assert response.json()["detail"] == "Question not found"
