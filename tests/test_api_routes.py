"""Route integration tests backed by in-memory collection fakes, not live MongoDB."""

import asyncio
import hashlib
from datetime import datetime, timedelta, timezone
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
    def __init__(self, documents=None, indexes=None):
        self.documents = list(documents or [])
        self.indexes = set(indexes or [])

    @classmethod
    def matches(cls, document, query):
        for key, expected in query.items():
            if key == "$or":
                if not any(cls.matches(document, option) for option in expected):
                    return False
            elif isinstance(expected, dict) and "$exists" in expected:
                if (key in document) != expected["$exists"]:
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

    async def delete_one(self, query):
        for index, document in enumerate(self.documents):
            if self.matches(document, query):
                self.documents.pop(index)
                return SimpleNamespace(deleted_count=1)
        return SimpleNamespace(deleted_count=0)

    async def delete_many(self, query):
        remaining = [document for document in self.documents if not self.matches(document, query)]
        deleted = len(self.documents) - len(remaining)
        self.documents = remaining
        return SimpleNamespace(deleted_count=deleted)

    async def index_information(self):
        return {name: {} for name in self.indexes}

    async def drop_index(self, name):
        self.indexes.remove(name)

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


class MemoryDatabase(SimpleNamespace):
    async def list_collection_names(self, filter=None):
        names = list(vars(self))
        requested_name = (filter or {}).get("name")
        return [name for name in names if requested_name is None or name == requested_name]


def api_request(method, path, *, json=None, headers=None):
    async def send():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.request(method, path, json=json, headers=headers)

    return asyncio.run(send())


def test_register_login_and_me_with_mocked_db(monkeypatch):
    users = MemoryCollection()
    notifications = MemoryCollection()
    sessions = MemoryCollection()
    monkeypatch.setattr(
        server,
        "db",
        SimpleNamespace(users=users, notifications=notifications, user_sessions=sessions),
    )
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
        registration_token = registration["token"]
        registration_hash = hashlib.sha256(registration_token.encode("utf-8")).hexdigest()
        assert any(session.get("token_hash") == registration_hash for session in sessions.documents)
        assert all("session_token" not in session for session in sessions.documents)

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

        logged_out = api_request(
            "POST",
            "/api/auth/logout",
            headers={"Authorization": f"Bearer {token}"},
        )
        revoked = api_request("GET", "/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        still_valid = api_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {registration_token}"},
        )
        assert logged_out.status_code == 200
        assert revoked.status_code == 401
        assert still_valid.status_code == 200

        registration_session = next(
            session for session in sessions.documents if session.get("token_hash") == registration_hash
        )
        registration_session["expires_at"] = datetime.now(timezone.utc) - timedelta(seconds=1)
        expired = api_request(
            "GET",
            "/api/auth/me",
            headers={"Authorization": f"Bearer {registration_token}"},
        )
        assert expired.status_code == 401
    finally:
        server._login_attempts.clear()


def test_migrate_legacy_sessions_discards_plaintext_tokens(monkeypatch):
    sessions = MemoryCollection(
        [
            {"session_token": "legacy-cleartext", "user_id": "old-user"},
            {"token_hash": "existing-hash", "user_id": "new-user"},
        ],
        indexes={"session_token"},
    )
    monkeypatch.setattr(server, "db", MemoryDatabase(user_sessions=sessions))

    asyncio.run(server.migrate_legacy_sessions())

    assert sessions.documents == [{"token_hash": "existing-hash", "user_id": "new-user"}]
    assert "session_token" not in sessions.indexes


def test_migrate_legacy_sessions_handles_fresh_database(monkeypatch):
    monkeypatch.setattr(server, "db", MemoryDatabase())

    asyncio.run(server.migrate_legacy_sessions())


def test_google_session_issues_and_stores_only_local_token_hash(monkeypatch):
    class OAuthResponse:
        status_code = 200

        @staticmethod
        def json():
            return {
                "email": "google-user@example.com",
                "name": "Google User",
                "session_token": "provider-issued-token",
            }

    class OAuthClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, traceback):
            return None

        async def get(self, url, headers):
            return OAuthResponse()

    users = MemoryCollection()
    sessions = MemoryCollection()
    monkeypatch.setattr(
        server,
        "db",
        SimpleNamespace(users=users, user_sessions=sessions),
    )
    monkeypatch.setattr(server.httpx, "AsyncClient", lambda timeout: OAuthClient())

    result = asyncio.run(server.google_session(server.SessionIdInput(session_id="one-time-id")))
    token = result["token"]
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()

    assert token == result["session_token"]
    assert token != "provider-issued-token"
    assert any(session.get("token_hash") == token_hash for session in sessions.documents)
    assert all("provider-issued-token" not in str(session) for session in sessions.documents)


def test_registration_allows_teacher_but_never_admin(monkeypatch):
    users = MemoryCollection()
    monkeypatch.setattr(
        server,
        "db",
        SimpleNamespace(
            users=users,
            notifications=MemoryCollection(),
            user_sessions=MemoryCollection(),
        ),
    )

    teacher = api_request(
        "POST",
        "/api/auth/register",
        json={"name": "Teacher", "email": "teacher-role@example.com", "password": "secret123", "role": "teacher"},
    )
    forged_admin = api_request(
        "POST",
        "/api/auth/register",
        json={"name": "Student", "email": "admin-role@example.com", "password": "secret123", "role": "admin"},
    )

    assert teacher.status_code == 200
    assert teacher.json()["user"]["role"] == "teacher"
    assert forged_admin.status_code == 200
    assert forged_admin.json()["user"]["role"] == "student"


