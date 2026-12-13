"""Safety checks for timed quizzes: ownership, races and clock recovery.

Run from the backend folder with the API on port 8001:
    /tmp/venv/bin/python -m pytest tests/test_quiz_races_and_recovery.py -o addopts=""
"""
import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import httpx
from dotenv import load_dotenv
from pymongo import MongoClient

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(ROOT, ".env"))

BASE = os.environ.get("SH_API_BASE", "http://127.0.0.1:8001")
QUIZ_ID = "quiz_algebra"
TIMEOUT = 30


def new_student() -> dict:
    email = f"tmp_{uuid.uuid4().hex[:10]}@example.com"
    res = httpx.post(
        f"{BASE}/api/auth/register",
        json={"name": "Temp Student", "email": email, "password": "secret123"},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    return {"Authorization": f"Bearer {body['token']}", "user_id": body["user"]["user_id"]}


def db():
    client = MongoClient(os.environ["MONGO_URL"])
    return client[os.environ["DB_NAME"]]


def start(headers: dict) -> dict:
    res = httpx.post(f"{BASE}/api/quizzes/{QUIZ_ID}/start", headers=headers, timeout=TIMEOUT)
    assert res.status_code == 200, res.text
    return res.json()


def submit(headers: dict, answers: list, session_id: str) -> httpx.Response:
    return httpx.post(
        f"{BASE}/api/quizzes/{QUIZ_ID}/submit",
        headers=headers,
        json={"answers": answers, "session_id": session_id},
        timeout=TIMEOUT,
    )


def correct_index(headers: dict, question_id: str) -> int:
    res = httpx.post(
        f"{BASE}/api/quizzes/{QUIZ_ID}/check",
        headers=headers,
        json={"question_id": question_id, "answer_index": 0},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    return res.json()["correct_index"]


def test_student_cannot_submit_another_students_session():
    owner = new_student()
    session = start(owner)

    stranger = new_student()
    res = submit(stranger, [{"question_id": "q1", "answer_index": 0}], session["session_id"])
    assert res.status_code == 404

    # The owner's run is still open and usable.
    mine = submit(owner, [], session["session_id"])
    assert mine.status_code == 200, mine.text


def test_two_fast_submits_create_one_attempt_and_one_mistake():
    headers = new_student()
    quiz = httpx.get(f"{BASE}/api/quizzes/{QUIZ_ID}", headers=headers, timeout=TIMEOUT).json()
    question = quiz["questions"][0]
    good = correct_index(headers, question["question_id"])
    bad = (good + 1) % len(question["options_en"])
    session = start(headers)

    answers = [{"question_id": question["question_id"], "answer_index": bad}]
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(
            pool.map(lambda _: submit(headers, answers, session["session_id"]), range(4))
        )
    codes = sorted(r.status_code for r in responses)
    assert codes == [200, 409, 409, 409], codes

    stored = db()
    attempts = stored.quiz_attempts.count_documents({"session_id": session["session_id"]})
    assert attempts == 1
    mistakes = stored.mistakes.count_documents(
        {"user_id": headers["user_id"], "quiz_id": QUIZ_ID, "question_id": question["question_id"]}
    )
    assert mistakes == 1


def test_refresh_recovers_the_time_left_on_the_server():
    headers = new_student()
    session = start(headers)
    stored = db()
    deadline = time.time() + 45
    stored.quiz_sessions.update_one(
        {"session_id": session["session_id"]}, {"$set": {"deadline_ts": deadline}}
    )

    again = start(headers)
    assert again["session_id"] == session["session_id"], "the same run must come back"
    assert 35 <= again["seconds_left"] <= 45, again["seconds_left"]
    assert datetime.fromisoformat(again["deadline_at"]).timestamp() <= deadline + 1


def test_repeated_review_keeps_one_mistake_record():
    headers = new_student()
    quiz = httpx.get(f"{BASE}/api/quizzes/{QUIZ_ID}", headers=headers, timeout=TIMEOUT).json()
    question = quiz["questions"][1]
    good = correct_index(headers, question["question_id"])
    bad = (good + 1) % len(question["options_en"])
    submit_once = httpx.post(
        f"{BASE}/api/quizzes/{QUIZ_ID}/submit",
        headers=headers,
        json={"answers": [{"question_id": question["question_id"], "answer_index": bad}]},
        timeout=TIMEOUT,
    )
    assert submit_once.status_code == 200, submit_once.text

    item = httpx.get(f"{BASE}/api/mistakes", headers=headers, timeout=TIMEOUT).json()["mistakes"][0]
    for _ in range(3):
        res = httpx.post(
            f"{BASE}/api/mistakes/{item['mistake_id']}/review",
            headers=headers,
            json={"answer_index": bad},
            timeout=TIMEOUT,
        )
        assert res.status_code == 200, res.text
        assert res.json()["correct"] is False

    data = httpx.get(f"{BASE}/api/mistakes", headers=headers, timeout=TIMEOUT).json()
    assert data["counts"]["total"] == 1
    assert data["mistakes"][0]["review_count"] == 3
    assert data["mistakes"][0]["status"] == "needs_practice"
    assert data["mistakes"][0]["wrong_count"] == 1
