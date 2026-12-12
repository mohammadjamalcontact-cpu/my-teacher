"""Timed quizzes and mistake review — real HTTP tests against the running API.

Run from the backend folder with the API on port 8001:
    /tmp/venv/bin/python -m pytest tests/test_timed_quiz_mistakes.py -o addopts=""
"""
import os
import time
import uuid
from datetime import datetime
from typing import Optional

import httpx
import pytest
from dotenv import load_dotenv

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(ROOT, ".env"))

BASE = os.environ.get("SH_API_BASE", "http://127.0.0.1:8001")
QUIZ_ID = "quiz_algebra"
TIMEOUT = 30


def new_student() -> dict:
    """A fresh account, so tests never touch a real student's data."""
    email = f"tmp_{uuid.uuid4().hex[:10]}@example.com"
    res = httpx.post(
        f"{BASE}/api/auth/register",
        json={"name": "Temp Student", "email": email, "password": "secret123"},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def get_quiz(headers: dict) -> dict:
    res = httpx.get(f"{BASE}/api/quizzes/{QUIZ_ID}", headers=headers, timeout=TIMEOUT)
    assert res.status_code == 200, res.text
    return res.json()


def correct_index(headers: dict, question_id: str) -> int:
    res = httpx.post(
        f"{BASE}/api/quizzes/{QUIZ_ID}/check",
        headers=headers,
        json={"question_id": question_id, "answer_index": 0},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    return res.json()["correct_index"]


def wrong_index(correct: int, option_count: int) -> int:
    return (correct + 1) % option_count


def start_timed(headers: dict) -> dict:
    res = httpx.post(f"{BASE}/api/quizzes/{QUIZ_ID}/start", headers=headers, timeout=TIMEOUT)
    assert res.status_code == 200, res.text
    return res.json()


def submit(headers: dict, answers: list, session_id: Optional[str] = None) -> httpx.Response:
    body: dict = {"answers": answers}
    if session_id:
        body["session_id"] = session_id
    return httpx.post(f"{BASE}/api/quizzes/{QUIZ_ID}/submit", headers=headers, json=body, timeout=TIMEOUT)


def test_start_sets_server_deadline_and_reuses_open_session():
    headers = new_student()
    quiz = get_quiz(headers)
    assert quiz["time_limit_seconds"] > 0

    first = start_timed(headers)
    assert first["session_id"].startswith("qs_")
    assert 0 < first["seconds_left"] <= quiz["time_limit_seconds"]
    deadline = datetime.fromisoformat(first["deadline_at"])
    assert deadline.tzinfo is not None

    second = start_timed(headers)
    assert second["session_id"] == first["session_id"], "an open run must be reused"

    new_student_headers = new_student()
    other = start_timed(new_student_headers)
    assert other["session_id"] != first["session_id"], "sessions belong to one student"


def test_submit_saves_each_answer_and_wrong_answers_become_mistakes():
    headers = new_student()
    quiz = get_quiz(headers)
    questions = quiz["questions"]
    session = start_timed(headers)

    q_ok, q_bad = questions[0], questions[1]
    ok_index = correct_index(headers, q_ok["question_id"])
    bad_index = wrong_index(correct_index(headers, q_bad["question_id"]), len(q_bad["options_en"]))

    res = submit(
        headers,
        [
            {"question_id": q_ok["question_id"], "answer_index": ok_index},
            {"question_id": q_bad["question_id"], "answer_index": bad_index},
        ],
        session["session_id"],
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["score"] == 1
    assert body["total"] == len(questions)
    assert body["timed_out"] is False
    assert len(body["answers"]) == len(questions)
    saved = {a["question_id"]: a for a in body["answers"]}
    assert saved[q_ok["question_id"]]["is_correct"] is True
    assert saved[q_bad["question_id"]]["is_correct"] is False
    assert saved[q_bad["question_id"]]["correct_index"] != bad_index

    mistakes = httpx.get(f"{BASE}/api/mistakes", headers=headers, timeout=TIMEOUT)
    assert mistakes.status_code == 200, mistakes.text
    data = mistakes.json()
    assert data["counts"]["total"] == 1
    item = data["mistakes"][0]
    assert item["question_id"] == q_bad["question_id"]
    assert item["status"] == "new"
    assert item["my_answer_index"] == bad_index
    assert item["correct_index"] == saved[q_bad["question_id"]]["correct_index"]
    assert item["explanation_en"]


def test_same_session_cannot_be_submitted_twice():
    headers = new_student()
    session = start_timed(headers)
    first = submit(headers, [], session["session_id"])
    assert first.status_code == 200, first.text
    second = submit(headers, [], session["session_id"])
    assert second.status_code == 409


def test_late_submit_is_recorded_as_timed_out_and_gives_no_points():
    from pymongo import MongoClient

    headers = new_student()
    session = start_timed(headers)

    mongo = MongoClient(os.environ["MONGO_URL"])
    mongo[os.environ["DB_NAME"]].quiz_sessions.update_one(
        {"session_id": session["session_id"]},
        {"$set": {"deadline_ts": time.time() - 120}},
    )

    res = submit(headers, [{"question_id": "q1", "answer_index": 0}], session["session_id"])
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["timed_out"] is True
    assert body["score"] == 0
    assert body["points_earned"] == 0
    assert body["answers"] == []

    progress = httpx.get(f"{BASE}/api/users/me/progress", headers=headers, timeout=TIMEOUT).json()
    assert progress["avg_quiz_score"] == 0
    assert progress["points"] == 0


def test_review_moves_status_new_to_needs_practice_to_mastered():
    headers = new_student()
    quiz = get_quiz(headers)
    question = quiz["questions"][0]
    good = correct_index(headers, question["question_id"])
    bad = wrong_index(good, len(question["options_en"]))
    submit(headers, [{"question_id": question["question_id"], "answer_index": bad}])

    item = httpx.get(f"{BASE}/api/mistakes", headers=headers, timeout=TIMEOUT).json()["mistakes"][0]
    assert item["status"] == "new"

    still_wrong = httpx.post(
        f"{BASE}/api/mistakes/{item['mistake_id']}/review",
        headers=headers,
        json={"answer_index": bad},
        timeout=TIMEOUT,
    )
    assert still_wrong.status_code == 200, still_wrong.text
    assert still_wrong.json()["correct"] is False
    assert still_wrong.json()["status"] == "needs_practice"
    assert still_wrong.json()["review_count"] == 1

    mastered = httpx.post(
        f"{BASE}/api/mistakes/{item['mistake_id']}/review",
        headers=headers,
        json={"answer_index": good},
        timeout=TIMEOUT,
    )
    assert mastered.status_code == 200, mastered.text
    assert mastered.json()["correct"] is True
    assert mastered.json()["status"] == "mastered"

    counts = httpx.get(f"{BASE}/api/mistakes", headers=headers, timeout=TIMEOUT).json()["counts"]
    assert counts["mastered"] == 1
    assert counts["needs_practice"] == 0
    assert counts["new"] == 0

    filtered = httpx.get(f"{BASE}/api/mistakes?status=new", headers=headers, timeout=TIMEOUT).json()
    assert filtered["mistakes"] == []
    assert filtered["counts"]["mastered"] == 1


def test_a_wrong_answer_after_mastery_opens_the_mistake_again():
    headers = new_student()
    quiz = get_quiz(headers)
    question = quiz["questions"][2]
    good = correct_index(headers, question["question_id"])
    bad = wrong_index(good, len(question["options_en"]))

    submit(headers, [{"question_id": question["question_id"], "answer_index": bad}])
    item = httpx.get(f"{BASE}/api/mistakes", headers=headers, timeout=TIMEOUT).json()["mistakes"][0]
    httpx.post(
        f"{BASE}/api/mistakes/{item['mistake_id']}/review",
        headers=headers,
        json={"answer_index": good},
        timeout=TIMEOUT,
    )
    submit(headers, [{"question_id": question["question_id"], "answer_index": bad}])

    again = httpx.get(f"{BASE}/api/mistakes", headers=headers, timeout=TIMEOUT).json()["mistakes"][0]
    assert again["status"] == "needs_practice"
    assert again["wrong_count"] == 2


def test_student_cannot_review_another_students_mistake():
    owner = new_student()
    quiz = get_quiz(owner)
    question = quiz["questions"][0]
    bad = wrong_index(correct_index(owner, question["question_id"]), len(question["options_en"]))
    submit(owner, [{"question_id": question["question_id"], "answer_index": bad}])
    item = httpx.get(f"{BASE}/api/mistakes", headers=owner, timeout=TIMEOUT).json()["mistakes"][0]

    stranger = new_student()
    res = httpx.post(
        f"{BASE}/api/mistakes/{item['mistake_id']}/review",
        headers=stranger,
        json={"answer_index": 0},
        timeout=TIMEOUT,
    )
    assert res.status_code == 404


@pytest.mark.parametrize("status", ["new", "needs_practice", "mastered", "all"])
def test_status_filter_is_accepted(status):
    headers = new_student()
    res = httpx.get(f"{BASE}/api/mistakes?status={status}", headers=headers, timeout=TIMEOUT)
    assert res.status_code == 200
    assert res.json()["mistakes"] == []


def test_practice_submit_without_session_still_works():
    headers = new_student()
    quiz = get_quiz(headers)
    question = quiz["questions"][0]
    good = correct_index(headers, question["question_id"])
    res = submit(headers, [{"question_id": question["question_id"], "answer_index": good}])
    assert res.status_code == 200, res.text
    assert res.json()["score"] == 1
    assert res.json()["timed_out"] is False
