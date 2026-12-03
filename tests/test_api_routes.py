"""Route integration tests backed by in-memory collection fakes, not live MongoDB."""

import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace

import httpx
import pytest

import server


class MemoryCursor:
    def __init__(self, documents):
        self.documents = documents

    def sort(self, key, direction=1):
        self.documents.sort(
            key=lambda document: document.get(key, datetime.min.replace(tzinfo=timezone.utc)),
            reverse=direction < 0,
        )
        return self

    async def to_list(self, length):
        return self.documents[:length]


class MemoryCollection:
    def __init__(self, documents=None):
        self.documents = list(documents or [])

    @classmethod
    def matches(cls, document, query):
        for key, expected in query.items():
            if key == "$or":
                if not any(cls.matches(document, option) for option in expected):
                    return False
            elif isinstance(expected, dict) and "$in" in expected:
                if document.get(key) not in expected["$in"]:
                    return False
            elif document.get(key) != expected:
                return False
        return True

    async def find_one(self, query, projection=None):
        return next((doc for doc in self.documents if self.matches(doc, query)), None)

    def find(self, query, projection=None):
        return MemoryCursor([doc for doc in self.documents if self.matches(doc, query)])

    async def insert_one(self, document):
        self.documents.append(dict(document))
        return SimpleNamespace(inserted_id=len(self.documents))

    async def update_one(self, query, update):
        document = await self.find_one(query)
        if document is None:
            return SimpleNamespace(matched_count=0)
        document.update(update.get("$set", {}))
        return SimpleNamespace(matched_count=1)

    async def update_many(self, query, update):
        matched = 0
        for document in self.documents:
            if not self.matches(document, query):
                continue
            matched += 1
            for key, value in update.get("$addToSet", {}).items():
                values = document.setdefault(key, [])
                if value not in values:
                    values.append(value)
        return SimpleNamespace(matched_count=matched)


def api_request(method, path, *, json=None, headers=None):
    async def send():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.request(method, path, json=json, headers=headers)

    return asyncio.run(send())


def test_register_login_and_me_with_mocked_db(monkeypatch):
    users = MemoryCollection()
    notifications = MemoryCollection()
    monkeypatch.setattr(server, "db", SimpleNamespace(users=users, notifications=notifications))
    server._login_attempts.clear()

    try:
        registered = api_request(
            "POST",
            "/api/auth/register",
            json={"name": "Test Student", "email": "student@example.com", "password": "secret123"},
        )
        assert registered.status_code == 200
        registration = registered.json()
        assert registration["user"]["email"] == "student@example.com"
        assert registration["user"]["role"] == "student"
        assert "password_hash" not in registration["user"]
        assert len(notifications.documents) == 1

        logged_in = api_request(
            "POST",
            "/api/auth/login",
            json={"email": "student@example.com", "password": "secret123"},
        )
        assert logged_in.status_code == 200
        token = logged_in.json()["token"]

        current_user = api_request("GET", "/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert current_user.status_code == 200
        assert current_user.json()["user_id"] == registration["user"]["user_id"]
    finally:
        server._login_attempts.clear()


def test_lesson_list_and_completion_award_points_once(monkeypatch):
    today = datetime.now(timezone.utc)
    user = {
        "user_id": "user_lesson_test",
        "name": "Lesson Student",
        "email": "lesson@example.com",
        "role": "student",
        "language": "en",
        "points": 0,
        "streak_count": 0,
        "completed_lesson_ids": [],
    }
    users = MemoryCollection([user])
    lessons = MemoryCollection(
        [
            {
                "lesson_id": "published_lesson",
                "type": "book",
                "level": "school",
                "subject": "Science",
                "title_en": "Published",
                "published": True,
                "deleted_at": None,
                "created_at": today,
                "book_pages": [],
                "slides": [],
            },
            {
                "lesson_id": "draft_lesson",
                "type": "book",
                "level": "school",
                "subject": "Science",
                "title_en": "Draft",
                "published": False,
                "deleted_at": None,
                "created_at": today,
            },
        ]
    )
    progress = MemoryCollection()
    db = SimpleNamespace(users=users, lessons=lessons, lesson_progress=progress)
    monkeypatch.setattr(server, "db", db)
    server.app.dependency_overrides[server.get_current_user] = lambda: user

    try:
        listed = api_request("GET", "/api/lessons")
        assert listed.status_code == 200
        assert [lesson["lesson_id"] for lesson in listed.json()["lessons"]] == ["published_lesson"]

        first = api_request("POST", "/api/progress/lesson-complete", json={"lesson_id": "published_lesson"})
        second = api_request("POST", "/api/progress/lesson-complete", json={"lesson_id": "published_lesson"})
    finally:
        server.app.dependency_overrides.clear()

    assert first.status_code == 200
    assert first.json()["points_earned"] == 10
    assert second.status_code == 200
    assert second.json()["points_earned"] == 0
    assert user["points"] == 10
    assert len(progress.documents) == 1


def test_quiz_submit_scores_answers_server_side(monkeypatch):
    user = {
        "user_id": "user_quiz_test",
        "name": "Quiz Student",
        "email": "quiz@example.com",
        "role": "student",
        "language": "en",
        "points": 0,
        "streak_count": 0,
    }
    quiz = {
        "quiz_id": "quiz_submit_test",
        "published": True,
        "deleted_at": None,
        "questions": [
            {"question_id": "q1", "correct_index": 1},
            {"question_id": "q2", "correct_index": 0},
        ],
    }
    users = MemoryCollection([user])
    attempts = MemoryCollection()
    monkeypatch.setattr(
        server,
        "db",
        SimpleNamespace(quizzes=MemoryCollection([quiz]), quiz_attempts=attempts, users=users),
    )
    server.app.dependency_overrides[server.get_current_user] = lambda: user

    try:
        response = api_request(
            "POST",
            "/api/quizzes/quiz_submit_test/submit",
            json={
                "answers": [
                    {"question_id": "q1", "answer_index": 1},
                    {"question_id": "q2", "answer_index": 1},
                ]
            },
        )
    finally:
        server.app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {"score": 1, "total": 2, "points_earned": 2}
    assert user["points"] == 2
    assert len(attempts.documents) == 1


def test_notifications_can_be_marked_read_with_mocked_db(monkeypatch):
    user = {"user_id": "user_notification_test", "role": "student"}
    notifications = MemoryCollection(
        [
            {"notif_id": "owned", "user_id": user["user_id"], "read_by": []},
            {"notif_id": "broadcast", "user_id": None, "read_by": []},
            {"notif_id": "other", "user_id": "another_user", "read_by": []},
        ]
    )
    monkeypatch.setattr(server, "db", SimpleNamespace(notifications=notifications))
    server.app.dependency_overrides[server.get_current_user] = lambda: user

    try:
        response = api_request(
            "POST",
            "/api/notifications/read",
            json={"notif_ids": ["owned", "broadcast", "other"]},
        )
    finally:
        server.app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json() == {"ok": True}
    assert notifications.documents[0]["read_by"] == [user["user_id"]]
    assert notifications.documents[1]["read_by"] == [user["user_id"]]
    assert notifications.documents[2]["read_by"] == []


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/admin/stats"),
        ("GET", "/api/admin/users"),
        ("GET", "/api/admin/lessons"),
    ],
)
def test_admin_routes_reject_students(method, path):
    server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "student", "role": "student"}

    try:
        response = api_request(method, path)
    finally:
        server.app.dependency_overrides.clear()

    assert response.status_code == 403
