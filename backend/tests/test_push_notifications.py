"""Push notifications and daily reminders — real HTTP tests, no Expo account.

The API must point at this fake Expo server. Start the API like this:

    CRON_SECRET=test-cron-secret \
    EXPO_PUSH_URL=http://127.0.0.1:8091/push \
    PYTHONPATH=/tmp/stub /tmp/venv/bin/python -m uvicorn server:app --port 8001

Then run from the backend folder:

    /tmp/venv/bin/python -m pytest tests/test_push_notifications.py -o addopts=""
"""
import logging
import os
import threading
import uuid

import httpx
import pytest
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from pymongo import MongoClient

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(ROOT, ".env"))

BASE = os.environ.get("SH_API_BASE", "http://127.0.0.1:8001")
FAKE_PORT = 8091
FAKE_URL = f"http://127.0.0.1:{FAKE_PORT}/push"
CRON_SECRET = os.environ.get("SH_CRON_SECRET", "test-cron-secret")
TIMEOUT = 30


def db():
    client = MongoClient(os.environ["MONGO_URL"])
    return client[os.environ["DB_NAME"]]


# ---------------------------------------------------------------- fake Expo


class FakeExpo:
    """Records every push request. A token with "invalid" is a dead device."""

    def __init__(self) -> None:
        self.requests = []

    def reset(self) -> None:
        self.requests = []

    def messages(self):
        return [message for batch in self.requests for message in batch]

    def tokens(self):
        return [message.get("to") for message in self.messages()]


fake = FakeExpo()
fake_app = FastAPI()


@fake_app.post("/push")
async def fake_push(request: Request):
    batch = await request.json()
    fake.requests.append(batch)
    tickets = []
    for message in batch:
        token = message.get("to", "")
        if "invalid" in token:
            tickets.append(
                {"status": "error", "message": "not registered", "details": {"error": "DeviceNotRegistered"}}
            )
        else:
            tickets.append({"status": "ok", "id": f"ticket_{uuid.uuid4().hex[:8]}"})
    return {"data": tickets}


@pytest.fixture(scope="session", autouse=True)
def fake_expo_server():
    server = uvicorn.Server(
        uvicorn.Config(fake_app, host="127.0.0.1", port=FAKE_PORT, log_level="warning")
    )
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(100):
        if server.started:
            break
        threading.Event().wait(0.05)
    if not server.started:
        pytest.fail(f"The fake Expo server did not start on port {FAKE_PORT}")
    yield
    server.should_exit = True
    thread.join(timeout=5)


@pytest.fixture(autouse=True)
def clean_pushes():
    fake.reset()
    yield


# ------------------------------------------------------------------ helpers


