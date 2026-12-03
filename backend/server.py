"""StudentHub API — FastAPI + MongoDB (motor) + Emergent LLM (GPT 5.6 Terra).

Socratic AI tutor (SSE streaming), email/password + Emergent Google auth,
lessons, quizzes, pronunciation scoring via OpenAI Speech-to-Text,
notifications and an admin area.
"""
import asyncio
import difflib
import hashlib
import json
import logging
import os
import re
import secrets
import time
import uuid
from collections import deque
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Deque, Dict, List, Literal, Optional

import bcrypt
import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel
from pydantic import BaseModel, EmailStr, Field

try:
    from emergentintegrations.llm.openai import OpenAISpeechToText
except ModuleNotFoundError as exc:
    if exc.name != "emergentintegrations":
        raise
    OpenAISpeechToText = None

from llm_resilient import complete_text, configure_usage_collection, stream_tutor

from models import (
    BaseDocument,
    LessonDoc,
    NotificationDoc,
    PhraseDoc,
    PronunciationAttemptDoc,
    QuizAttemptDoc,
    SessionDoc,
    TutorChatDoc,
    TutorMessageDoc,
    UserDoc,
    serialize,
    utcnow,
)
from seed import seed

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
EMERGENT_LLM_KEY = os.getenv("EMERGENT_LLM_KEY", "")

mongo_url = MONGO_URL
client = AsyncIOMotorClient(mongo_url)
db = client[DB_NAME]
configure_usage_collection(db.llm_usage)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