def test_admin_can_promote_and_demote_teacher(monkeypatch):
    teacher = {
        "user_id": "role_target",
        "name": "Role Target",
        "email": "role-target@example.com",
        "role": "student",
        "level": "school",
        "points": 0,
    }
    users = MemoryCollection([teacher])
    monkeypatch.setattr(server, "db", SimpleNamespace(users=users))
    server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "admin", "role": "admin"}

    try:
        promoted = api_request("PATCH", "/api/admin/users/role_target", json={"role": "teacher"})
        demoted = api_request("PATCH", "/api/admin/users/role_target", json={"role": "student"})
    finally:
        server.app.dependency_overrides.clear()

    assert promoted.status_code == 200
    assert promoted.json()["role"] == "teacher"
    assert demoted.status_code == 200
    assert demoted.json()["role"] == "student"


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
    ("method", "path", "body"),
    [
        ("GET", "/api/teacher/lessons", None),
        ("GET", "/api/teacher/lessons/lesson_other", None),
        (
            "POST",
            "/api/teacher/lessons",
            {"type": "book", "level": "school", "subject": "Science", "title_en": "Lesson"},
        ),
        ("PATCH", "/api/teacher/lessons/lesson_other", {"title_en": "Changed"}),
        ("DELETE", "/api/teacher/lessons/lesson_other", None),
    ],
)
def test_students_get_403_on_teacher_routes(method, path, body):
    server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "student", "role": "student"}

    try:
        response = api_request(method, path, json=body)
    finally:
        server.app.dependency_overrides.clear()

    assert response.status_code == 403


def test_teacher_only_reads_and_edits_owned_lessons(monkeypatch):
    teacher = {"user_id": "teacher_one", "role": "teacher"}
    lessons = MemoryCollection(
        [
            {"lesson_id": "seeded", "deleted_at": None, "published": True},
            {"lesson_id": "another_teacher", "owner_id": "teacher_two", "deleted_at": None, "published": True},
            {"lesson_id": "owned", "owner_id": teacher["user_id"], "deleted_at": None, "published": False},
        ]
    )
    monkeypatch.setattr(server, "db", SimpleNamespace(lessons=lessons))
    server.app.dependency_overrides[server.get_current_user] = lambda: teacher

    try:
        listed = api_request("GET", "/api/teacher/lessons")
        seeded = api_request("GET", "/api/teacher/lessons/seeded")
        edit_seeded = api_request("PATCH", "/api/teacher/lessons/seeded", json={"title_en": "Changed"})
        other = api_request("GET", "/api/teacher/lessons/another_teacher")
        edit_other = api_request("PATCH", "/api/teacher/lessons/another_teacher", json={"title_en": "Changed"})
        delete_other = api_request("DELETE", "/api/teacher/lessons/another_teacher")
    finally:
        server.app.dependency_overrides.clear()

    assert [lesson["lesson_id"] for lesson in listed.json()["lessons"]] == ["owned"]
    assert seeded.status_code == 404
    assert edit_seeded.status_code == 404
    assert other.status_code == 404
    assert edit_other.status_code == 404
    assert delete_other.status_code == 404
    assert lessons.documents[1]["published"] is True


def test_teacher_lessons_require_admin_approval_and_teacher_cannot_publish(monkeypatch):
    teacher = {"user_id": "teacher_approval", "role": "teacher"}
    lessons = MemoryCollection()
    db = SimpleNamespace(lessons=lessons)
    monkeypatch.setattr(server, "db", db)
    server.app.dependency_overrides[server.get_current_user] = lambda: teacher

    payload = {
        "type": "book",
        "level": "school",
        "subject": "Science",
        "title_en": "Pending lesson",
        "body_en": "First page\nDetails",
    }
    try:
        created = api_request("POST", "/api/teacher/lessons", json=payload)
        lesson_id = created.json()["lesson_id"]
        attempted_publish = api_request(
            "PATCH",
            f"/api/teacher/lessons/{lesson_id}",
            json={"published": True},
        )
        public_before_approval = api_request("GET", "/api/lessons")
    finally:
        server.app.dependency_overrides.clear()

    assert created.status_code == 200
    assert created.json()["owner_id"] == teacher["user_id"]
    assert created.json()["published"] is False
    assert attempted_publish.status_code == 403
    assert public_before_approval.json()["lessons"] == []

    server.app.dependency_overrides[server.get_current_user] = lambda: {"user_id": "admin", "role": "admin"}
    try:
        admin_lessons = api_request("GET", "/api/admin/lessons")
        approved = api_request("PATCH", f"/api/admin/lessons/{lesson_id}", json={"published": True})
    finally:
        server.app.dependency_overrides.clear()
    listed_for_approval = next(
        lesson for lesson in admin_lessons.json()["lessons"] if lesson["lesson_id"] == lesson_id
    )
    assert listed_for_approval["published"] is False
    assert approved.status_code == 200
    assert approved.json()["published"] is True

    server.app.dependency_overrides[server.get_current_user] = lambda: teacher
    try:
        public_after_approval = api_request("GET", "/api/lessons")
        edited = api_request(
            "PATCH",
            f"/api/teacher/lessons/{lesson_id}",
            json={"title_en": "Revised lesson"},
        )
        public_after_teacher_edit = api_request("GET", "/api/lessons")
    finally:
        server.app.dependency_overrides.clear()

    assert [lesson["lesson_id"] for lesson in public_after_approval.json()["lessons"]] == [lesson_id]
    assert edited.status_code == 200
    assert edited.json()["published"] is False
    assert public_after_teacher_edit.json()["lessons"] == []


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
