"""Student data, spaced flashcards and support — real HTTP tests.

Run from the backend folder with the API on port 8001:
    /tmp/venv/bin/python -m pytest tests/test_student_data_and_support.py -o addopts=""
"""
import os
import uuid

import httpx
from dotenv import load_dotenv
from pymongo import MongoClient

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(ROOT, ".env"))

BASE = os.environ.get("SH_API_BASE", "http://127.0.0.1:8001")
TIMEOUT = 30


def new_student() -> dict:
    email = f"tmp_{uuid.uuid4().hex[:10]}@example.com"
    res = httpx.post(
        f"{BASE}/api/auth/register",
        json={"name": "Data Student", "email": email, "password": "secret123"},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    return {
        "headers": {"Authorization": f"Bearer {body['token']}"},
        "user_id": body["user"]["user_id"],
        "email": email,
    }


def db():
    client = MongoClient(os.environ["MONGO_URL"])
    return client[os.environ["DB_NAME"]]


def first_lesson_id() -> str:
    res = httpx.get(
        f"{BASE}/api/lessons?q=&level=&type=&subject=",
        headers=new_student()["headers"],
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    lessons = res.json()["lessons"]
    assert lessons, "the seed must provide at least one lesson"
    return lessons[0]["lesson_id"]


# ------------------------------------------------------------------ saved lessons


def test_saved_lessons_survive_and_are_private():
    student = new_student()
    lesson_id = first_lesson_id()

    empty = httpx.get(f"{BASE}/api/me/saved-lessons", headers=student["headers"], timeout=TIMEOUT)
    assert empty.status_code == 200
    assert empty.json() == {"lesson_ids": [], "count": 0}

    saved = httpx.put(
        f"{BASE}/api/me/saved-lessons/{lesson_id}", headers=student["headers"], timeout=TIMEOUT
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["saved"] is True

    # Saving the same lesson twice keeps one row, not two.
    again = httpx.put(
        f"{BASE}/api/me/saved-lessons/{lesson_id}", headers=student["headers"], timeout=TIMEOUT
    )
    assert again.status_code == 200
    listed = httpx.get(f"{BASE}/api/me/saved-lessons", headers=student["headers"], timeout=TIMEOUT)
    assert listed.json()["lesson_ids"] == [lesson_id]
    assert listed.json()["count"] == 1

    # A second sign-in for the same account sees the same list.
    fresh = new_student()
    other = httpx.get(f"{BASE}/api/me/saved-lessons", headers=fresh["headers"], timeout=TIMEOUT)
    assert other.json()["lesson_ids"] == [], "another student must not see this list"

    removed = httpx.delete(
        f"{BASE}/api/me/saved-lessons/{lesson_id}", headers=student["headers"], timeout=TIMEOUT
    )
    assert removed.status_code == 200
    assert removed.json()["saved"] is False

    missing = httpx.put(
        f"{BASE}/api/me/saved-lessons/les_doesnotexist",
        headers=student["headers"],
        timeout=TIMEOUT,
    )
    assert missing.status_code == 404


# ----------------------------------------------------------------- glossary terms


def test_glossary_terms_are_stored_and_owned():
    student = new_student()
    body = {
        "en": "Indemnity",
        "ar": "تعويض",
        "definition_en": "A promise to cover a loss.",
        "category": "Law",
        "learned": False,
    }
    created = httpx.post(
        f"{BASE}/api/glossary/terms", headers=student["headers"], json=body, timeout=TIMEOUT
    )
    assert created.status_code == 200, created.text
    term = created.json()
    assert term["term_id"].startswith("trm_")
    assert term["en"] == "Indemnity"
    assert term["learned"] is False

    # Reopen the app: the term is still on the server.
    listed = httpx.get(f"{BASE}/api/glossary/terms", headers=student["headers"], timeout=TIMEOUT)
    assert listed.status_code == 200
    assert [t["term_id"] for t in listed.json()["terms"]] == [term["term_id"]]

    marked = httpx.patch(
        f"{BASE}/api/glossary/terms/{term['term_id']}",
        headers=student["headers"],
        json={"learned": True},
        timeout=TIMEOUT,
    )
    assert marked.status_code == 200, marked.text
    assert marked.json()["learned"] is True

    # Another student cannot read, change or delete it.
    other = new_student()
    other_list = httpx.get(f"{BASE}/api/glossary/terms", headers=other["headers"], timeout=TIMEOUT)
    assert other_list.json()["terms"] == []
    blocked = httpx.patch(
        f"{BASE}/api/glossary/terms/{term['term_id']}",
        headers=other["headers"],
        json={"learned": False},
        timeout=TIMEOUT,
    )
    assert blocked.status_code == 404
    blocked_delete = httpx.delete(
        f"{BASE}/api/glossary/terms/{term['term_id']}", headers=other["headers"], timeout=TIMEOUT
    )
    assert blocked_delete.status_code == 404

    deleted = httpx.delete(
        f"{BASE}/api/glossary/terms/{term['term_id']}", headers=student["headers"], timeout=TIMEOUT
    )
    assert deleted.status_code == 200
    after = httpx.get(f"{BASE}/api/glossary/terms", headers=student["headers"], timeout=TIMEOUT)
    assert after.json()["count"] == 0


def test_glossary_term_needs_both_languages():
    student = new_student()
    res = httpx.post(
        f"{BASE}/api/glossary/terms",
        headers=student["headers"],
        json={"en": "Word", "ar": ""},
        timeout=TIMEOUT,
    )
    assert res.status_code == 422


# -------------------------------------------------------------------- flashcards


def test_flashcard_ratings_are_saved_and_scheduled():
    student = new_student()
    card_id = f"lesson_{first_lesson_id()}"

    empty = httpx.get(f"{BASE}/api/flashcards/progress", headers=student["headers"], timeout=TIMEOUT)
    assert empty.status_code == 200
    assert empty.json()["count"] == 0

    good = httpx.post(
        f"{BASE}/api/flashcards/review",
        headers=student["headers"],
        json={"card_id": card_id, "rating": "good"},
        timeout=TIMEOUT,
    )
    assert good.status_code == 200, good.text
    state = good.json()
    assert state["reps"] == 1
    assert state["interval_days"] == 1.0
    assert state["next_review_at"]
    assert state["due"] is False, "a Good card comes back tomorrow, not now"

    easy = httpx.post(
        f"{BASE}/api/flashcards/review",
        headers=student["headers"],
        json={"card_id": card_id, "rating": "easy"},
        timeout=TIMEOUT,
    )
    assert easy.status_code == 200, easy.text
    assert easy.json()["interval_days"] > 1.0
    assert easy.json()["review_count"] == 2

    again = httpx.post(
        f"{BASE}/api/flashcards/review",
        headers=student["headers"],
        json={"card_id": card_id, "rating": "again"},
        timeout=TIMEOUT,
    )
    assert again.status_code == 200
    assert again.json()["lapses"] == 1
    assert again.json()["reps"] == 0

    # The state survives the screen and is private to the student.
    progress = httpx.get(
        f"{BASE}/api/flashcards/progress", headers=student["headers"], timeout=TIMEOUT
    )
    assert progress.json()["count"] == 1
    assert progress.json()["cards"][0]["card_id"] == card_id
    assert progress.json()["cards"][0]["review_count"] == 3

    other = new_student()
    other_progress = httpx.get(
        f"{BASE}/api/flashcards/progress", headers=other["headers"], timeout=TIMEOUT
    )
    assert other_progress.json()["count"] == 0

    bad = httpx.post(
        f"{BASE}/api/flashcards/review",
        headers=student["headers"],
        json={"card_id": card_id, "rating": "perfect"},
        timeout=TIMEOUT,
    )
    assert bad.status_code == 400
    unknown = httpx.post(
        f"{BASE}/api/flashcards/review",
        headers=student["headers"],
        json={"card_id": "lesson_les_doesnotexist", "rating": "good"},
        timeout=TIMEOUT,
    )
    assert unknown.status_code == 404


# ----------------------------------------------------------------------- support


def test_support_request_is_saved_and_private():
    student = new_student()
    short = httpx.post(
        f"{BASE}/api/support/requests",
        headers=student["headers"],
        json={"category": "account", "message": "help"},
        timeout=TIMEOUT,
    )
    assert short.status_code == 422

    made = httpx.post(
        f"{BASE}/api/support/requests",
        headers=student["headers"],
        json={"category": "account", "message": "I cannot sign in on my new phone."},
        timeout=TIMEOUT,
    )
    assert made.status_code == 200, made.text
    request = made.json()
    assert request["request_id"].startswith("sup_")
    assert request["status"] == "open"

    listed = httpx.get(
        f"{BASE}/api/support/requests", headers=student["headers"], timeout=TIMEOUT
    )
    assert listed.status_code == 200
    assert [r["request_id"] for r in listed.json()["requests"]] == [request["request_id"]]

    other = new_student()
    other_list = httpx.get(f"{BASE}/api/support/requests", headers=other["headers"], timeout=TIMEOUT)
    assert other_list.json()["requests"] == []

    # Only an admin reads the whole queue.
    forbidden = httpx.get(f"{BASE}/api/admin/support/requests", headers=student["headers"], timeout=TIMEOUT)
    assert forbidden.status_code == 403

    bad_category = httpx.post(
        f"{BASE}/api/support/requests",
        headers=student["headers"],
        json={"category": "sales", "message": "A message that is long enough."},
        timeout=TIMEOUT,
    )
    assert bad_category.status_code == 400

    unauth = httpx.post(
        f"{BASE}/api/support/requests",
        json={"category": "general", "message": "A message that is long enough."},
        timeout=TIMEOUT,
    )
    assert unauth.status_code == 401


# ------------------------------------------------------------ google accounts


def test_google_account_can_delete_without_a_password():
    student = new_student()
    db().users.update_one(
        {"user_id": student["user_id"]}, {"$set": {"provider": "google", "password_hash": None}}
    )

    # A Google account has no password to type, so the token alone is enough.
    wrong = httpx.request(
        "DELETE",
        f"{BASE}/api/users/me",
        headers=student["headers"],
        json={"password": "not-the-password"},
        timeout=TIMEOUT,
    )
    assert wrong.status_code == 200, wrong.text
    me = httpx.get(f"{BASE}/api/auth/me", headers=student["headers"], timeout=TIMEOUT)
    assert me.status_code == 401, "the deleted account must not work any more"


def test_password_account_still_needs_the_password_to_delete():
    student = new_student()
    res = httpx.request(
        "DELETE",
        f"{BASE}/api/users/me",
        headers=student["headers"],
        json={"password": "wrong-password"},
        timeout=TIMEOUT,
    )
    assert res.status_code == 401
    me = httpx.get(f"{BASE}/api/auth/me", headers=student["headers"], timeout=TIMEOUT)
    assert me.status_code == 200