INDEXES: Dict[str, List[IndexModel]] = {
    "users": [
        IndexModel([("email", ASCENDING)], name="email", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
    ],
    "user_sessions": [
        IndexModel([("token_hash", ASCENDING)], name="token_hash", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
        IndexModel([("expires_at", ASCENDING)], name="expires_at_ttl", expireAfterSeconds=0),
    ],
    "lessons": [
        IndexModel([("lesson_id", ASCENDING)], name="lesson_id", unique=True),
        IndexModel([("owner_id", ASCENDING), ("created_at", DESCENDING)], name="owner_created"),
        IndexModel([("level", ASCENDING), ("type", ASCENDING)], name="level_type"),
        IndexModel([("subject", ASCENDING)], name="subject"),
    ],
    "quizzes": [
        IndexModel([("quiz_id", ASCENDING)], name="quiz_id", unique=True),
        IndexModel([("lesson_id", ASCENDING)], name="lesson_id"),
    ],
    "quiz_attempts": [
        IndexModel([("user_id", ASCENDING)], name="user_id"),
        IndexModel([("quiz_id", ASCENDING)], name="quiz_id"),
    ],
    "pronunciation_phrases": [
        IndexModel([("phrase_id", ASCENDING)], name="phrase_id", unique=True),
    ],
    "pronunciation_attempts": [
        IndexModel([("user_id", ASCENDING)], name="user_id"),
    ],
    "notifications": [
        IndexModel([("created_at", DESCENDING)], name="created_at_desc"),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
    ],
    "tutor_chats": [
        IndexModel([("chat_id", ASCENDING)], name="chat_id", unique=True),
        IndexModel([("user_id", ASCENDING), ("updated_at", DESCENDING)], name="user_updated"),
    ],
    "tutor_messages": [
        IndexModel([("chat_id", ASCENDING), ("seq", ASCENDING)], name="chat_seq"),
    ],
    "lesson_progress": [
        IndexModel([("user_id", ASCENDING), ("completed_at", DESCENDING)], name="user_completed"),
    ],
}

app = FastAPI()
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:8081,http://127.0.0.1:8081",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

LOGIN_RATE_LIMIT = 10
LOGIN_RATE_WINDOW_SECONDS = 15 * 60
_login_attempts: Dict[tuple[str, str], Deque[float]] = {}
_login_attempts_cleanup_at = 0.0


def check_login_rate_limit(ip: str, email: str) -> None:
    global _login_attempts_cleanup_at
    now = time.monotonic()

    if now - _login_attempts_cleanup_at >= 60:
        expired_keys = [
            key
            for key, attempts in _login_attempts.items()
            if not attempts or now - attempts[-1] >= LOGIN_RATE_WINDOW_SECONDS
        ]
        for key in expired_keys:
            del _login_attempts[key]
        _login_attempts_cleanup_at = now

    key = (ip, email.lower())
    attempts = _login_attempts.get(key)
    if attempts:
        while attempts and now - attempts[0] >= LOGIN_RATE_WINDOW_SECONDS:
            attempts.popleft()
        if not attempts:
            del _login_attempts[key]

    attempts = _login_attempts.setdefault(key, deque())
    if len(attempts) >= LOGIN_RATE_LIMIT:
        raise HTTPException(status_code=429, detail="Too many login attempts. Please try again later.")
    attempts.append(now)


@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


@app.get("/api", include_in_schema=False)
@app.get("/api/", include_in_schema=False)
async def api_root():
    return {"status": "ok"}


# ------------------------------------------------------------------ helpers


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


async def create_session_token(user_id: str, lifetime: timedelta = timedelta(days=30)) -> str:
    now = datetime.now(timezone.utc)
    token = secrets.token_urlsafe(32)
    await db.user_sessions.insert_one(
        SessionDoc(
            token_hash=hash_session_token(token),
            user_id=user_id,
            created_at=now,
            expires_at=now + lifetime,
        ).to_mongo()
    )
    return token


def public_user(user: dict) -> dict:
    role = user.get("role", "student")
    return {
        "user_id": user["user_id"],
        "name": user["name"],
        "email": user["email"],
        "role": role if role in ("student", "teacher", "admin") else "student",
        "level": user.get("level", "school"),
        "language": user.get("language", "en"),
        "points": user.get("points", 0),
        "streak_count": user.get("streak_count", 0),
        "created_at": serialize(user.get("created_at")),
    }


async def get_current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = auth[7:]
    session = await db.user_sessions.find_one({"token_hash": hash_session_token(token)}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Not authenticated")
    expires = session.get("expires_at")
    if isinstance(expires, datetime) and expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if not isinstance(expires, datetime) or expires <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Not authenticated")
    user_id = session.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user or user.get("banned"):
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return user


async def require_teacher(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") not in ("teacher", "admin"):
        raise HTTPException(status_code=403, detail="Teacher only")
    return user


def touch_streak(user: dict) -> dict:
    """Update the daily streak; returns the update fields."""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    last = user.get("last_active_date")
    if last == today:
        return {}
    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
    streak = user.get("streak_count", 0)
    if last == yesterday:
        streak += 1
    else:
        streak = 1
    return {"streak_count": streak, "last_active_date": today}


def lesson_summary(doc: dict, lang: str) -> dict:
    return {
        "lesson_id": doc["lesson_id"],
        "type": doc["type"],
        "level": doc["level"],
        "subject": doc["subject"],
        "title_en": doc.get("title_en", ""),
        "title_ar": doc.get("title_ar", ""),
        "description_en": doc.get("description_en", ""),
        "description_ar": doc.get("description_ar", ""),
        "thumbnail_url": doc.get("thumbnail_url", ""),
        "pages": len(doc.get("book_pages", [])),
        "slides": len(doc.get("slides", [])),
        "duration_min": doc.get("duration_min", 4),
    }


# --------------------------------------------------------------- auth routes


class RegisterInput(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    level: str = "school"
    language: str = "en"
    role: str = "student"


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class SessionIdInput(BaseModel):
    session_id: str


async def upsert_google_user(email: str, name: str) -> dict:
    existing = await db.users.find_one({"email": email.lower()}, {"_id": 0})
    if existing:
        return existing
    doc = UserDoc(
        user_id=f"user_{uuid.uuid4().hex[:12]}",
        name=name or email.split("@")[0],
        email=email.lower(),
        provider="google",
        role="student",
    ).to_mongo()
    await db.users.insert_one(dict(doc))
    return await db.users.find_one({"email": email.lower()}, {"_id": 0})


@app.post("/api/auth/register")
async def register(input: RegisterInput):
    email = input.email.lower()
    if await db.users.find_one({"email": email}, {"_id": 0}):
        raise HTTPException(status_code=400, detail="An account with this email already exists")
    user = UserDoc(
        user_id=f"user_{uuid.uuid4().hex[:12]}",
        name=input.name.strip(),
        email=email,
        password_hash=hash_password(input.password),
        provider="password",
        role="teacher" if input.role == "teacher" else "student",
        level=input.level if input.level in ("school", "university") else "school",
        language=input.language if input.language in ("en", "ar") else "en",
        points=0,
    )
    await db.users.insert_one(user.to_mongo())
    welcome = NotificationDoc(
        notif_id=f"ntf_{uuid.uuid4().hex[:12]}",
        user_id=user.user_id,
        type="system",
        title_en="Welcome to StudentHub! 🎉",
        title_ar="مرحبًا بك في ستودنت هب! 🎉",
        body_en="Your learning journey starts now. Explore a lesson or meet your AI tutor.",
        body_ar="رحلة تعلمك تبدأ الآن. استكشف درسًا أو تعرّف على معلّمك الذكي.",
    )
    await db.notifications.insert_one(welcome.to_mongo())
    token = await create_session_token(user.user_id)
    return {"token": token, "user": public_user(user.to_mongo())}


@app.post("/api/auth/login")
async def login(input: LoginInput, request: Request):
    check_login_rate_limit(request.client.host if request.client else "unknown", input.email)
    user = await db.users.find_one({"email": input.email.lower()}, {"_id": 0})
    if not user or not user.get("password_hash") or not verify_password(input.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if user.get("banned"):
        raise HTTPException(status_code=403, detail="This account has been suspended")
    token = await create_session_token(user["user_id"])
    return {"token": token, "user": public_user(user)}


@app.post("/api/auth/session")
async def google_session(input: SessionIdInput):
    """Exchange an Emergent one-time session_id (from the OAuth redirect) for a session token."""
    try:
        async with httpx.AsyncClient(timeout=15) as http:
            resp = await http.get(
                "https://api.emergent.sh/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": input.session_id},
            )
    except Exception:
        raise HTTPException(status_code=401, detail="Could not verify sign-in session")
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid or expired sign-in session")
    data = resp.json()
    email = data.get("email")
    if not email:
        raise HTTPException(status_code=401, detail="No email in sign-in session")
    user = await upsert_google_user(email=email, name=data.get("name", "") or "")
    session_token = await create_session_token(user["user_id"], timedelta(days=7))
    return {"session_token": session_token, "token": session_token, "user": public_user(user)}


@app.get("/api/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


@app.post("/api/auth/logout")
async def logout(request: Request, user: dict = Depends(get_current_user)):
    auth = request.headers.get("Authorization", "")
    token = auth[7:] if auth.startswith("Bearer ") else ""
    await db.user_sessions.delete_one(
        {"token_hash": hash_session_token(token), "user_id": user["user_id"]}
    )
    return {"ok": True}


# --------------------------------------------------------------- user routes


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    language: Optional[str] = None
    level: Optional[str] = None


@app.patch("/api/users/me")
async def update_me(input: ProfileUpdate, user: dict = Depends(get_current_user)):
    updates: Dict[str, Any] = {}
    if input.name and input.name.strip():
        updates["name"] = input.name.strip()[:80]
    if input.language in ("en", "ar"):
        updates["language"] = input.language
    if input.level in ("school", "university"):
        updates["level"] = input.level
    if updates:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return public_user(fresh)


@app.get("/api/users/me/progress")
async def my_progress(user: dict = Depends(get_current_user)):
    lessons = await db.lessons.find({"published": True, "deleted_at": None}, {"_id": 0}).to_list(500)
    total = len(lessons)
    completed = set(user.get("completed_lesson_ids", []))
    by_id = {l["lesson_id"]: l for l in lessons}

    attempts = await db.quiz_attempts.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    quizzes_taken = len({a["quiz_id"] for a in attempts})
    avg = round(100 * sum(a["score"] / max(a["total"], 1) for a in attempts) / len(attempts)) if attempts else 0

    pron_attempts = await db.pronunciation_attempts.count_documents({"user_id": user["user_id"]})

    # last opened lesson = continue learning
    last_lesson = None
    if user.get("last_lesson_id") and user["last_lesson_id"] in by_id:
        last_lesson = lesson_summary(by_id[user["last_lesson_id"]], user.get("language", "en"))
    recent = []
    if not last_lesson and lessons:
        recent = [lesson_summary(l, user.get("language", "en")) for l in lessons[:3]]

    return {
        "user": public_user(user),
        "points": user.get("points", 0),
        "streak_count": user.get("streak_count", 0),
        "completed_count": len(completed & set(by_id.keys())),
        "total_lessons": total,
        "quizzes_taken": quizzes_taken,
        "avg_quiz_score": avg,
        "pronunciation_attempts": pron_attempts,
        "last_lesson": last_lesson,
        "recent_lessons": recent,
    }


class LessonCompleteInput(BaseModel):
    lesson_id: str


@app.post("/api/progress/lesson-complete")
async def lesson_complete(input: LessonCompleteInput, user: dict = Depends(get_current_user)):
    lesson = await db.lessons.find_one({"lesson_id": input.lesson_id, "deleted_at": None}, {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    already = input.lesson_id in user.get("completed_lesson_ids", [])
    updates = touch_streak(user)
    updates["last_lesson_id"] = input.lesson_id
    points_earned = 0
    if not already:
        points_earned = 10
        updates["points"] = user.get("points", 0) + 10
        updates["completed_lesson_ids"] = user.get("completed_lesson_ids", []) + [input.lesson_id]
        await db.lesson_progress.insert_one(
            {
                "user_id": user["user_id"],
                "lesson_id": input.lesson_id,
                "completed_at": datetime.now(timezone.utc),
            }
        )
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return {"points_earned": points_earned, "new": not already, "user": public_user(fresh)}


# ------------------------------------------------------------ lesson library


@app.get("/api/lessons")
async def list_lessons(
    q: str = "",
    level: str = "",
    type: str = "",
    subject: str = "",
    user: dict = Depends(get_current_user),
):
    query: Dict[str, Any] = {"published": True, "deleted_at": None}
    if level in ("school", "university"):
        query["level"] = level
    if type in ("book", "video", "presentation"):
        query["type"] = type
    if subject:
        query["subject"] = subject
    if q:
        query["$or"] = [
            {"title_en": {"$regex": re.escape(q), "$options": "i"}},
            {"title_ar": {"$regex": re.escape(q), "$options": "i"}},
            {"subject": {"$regex": re.escape(q), "$options": "i"}},
        ]
    docs = await db.lessons.find(query, {"_id": 0}).sort("created_at", 1).to_list(200)
    lang = user.get("language", "en")
    return {"lessons": [lesson_summary(d, lang) for d in docs], "total": len(docs)}


@app.get("/api/lessons/{lesson_id}")
async def get_lesson(lesson_id: str, user: dict = Depends(get_current_user)):
    doc = await db.lessons.find_one({"lesson_id": lesson_id, "deleted_at": None}, {"_id": 0})
    if not doc or not doc.get("published"):
        raise HTTPException(status_code=404, detail="Lesson not found")
    quiz = await db.quizzes.find_one({"lesson_id": lesson_id, "published": True, "deleted_at": None}, {"_id": 0})
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"last_lesson_id": lesson_id}})
    return {
        **serialize(doc),
        "related_quiz_id": quiz["quiz_id"] if quiz else None,
        "completed": lesson_id in user.get("completed_lesson_ids", []),
    }


# ------------------------------------------------------------------- quizzes


@app.get("/api/quizzes")
async def list_quizzes(level: str = "", lesson_id: str = "", user: dict = Depends(get_current_user)):
    query: Dict[str, Any] = {"published": True, "deleted_at": None}
    if level in ("school", "university"):
        query["level"] = level
    if lesson_id:
        query["lesson_id"] = lesson_id
    docs = await db.quizzes.find(query, {"_id": 0}).sort("created_at", 1).to_list(100)
    attempts = await db.quiz_attempts.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    best: Dict[str, int] = {}
    for a in attempts:
        pct = round(100 * a["score"] / max(a["total"], 1))
        best[a["quiz_id"]] = max(best.get(a["quiz_id"], 0), pct)
    return {
        "quizzes": [
            {
                "quiz_id": d["quiz_id"],
                "title_en": d.get("title_en", ""),
                "title_ar": d.get("title_ar", ""),
                "level": d["level"],
                "subject": d["subject"],
                "lesson_id": d.get("lesson_id"),
                "question_count": len(d.get("questions", [])),
                "best_score": best.get(d["quiz_id"], 0),
            }
            for d in docs
        ]
    }


@app.get("/api/quizzes/{quiz_id}")
async def get_quiz(quiz_id: str, user: dict = Depends(get_current_user)):
    doc = await db.quizzes.find_one({"quiz_id": quiz_id, "deleted_at": None}, {"_id": 0})
    if not doc or not doc.get("published"):
        raise HTTPException(status_code=404, detail="Quiz not found")
    questions = [
        {
            "question_id": q["question_id"],
            "prompt_en": q["prompt_en"],
            "prompt_ar": q["prompt_ar"],
            "options_en": q["options_en"],
            "options_ar": q["options_ar"],
        }
        for q in doc.get("questions", [])
    ]
    return {
        "quiz_id": doc["quiz_id"],
        "title_en": doc.get("title_en", ""),
        "title_ar": doc.get("title_ar", ""),
        "level": doc["level"],
        "subject": doc["subject"],
        "questions": questions,
    }


class QuizSubmitInput(BaseModel):
    answers: List[Dict[str, Any]]  # [{question_id, answer_index}]


class QuizCheckInput(BaseModel):
    question_id: str
    answer_index: int


@app.post("/api/quizzes/{quiz_id}/check")
async def check_quiz_answer(quiz_id: str, input: QuizCheckInput, user: dict = Depends(get_current_user)):
    doc = await db.quizzes.find_one({"quiz_id": quiz_id, "deleted_at": None}, {"_id": 0})
    if not doc or not doc.get("published"):
        raise HTTPException(status_code=404, detail="Quiz not found")
    question = next(
        (question for question in doc.get("questions", []) if question["question_id"] == input.question_id),
        None,
    )
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    correct_index = question["correct_index"]
    return {
        "correct": input.answer_index == correct_index,
        "correct_index": correct_index,
        "explanation_en": question.get("explanation_en", ""),
        "explanation_ar": question.get("explanation_ar", ""),
    }


@app.post("/api/quizzes/{quiz_id}/submit")
async def submit_quiz(quiz_id: str, input: QuizSubmitInput, user: dict = Depends(get_current_user)):
    doc = await db.quizzes.find_one({"quiz_id": quiz_id, "deleted_at": None}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Quiz not found")
    key = {q["question_id"]: q["correct_index"] for q in doc.get("questions", [])}
    score = sum(1 for a in input.answers if key.get(a.get("question_id")) == a.get("answer_index"))
    total = len(doc.get("questions", []))
    points_earned = score * 2
    updates = touch_streak(user)
    updates["points"] = user.get("points", 0) + points_earned
    await db.quiz_attempts.insert_one(
        QuizAttemptDoc(
            attempt_id=f"att_{uuid.uuid4().hex[:12]}",
            quiz_id=quiz_id,
            user_id=user["user_id"],
            score=score,
            total=total,
            points_earned=points_earned,
        ).to_mongo()
    )
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    return {"score": score, "total": total, "points_earned": points_earned}


# ------------------------------------------------------------- pronunciation


AR_DIACRITICS = re.compile(r"[\u064B-\u0652\u0670\u0640]")  # tashkeel + tatweel


def normalize_text(text: str) -> str:
    t = text.lower().strip()
    t = AR_DIACRITICS.sub("", t)
    t = re.sub(r"[^\w\s\u0600-\u06FF]", " ", t, flags=re.UNICODE)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def score_transcript(target: str, transcript: str):
    a = normalize_text(target)
    b = normalize_text(transcript)
    if not b:
        return 0, []
    wa, wb = a.split(), b.split()
    sm = difflib.SequenceMatcher(None, wa, wb)
    matched_idx = set()
    for block in sm.get_matching_blocks():
        for i in range(block.size):
            matched_idx.add(block.a + i)
    word_acc = sum(1 for i in matched_idx) / max(len(wa), 1)
    char_acc = difflib.SequenceMatcher(None, a, b).ratio()
    score = round(100 * (0.6 * word_acc + 0.4 * char_acc))
    words = [{"word": w, "correct": i in matched_idx} for i, w in enumerate(wa)]
    return min(score, 100), words


async def pronunciation_feedback(target: str, transcript: str, score: int, lang: str) -> str:
    language = "English" if lang == "en" else "Arabic"
    prompt = (
        f'The student practised pronouncing: "{target}". '
        f'Speech recognition heard: "{transcript}". Similarity score: {score}%. '
        f"Write 1-2 short encouraging sentences of feedback with ONE concrete tip for the student. "
        f"Respond in {language} only. Plain text, no formatting."
    )
    try:
        text = await complete_text(
            prompt,
            "You are a friendly pronunciation coach for students. Be brief, warm and specific.",
            timeout=20,
        )
        text = (text or "").strip()
        if text:
            return text
    except Exception as exc:
        logger.warning("pronunciation feedback failed (%s)", type(exc).__name__)
    return (
        "Good effort! Try again a little slower and focus on each syllable."
        if lang == "en"
        else "محاولة جيدة! جرّب مرة أخرى ببطء وركّز على كل مقطع."
    )


@app.post("/api/pronunciation/attempt")
async def pronunciation_attempt(
    phrase_id: str = Form(...),
    lang: str = Form("en"),
    audio: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    if OpenAISpeechToText is None:
        raise HTTPException(status_code=503, detail="Speech recognition is not configured on this server")

    phrase = await db.pronunciation_phrases.find_one({"phrase_id": phrase_id}, {"_id": 0})
    if not phrase:
        raise HTTPException(status_code=404, detail="Phrase not found")
    target = phrase["text_en"] if lang == "en" else phrase["text_ar"]

    data = await audio.read()
    if len(data) < 2000:  # ~300ms guard: a stray tap is not a real attempt
        raise HTTPException(status_code=400, detail="Recording too short, please try again")
    ext = os.path.splitext(audio.filename or "rec.m4a")[1] or ".m4a"
    path = f"/tmp/pron_{uuid.uuid4().hex}{ext}"
    with open(path, "wb") as f:
        f.write(data)

    try:
        stt = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
        with open(path, "rb") as audio_file:
            resp = await stt.transcribe(file=audio_file, model="gpt-4o-mini-transcribe", response_format="json", language=lang)
        transcript = (resp.text or "").strip() if resp and resp.text else ""
    except Exception as exc:
        logger.error("STT failed: %s", exc)
        raise HTTPException(status_code=502, detail="Could not process the recording, please try again")
    finally:
        with suppress(Exception):
            os.remove(path)

    if not transcript:
        raise HTTPException(status_code=400, detail="We could not hear any speech. Please try again louder")

    score, word_scores = score_transcript(target, transcript)
    feedback = await pronunciation_feedback(target, transcript, score, lang)

    attempt_id = f"att_{uuid.uuid4().hex[:12]}"
    await db.pronunciation_attempts.insert_one(
        PronunciationAttemptDoc(
            attempt_id=attempt_id,
            user_id=user["user_id"],
            phrase_id=phrase_id,
            score=score,
            transcript=transcript,
            feedback=feedback,
        ).to_mongo()
    )
    updates = touch_streak(user)
    if score >= 70:
        updates["points"] = user.get("points", 0) + 5
    if updates:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    return {"score": score, "transcript": transcript, "word_scores": word_scores, "feedback": feedback, "points_earned": 5 if score >= 70 else 0}


@app.get("/api/pronunciation/phrases")
async def pronunciation_phrases(user: dict = Depends(get_current_user)):
    docs = await db.pronunciation_phrases.find({}, {"_id": 0}).sort("phrase_id", 1).to_list(100)
    attempts = await db.pronunciation_attempts.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    best: Dict[str, int] = {}
    for a in attempts:
        best[a["phrase_id"]] = max(best.get(a["phrase_id"], 0), a["score"])
    return {
        "phrases": [
            {
                "phrase_id": d["phrase_id"],
                "text_en": d.get("text_en", ""),
                "text_ar": d.get("text_ar", ""),
                "lang": d["lang"],
                "level": d["level"],
                "hint_en": d.get("hint_en", ""),
                "hint_ar": d.get("hint_ar", ""),
                "best_score": best.get(d["phrase_id"], 0),
            }
            for d in docs
        ]
    }


# -------------------------------------------------------------- AI tutor (SSE)


def tutor_system_prompt(user: dict, lang: str) -> str:
    level_txt = "a school student (grades 6-12)" if user.get("level") == "school" else "a university student"
    language_txt = "English" if lang == "en" else "Arabic (Modern Standard Arabic), written naturally"
    return (
        "You are Ustadh, the friendly Socratic AI tutor inside the StudentHub learning app. "
        f"Your student is {level_txt}, named {user.get('name', 'there')}. "
        f"ALWAYS respond in {language_txt}.\n"
        "SOCRATIC METHOD (strict rules):\n"
        "1. Never hand over the final answer to homework or exam questions, even if the student asks directly.\n"
        "2. Diagnose what the student is really stuck on, then ask ONE guiding question at a time to lead them to the next step.\n"
        "3. Give hints, small examples and effective solution methods. Break problems into clear steps.\n"
        "4. If the student insists after two hint rounds, work a SIMILAR example fully and let them apply the method to their own problem.\n"
        "5. When they try, confirm or gently correct, and praise genuine effort.\n"
        "Stay on educational topics (school/university subjects, study skills, learning). "
        "If asked about anything non-educational, warmly steer the conversation back to learning. "
        "Keep replies concise (under 150 words unless working an example), warm and encouraging, in plain text without markdown."
    )


@app.get("/api/tutor/chats")
async def tutor_chats(user: dict = Depends(get_current_user)):
    chats = await db.tutor_chats.find({"user_id": user["user_id"], "deleted_at": None}, {"_id": 0}).sort("updated_at", -1).to_list(50)
    return {"chats": serialize(chats)}


class ChatCreateInput(BaseModel):
    title: str = "New chat"


@app.post("/api/tutor/chats")
async def create_chat(input: ChatCreateInput, user: dict = Depends(get_current_user)):
    chat = TutorChatDoc(
        chat_id=f"chat_{uuid.uuid4().hex[:12]}",
        user_id=user["user_id"],
        title=input.title[:60] or "New chat",
    )
    await db.tutor_chats.insert_one(chat.to_mongo())
    return serialize(chat.to_mongo())


@app.get("/api/tutor/chats/{chat_id}/messages")
async def chat_messages(chat_id: str, user: dict = Depends(get_current_user)):
    chat = await db.tutor_chats.find_one({"chat_id": chat_id, "user_id": user["user_id"], "deleted_at": None}, {"_id": 0})
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    msgs = await db.tutor_messages.find({"chat_id": chat_id}, {"_id": 0}).sort("seq", 1).to_list(300)
    return {"messages": serialize(msgs)}


class TutorSendInput(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    lang: str = "en"


@app.post("/api/tutor/chats/{chat_id}/messages")
async def tutor_send(chat_id: str, input: TutorSendInput, user: dict = Depends(get_current_user)):
    chat = await db.tutor_chats.find_one({"chat_id": chat_id, "user_id": user["user_id"], "deleted_at": None}, {"_id": 0})
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")

    now = datetime.now(timezone.utc)
    user_msg_id = f"msg_{uuid.uuid4().hex[:12]}"
    seq = int(time.time() * 1000)
    await db.tutor_messages.insert_one(
        TutorMessageDoc(
            message_id=user_msg_id,
            chat_id=chat_id,
            user_id=user["user_id"],
            role="user",
            text=input.text,
            seq=seq,
            created_at=now,
        ).to_mongo()
    )
    await db.tutor_chats.update_one({"chat_id": chat_id}, {"$set": {"updated_at": now}})
    if chat.get("title") == "New chat":
        await db.tutor_chats.update_one({"chat_id": chat_id}, {"$set": {"title": input.text[:40]}})

    history = await db.tutor_messages.find({"chat_id": chat_id}, {"_id": 0}).sort("seq", 1).to_list(60)
    system = tutor_system_prompt(user, input.lang)
    msgs: List[Dict[str, Any]] = [{"role": m["role"], "content": m["text"]} for m in history]

    async def event_stream():
        full: List[str] = []
        try:
            async for delta in stream_tutor(msgs, system):
                full.append(delta)
                yield f"data: {json.dumps({'type': 'delta', 'text': delta})}\n\n"
        except Exception as exc:
            logger.error("tutor stream failed (%s)", type(exc).__name__)
            yield f"data: {json.dumps({'type': 'error', 'message': 'The tutor is unavailable right now, please try again'})}\n\n"
            return
        text = "".join(full).strip()
        reply_id = f"msg_{uuid.uuid4().hex[:12]}"
        await db.tutor_messages.insert_one(
            TutorMessageDoc(
                message_id=reply_id,
                chat_id=chat_id,
                user_id=user["user_id"],
                role="assistant",
                text=text or "…",
                seq=int(time.time() * 1000),
                created_at=datetime.now(timezone.utc),
            ).to_mongo()
        )
        yield f"data: {json.dumps({'type': 'done', 'message_id': reply_id, 'text': text})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.delete("/api/tutor/chats/{chat_id}")
async def delete_chat(chat_id: str, user: dict = Depends(get_current_user)):
    await db.tutor_chats.update_one(
        {"chat_id": chat_id, "user_id": user["user_id"]},
        {"$set": {"deleted_at": datetime.now(timezone.utc)}},
    )
    return {"ok": True}


# ------------------------------------------------------------- notifications


@app.get("/api/notifications")
async def notifications(user: dict = Depends(get_current_user)):
    query = {"$or": [{"user_id": user["user_id"]}, {"user_id": None}]}
    docs = await db.notifications.find(query, {"_id": 0}).sort("created_at", -1).to_list(50)
    uid = user["user_id"]
    return {
        "notifications": [
            {**serialize(d), "read": uid in d.get("read_by", [])} for d in docs
        ]
    }


@app.get("/api/notifications/unread-count")
async def unread_count(user: dict = Depends(get_current_user)):
    docs = await db.notifications.find({"$or": [{"user_id": user["user_id"]}, {"user_id": None}]}, {"_id": 0, "read_by": 1}).to_list(100)
    uid = user["user_id"]
    count = sum(1 for d in docs if uid not in d.get("read_by", []))
    return {"count": count}


class ReadInput(BaseModel):
    notif_ids: List[str] = []


@app.post("/api/notifications/read")
async def mark_read(input: ReadInput, user: dict = Depends(get_current_user)):
    query = {"$or": [{"user_id": user["user_id"]}, {"user_id": None}]}
    if input.notif_ids:
        query["notif_id"] = {"$in": input.notif_ids}
    await db.notifications.update_many(query, {"$addToSet": {"read_by": user["user_id"]}})
    return {"ok": True}


# ---------------------------------------------------------------- admin area


@app.get("/api/admin/stats")
async def admin_stats(admin: dict = Depends(require_admin)):
    students = await db.users.count_documents({"role": "student"})
    admins = await db.users.count_documents({"role": "admin"})
    lessons = await db.lessons.count_documents({"deleted_at": None})
    attempts = await db.quiz_attempts.find({}, {"_id": 0}).to_list(1000)
    avg = round(100 * sum(a["score"] / max(a["total"], 1) for a in attempts) / len(attempts)) if attempts else 0
    chats = await db.tutor_chats.count_documents({"deleted_at": None})
    return {
        "students": students,
        "admins": admins,
        "lessons": lessons,
        "quizzes_completed": len(attempts),
        "avg_quiz_score": avg,
        "tutor_chats": chats,
    }


@app.get("/api/admin/users")
async def admin_users(q: str = "", admin: dict = Depends(require_admin)):
    query = {}
    if q:
        query = {"$or": [{"name": {"$regex": re.escape(q), "$options": "i"}}, {"email": {"$regex": re.escape(q), "$options": "i"}}]}
    docs = await db.users.find(query, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {
        "users": [
            {
                "user_id": d["user_id"],
                "name": d.get("name", ""),
                "email": d.get("email", ""),
                "role": d.get("role", "student"),
                "level": d.get("level", "school"),
                "points": d.get("points", 0),
                "streak_count": d.get("streak_count", 0),
                "banned": d.get("banned", False),
                "created_at": serialize(d.get("created_at")),
            }
            for d in docs
        ]
    }


class AdminUserUpdate(BaseModel):
    role: Optional[Literal["student", "teacher", "admin"]] = None
    banned: Optional[bool] = None


@app.patch("/api/admin/users/{user_id}")
async def admin_update_user(user_id: str, input: AdminUserUpdate, admin: dict = Depends(require_admin)):
    updates: Dict[str, Any] = {}
    if input.role in ("student", "teacher", "admin"):
        updates["role"] = input.role
    if input.banned is not None:
        updates["banned"] = input.banned
    if not updates:
        raise HTTPException(status_code=400, detail="Nothing to update")
    if admin["user_id"] == user_id and input.role and input.role != "admin":
        raise HTTPException(status_code=400, detail="You cannot remove your own admin role")
    await db.users.update_one({"user_id": user_id}, {"$set": updates})
    fresh = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not fresh:
        raise HTTPException(status_code=404, detail="User not found")
    return public_user(fresh)


@app.get("/api/admin/lessons")
async def admin_lessons(admin: dict = Depends(require_admin)):
    docs = await db.lessons.find({"deleted_at": None}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"lessons": serialize(docs)}


class LessonUpsertInput(BaseModel):
    type: str  # book | video | presentation
    level: str  # school | university
    subject: str = Field(min_length=1, max_length=40)
    title_en: str = Field(min_length=1, max_length=120)
    title_ar: str = Field(default="", max_length=120)
    description_en: str = Field(default="", max_length=400)
    description_ar: str = Field(default="", max_length=400)
    video_url: str = ""
    body_en: str = ""  # book pages / presentation slides source text
    body_ar: str = ""


@app.post("/api/admin/lessons")
async def admin_create_lesson(input: LessonUpsertInput, admin: dict = Depends(require_admin)):
    if input.type not in ("book", "video", "presentation"):
        raise HTTPException(status_code=400, detail="Invalid lesson type")
    if input.level not in ("school", "university"):
        raise HTTPException(status_code=400, detail="Invalid level")
    lesson = LessonDoc(
        lesson_id=f"les_{uuid.uuid4().hex[:10]}",
        type=input.type,
        level=input.level,
        subject=input.subject.strip(),
        title_en=input.title_en.strip(),
        title_ar=input.title_ar.strip() or input.title_en.strip(),
        description_en=input.description_en,
        description_ar=input.description_ar,
        video_url=input.video_url if input.type == "video" else None,
        thumbnail_url="https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=800&q=80",
        book_pages=parse_book_pages(input.body_en, input.body_ar) if input.type == "book" else [],
        slides=parse_slides(input.body_en, input.body_ar) if input.type == "presentation" else [],
        published=True,
    )
    await db.lessons.insert_one(lesson.to_mongo())
    return serialize(lesson.to_mongo())


def parse_book_pages(body_en: str, body_ar: str) -> List[Dict[str, str]]:
    en_pages = [p.strip() for p in re.split(r"\n\s*\n", body_en or "") if p.strip()]
    ar_pages = [p.strip() for p in re.split(r"\n\s*\n", body_ar or "") if p.strip()]
    pages = []
    for i, en in enumerate(en_pages):
        ar = ar_pages[i] if i < len(ar_pages) else ""
        pages.append({"title_en": en.split("\n")[0][:60], "title_ar": (ar.split("\n")[0][:60] if ar else ""), "body_en": en, "body_ar": ar or en})
    return pages


def parse_slides(body_en: str, body_ar: str) -> List[Dict[str, str]]:
    def split_slides(text: str):
        return [s.strip() for s in re.split(r"\n?\s*---\s*\n?", text or "") if s.strip()]

    en_slides = split_slides(body_en)
    ar_slides = split_slides(body_ar)
    slides = []
    for i, en in enumerate(en_slides):
        ar = ar_slides[i] if i < len(ar_slides) else ""
        lines = en.split("\n", 1)
        ar_lines = ar.split("\n", 1)
        slides.append(
            {
                "title_en": lines[0][:60],
                "title_ar": (ar_lines[0][:60] if ar else ""),
                "body_en": lines[1].strip() if len(lines) > 1 else "",
                "body_ar": (ar_lines[1].strip() if ar and len(ar_lines) > 1 else ""),
            }
        )
    return slides


class LessonPatchInput(BaseModel):
    published: Optional[bool] = None


@app.patch("/api/admin/lessons/{lesson_id}")
async def admin_patch_lesson(lesson_id: str, input: LessonPatchInput, admin: dict = Depends(require_admin)):
    updates: Dict[str, Any] = {}
    if input.published is not None:
        updates["published"] = input.published
    if not updates:
        raise HTTPException(status_code=400, detail="Nothing to update")
    await db.lessons.update_one({"lesson_id": lesson_id}, {"$set": updates})
    fresh = await db.lessons.find_one({"lesson_id": lesson_id}, {"_id": 0})
    if not fresh:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return serialize(fresh)


@app.delete("/api/admin/lessons/{lesson_id}")
async def admin_delete_lesson(lesson_id: str, admin: dict = Depends(require_admin)):
    await db.lessons.update_one({"lesson_id": lesson_id}, {"$set": {"deleted_at": datetime.now(timezone.utc)}})
    return {"ok": True}


class TeacherLessonPatchInput(BaseModel):
    type: Optional[str] = None
    level: Optional[str] = None
    subject: Optional[str] = Field(default=None, min_length=1, max_length=40)
    title_en: Optional[str] = Field(default=None, min_length=1, max_length=120)
    title_ar: Optional[str] = Field(default=None, max_length=120)
    description_en: Optional[str] = Field(default=None, max_length=400)
    description_ar: Optional[str] = Field(default=None, max_length=400)
    video_url: Optional[str] = Field(default=None, max_length=500)
    body_en: Optional[str] = None
    body_ar: Optional[str] = None
    published: Optional[bool] = None


def teacher_lesson_filter(lesson_id: str, teacher: dict) -> dict:
    query = {"lesson_id": lesson_id, "deleted_at": None}
    if teacher.get("role") != "admin":
        query["owner_id"] = teacher["user_id"]
    return query


@app.get("/api/teacher/lessons")
async def teacher_lessons(teacher: dict = Depends(require_teacher)):
    query = {"deleted_at": None}
    if teacher.get("role") != "admin":
        query["owner_id"] = teacher["user_id"]
    docs = await db.lessons.find(query, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"lessons": serialize(docs)}


@app.get("/api/teacher/lessons/{lesson_id}")
async def teacher_get_lesson(lesson_id: str, teacher: dict = Depends(require_teacher)):
    lesson = await db.lessons.find_one(teacher_lesson_filter(lesson_id, teacher), {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return serialize(lesson)


@app.post("/api/teacher/lessons")
async def teacher_create_lesson(input: LessonUpsertInput, teacher: dict = Depends(require_teacher)):
    if input.type not in ("book", "video", "presentation"):
        raise HTTPException(status_code=400, detail="Invalid lesson type")
    if input.level not in ("school", "university"):
        raise HTTPException(status_code=400, detail="Invalid level")
    lesson = LessonDoc(
        lesson_id=f"les_{uuid.uuid4().hex[:10]}",
        owner_id=teacher["user_id"] if teacher.get("role") == "teacher" else None,
        type=input.type,
        level=input.level,
        subject=input.subject.strip(),
        title_en=input.title_en.strip(),
        title_ar=input.title_ar.strip() or input.title_en.strip(),
        description_en=input.description_en,
        description_ar=input.description_ar,
        video_url=input.video_url if input.type == "video" else None,
        thumbnail_url="https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=800&q=80",
        book_pages=parse_book_pages(input.body_en, input.body_ar) if input.type == "book" else [],
        slides=parse_slides(input.body_en, input.body_ar) if input.type == "presentation" else [],
        published=False,
    )
    await db.lessons.insert_one(lesson.to_mongo())
    return serialize(lesson.to_mongo())


@app.patch("/api/teacher/lessons/{lesson_id}")
async def teacher_patch_lesson(
    lesson_id: str,
    input: TeacherLessonPatchInput,
    teacher: dict = Depends(require_teacher),
):
    lesson = await db.lessons.find_one(teacher_lesson_filter(lesson_id, teacher), {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")

    values = input.model_dump(exclude_unset=True)
    requested_published = values.pop("published", None)
    if teacher.get("role") != "admin" and requested_published is True:
        raise HTTPException(status_code=403, detail="Teachers cannot publish lessons")
    if values.get("type") is not None and values["type"] not in ("book", "video", "presentation"):
        raise HTTPException(status_code=400, detail="Invalid lesson type")
    if values.get("level") is not None and values["level"] not in ("school", "university"):
        raise HTTPException(status_code=400, detail="Invalid level")

    updates = {key: value for key, value in values.items() if key not in ("body_en", "body_ar") and value is not None}
    lesson_type = values.get("type", lesson["type"])
    if "body_en" in values or "body_ar" in values:
        body_en = values.get("body_en", "")
        body_ar = values.get("body_ar", "")
        if lesson_type == "book":
            updates["book_pages"] = parse_book_pages(body_en, body_ar)
        elif lesson_type == "presentation":
            updates["slides"] = parse_slides(body_en, body_ar)
    if teacher.get("role") != "admin":
        if requested_published is False:
            updates["published"] = False
        if updates and lesson.get("published"):
            updates["published"] = False
    elif requested_published is not None:
        updates["published"] = requested_published
    if not updates:
        raise HTTPException(status_code=400, detail="Nothing to update")

    await db.lessons.update_one(teacher_lesson_filter(lesson_id, teacher), {"$set": updates})
    updated = await db.lessons.find_one(teacher_lesson_filter(lesson_id, teacher), {"_id": 0})
    if not updated:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return serialize(updated)


@app.delete("/api/teacher/lessons/{lesson_id}")
async def teacher_delete_lesson(lesson_id: str, teacher: dict = Depends(require_teacher)):
    result = await db.lessons.update_one(
        teacher_lesson_filter(lesson_id, teacher),
        {"$set": {"deleted_at": datetime.now(timezone.utc)}},
    )
    if not result.matched_count:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return {"ok": True}


class BroadcastInput(BaseModel):
    title_en: str = Field(min_length=1, max_length=120)
    title_ar: str = Field(min_length=1, max_length=120)
    body_en: str = Field(default="", max_length=400)
    body_ar: str = Field(default="", max_length=400)


@app.post("/api/admin/notifications")
async def admin_broadcast(input: BroadcastInput, admin: dict = Depends(require_admin)):
    notif = NotificationDoc(
        notif_id=f"ntf_{uuid.uuid4().hex[:12]}",
        user_id=None,
        type="system",
        title_en=input.title_en,
        title_ar=input.title_ar,
        body_en=input.body_en,
        body_ar=input.body_ar,
    )
    await db.notifications.insert_one(notif.to_mongo())
    return {"ok": True}


# ------------------------------------------------------------------- startup


async def migrate_legacy_sessions() -> None:
    collections = await db.list_collection_names(filter={"name": "user_sessions"})
    if "user_sessions" not in collections:
        return
    result = await db.user_sessions.delete_many({"session_token": {"$exists": True}})
    indexes = await db.user_sessions.index_information()
    if "session_token" in indexes:
        await db.user_sessions.drop_index("session_token")
    if result.deleted_count:
        logger.info("Invalidated %s legacy auth sessions", result.deleted_count)


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


@app.on_event("startup")
async def on_startup():
    await migrate_legacy_sessions()
    app.state.index_task = asyncio.create_task(ensure_indexes())
    try:
        await seed(db)
    except Exception:
        logger.exception("seeding failed")


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