def new_student(language: str = "en") -> dict:
    """A fresh account, so tests never touch a real student's data."""
    email = f"tmp_{uuid.uuid4().hex[:10]}@example.com"
    res = httpx.post(
        f"{BASE}/api/auth/register",
        json={"name": "Temp Student", "email": email, "password": "secret123", "language": language},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    return {
        "headers": {"Authorization": f"Bearer {body['token']}"},
        "user_id": body["user"]["user_id"],
        "email": email,
    }


def token_for(name: str) -> str:
    return f"ExponentPushToken[{name}_{uuid.uuid4().hex[:8]}]"


def register_token(student: dict, token: str, platform: str = "android", timezone: str = "Asia/Amman"):
    return httpx.post(
        f"{BASE}/api/users/me/push-token",
        headers=student["headers"],
        json={"token": token, "platform": platform, "timezone": timezone},
        timeout=TIMEOUT,
    )


def remove_token(student: dict, token: str):
    return httpx.request(
        "DELETE",
        f"{BASE}/api/users/me/push-token",
        headers=student["headers"],
        json={"token": token},
        timeout=TIMEOUT,
    )


def set_preferences(student: dict, **prefs) -> None:
    res = httpx.patch(
        f"{BASE}/api/users/me", headers=student["headers"], json=prefs, timeout=TIMEOUT
    )
    assert res.status_code == 200, res.text


def run_reminders(secret: str = CRON_SECRET):
    return httpx.post(
        f"{BASE}/api/admin/notifications/run-reminders",
        headers={"X-Cron-Secret": secret},
        timeout=TIMEOUT,
    )


def stored_tokens(user_id: str):
    return [doc["token"] for doc in db().push_tokens.find({"user_id": user_id}, {"_id": 0})]


def study_now(student: dict) -> None:
    """A real quiz attempt today, so the reminder must stay quiet."""
    res = httpx.post(
        f"{BASE}/api/quizzes/quiz_algebra/submit",
        headers=student["headers"],
        json={"answers": []},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text


# ------------------------------------------------------- device registration


def test_a_student_can_have_many_devices_and_sign_out_removes_one():
    student = new_student()
    phone = token_for("phone")
    tablet = token_for("tablet")

    assert register_token(student, phone, "android").status_code == 200
    body = register_token(student, tablet, "ios", timezone="Europe/London").json()
    assert body["timezone"] == "Europe/London"
    assert sorted(stored_tokens(student["user_id"])) == sorted([phone, tablet])

    # The student's clock is saved, so the daily reminder uses the right day.
    me = httpx.get(f"{BASE}/api/auth/me", headers=student["headers"], timeout=TIMEOUT).json()
    assert me["timezone"] == "Europe/London"

    # Sign-out on the phone must not remove the tablet.
    removed = remove_token(student, phone)
    assert removed.status_code == 200, removed.text
    assert removed.json()["removed"] == 1
    assert stored_tokens(student["user_id"]) == [tablet]


def test_a_second_student_cannot_take_or_remove_another_students_device():
    owner = new_student()
    token = token_for("shared")
    assert register_token(owner, token).status_code == 200

    stranger = new_student()
    # The same phone now signs in as another student. The device changes owner.
    assert register_token(stranger, token).status_code == 200
    assert stored_tokens(owner["user_id"]) == []
    assert stored_tokens(stranger["user_id"]) == [token]

    # A stranger cannot remove a device that is not theirs.
    res = remove_token(owner, token)
    assert res.status_code == 200
    assert res.json()["removed"] == 0
    assert stored_tokens(stranger["user_id"]) == [token]


def test_a_bad_token_is_refused():
    student = new_student()
    # Sign-in is needed: the user id always comes from the token.
    anonymous = httpx.post(
        f"{BASE}/api/users/me/push-token",
        json={"token": "ExponentPushToken[anonymous_1]"},
        timeout=TIMEOUT,
    )
    assert anonymous.status_code == 401
    assert register_token(student, "not-a-token-123").status_code == 400
    assert register_token(student, "ExponentPushToken[valid_token_1]").status_code == 200
    assert stored_tokens(student["user_id"])


def test_the_cron_endpoint_needs_the_secret():
    assert run_reminders(secret="wrong-secret").status_code == 401
    no_header = httpx.post(f"{BASE}/api/admin/notifications/run-reminders", timeout=TIMEOUT)
    assert no_header.status_code == 401


# ------------------------------------------------------------ preference filter


def test_reminder_follows_the_streak_switch_and_ignores_the_email_switch():
    quiet = new_student()
    quiet_token = token_for("quiet")
    register_token(quiet, quiet_token)
    set_preferences(quiet, notif_streak=False, notif_email=True)

    loud = new_student()
    loud_token = token_for("loud")
    register_token(loud, loud_token)
    # Email off must not turn push off.
    set_preferences(loud, notif_streak=True, notif_email=False)

    res = run_reminders()
    assert res.status_code == 200, res.text
    assert loud_token in fake.tokens()
    assert quiet_token not in fake.tokens()


def test_one_students_reminder_never_reaches_another_phone():
    busy = new_student()
    busy_token = token_for("busy")
    register_token(busy, busy_token)
    study_now(busy)

    idle = new_student()
    idle_token = token_for("idle")
    register_token(idle, idle_token)

    assert run_reminders().status_code == 200
    assert idle_token in fake.tokens()
    assert busy_token not in fake.tokens()


def test_announcement_broadcast_uses_the_announcement_switch():
    off = new_student()
    off_token = token_for("announcements_off")
    register_token(off, off_token)

    on = new_student()
    on_token = token_for("announcements_on")
    register_token(on, on_token)
    set_preferences(on, notif_announcements=True)

    admin = admin_headers()
    res = httpx.post(
        f"{BASE}/api/admin/notifications",
        headers=admin,
        json={
            "title_en": "New week",
            "title_ar": "أسبوع جديد",
            "body_en": "Fresh lessons are ready.",
            "body_ar": "دروس جديدة جاهزة.",
        },
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    assert on_token in fake.tokens()
    assert off_token not in fake.tokens()
    # Leave no test broadcast in the shared database.
    db().notifications.delete_many({"title_en": "New week"})


# ------------------------------------------------------------ reminder once a day


def test_a_second_cron_run_on_the_same_day_sends_nothing():
    student = new_student()
    token = token_for("daily")
    register_token(student, token)

    first = run_reminders()
    assert first.status_code == 200, first.text
    assert first.json()["skipped_duplicate"] >= 1
    assert fake.tokens().count(token) == 1

    before = len(fake.messages())
    second = run_reminders()
    assert second.status_code == 200, second.text
    assert len(fake.messages()) == before
    assert fake.tokens().count(token) == 1

    # The student also sees the reminder in the in-app center.
    listed = httpx.get(f"{BASE}/api/notifications", headers=student["headers"], timeout=TIMEOUT).json()
    assert any(n["type"] == "streak" for n in listed["notifications"])


def test_studying_today_keeps_the_reminder_quiet():
    student = new_student()
    token = token_for("studied")
    register_token(student, token)
    study_now(student)

    assert run_reminders().status_code == 200
    assert token not in fake.tokens()


# ----------------------------------------------------------------- failed delivery


def test_a_dead_device_is_removed_and_a_live_one_kept():
    student = new_student()
    live = token_for("live")
    dead = token_for("invalid_device")
    register_token(student, live)
    register_token(student, dead)

    res = run_reminders()
    assert res.status_code == 200, res.text
    assert res.json()["failed"] >= 1
    assert stored_tokens(student["user_id"]) == [live]


def test_failure_log_hides_the_push_token(caplog):
    import asyncio

    from push import send_push

    token = "ExponentPushToken[invalid_secret_value_123]"
    messages = [
        {"token_id": "pt_secret", "user_id": "user_secret", "payload": {"to": token, "title": "t", "body": "b"}}
    ]
    with caplog.at_level(logging.INFO):
        result = asyncio.run(send_push(messages, url=FAKE_URL))

    assert result["removed_token_ids"] == ["pt_secret"]
    assert token not in caplog.text
    assert "pt_secret" in caplog.text


# ------------------------------------------------------------------- batching


def test_messages_go_out_in_batches_of_at_most_one_hundred():
    db().push_tokens.delete_many({})  # only this test creates devices
    student = new_student()
    docs = [
        {
            "token_id": f"pt_batch_{i}",
            "user_id": student["user_id"],
            "token": f"ExponentPushToken[batch_{i}]",
            "platform": "android",
        }
        for i in range(101)
    ]
    db().push_tokens.insert_many(docs)

    res = run_reminders()
    assert res.status_code == 200, res.text
    assert res.json()["sent"] == 101
    assert len(fake.requests) == 2
    assert all(len(batch) <= 100 for batch in fake.requests)


# ------------------------------------------------------- cleanup and payload


def test_deleting_the_account_removes_its_devices_and_reminder_log():
    student = new_student()
    token = token_for("goodbye")
    assert register_token(student, token).status_code == 200
    assert run_reminders().status_code == 200
    assert db().reminder_log.count_documents({"user_id": student["user_id"]}) == 1

    res = httpx.request(
        "DELETE",
        f"{BASE}/api/users/me",
        headers=student["headers"],
        json={"password": "secret123"},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    assert stored_tokens(student["user_id"]) == []
    assert db().reminder_log.count_documents({"user_id": student["user_id"]}) == 0


def test_the_push_carries_its_screen_and_channel():
    student = new_student()
    token = token_for("payload")
    register_token(student, token)
    set_preferences(student, notif_announcements=True)

    res = httpx.post(
        f"{BASE}/api/admin/notifications",
        headers=admin_headers(),
        json={
            "title_en": "Payload check",
            "title_ar": "فحص الحمولة",
            "body_en": "Open the notice list.",
            "body_ar": "افتح قائمة التنبيهات.",
        },
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    mine = [message for message in fake.messages() if message.get("to") == token]
    assert len(mine) == 1, mine
    payload = mine[0]
    assert payload["data"]["route"] == "/notifications"
    assert payload["data"]["type"] == "announcement"
    assert payload["data"]["notif_id"]
    assert payload["channelId"] == "default"
    assert payload["title"] == "Payload check"
    # Leave no test broadcast in the shared database.
    db().notifications.delete_many({"notif_id": payload["data"]["notif_id"]})


def test_the_reminder_day_follows_each_students_clock():
    # UTC+14 and UTC-11 are never on the same calendar day.
    east = new_student()
    register_token(east, token_for("east"), timezone="Pacific/Kiritimati")
    west = new_student()
    register_token(west, token_for("west"), timezone="Pacific/Midway")

    assert run_reminders().status_code == 200
    days = {}
    for student in (east, west):
        row = db().reminder_log.find_one({"user_id": student["user_id"]}, {"_id": 0, "day": 1})
        assert row, "every student with a device gets one reminder row"
        days[student["user_id"]] = row["day"]
    assert days[east["user_id"]] != days[west["user_id"]]


# --------------------------------------------------------------------- helpers


def admin_headers() -> dict:
    """The seeded admin account."""
    res = httpx.post(
        f"{BASE}/api/auth/login",
        json={"email": "admin@studenthub.app", "password": "Admin@12345"},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}
