"""StudentHub API — FastAPI + MongoDB (motor) + Emergent LLM (GPT 5.6 Terra).

Socratic AI tutor (SSE streaming), email/password + Emergent Google auth,
lessons, quizzes, pronunciation scoring via OpenAI Speech-to-Text,
notifications and an admin area.
"""
import asyncio
import base64
import difflib
import json
import logging
import os
import re
import time
import uuid
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import bcrypt
import httpx
import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel
from pymongo.errors import DuplicateKeyError
from pydantic import BaseModel, EmailStr, Field

from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
from emergentintegrations.llm.openai import OpenAISpeechToText

from models import (
    BaseDocument,
    FlashcardReviewDoc,
    GlossaryTermDoc,
    LessonDoc,
    MistakeDoc,
    NotificationDoc,
    PhraseDoc,
    PronunciationAttemptDoc,
    QuizAnswerRecord,
    QuizAttemptDoc,
    QuizSessionDoc,
    SavedLessonDoc,
    SessionDoc,
    SupportRequestDoc,
    TutorChatDoc,
    TutorMessageDoc,
    UserAvatarDoc,
    UserDoc,
    serialize,
    utcnow,
)
from seed import seed

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

# A comma-separated list in CORS_ORIGINS. Unset = allow any web origin, which is
# what the app needs on a phone (native apps send no Origin header) and in the
# preview. Set it before a public launch to lock the web build down.
CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()] or ["*"]

TUTOR_MODEL = ("openai", "gpt-5.6-terra")
FEEDBACK_MODEL = ("openai", "gpt-5.4-mini")

mongo_url = MONGO_URL
client = AsyncIOMotorClient(mongo_url)
db = client[DB_NAME]

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

INDEXES: Dict[str, List[IndexModel]] = {
    "users": [
        IndexModel([("email", ASCENDING)], name="email", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
    ],
    "user_sessions": [
        IndexModel([("session_token", ASCENDING)], name="session_token", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
        IndexModel([("expires_at", ASCENDING)], name="expires_at_ttl", expireAfterSeconds=0),
    ],
    "lessons": [
        IndexModel([("lesson_id", ASCENDING)], name="lesson_id", unique=True),
        IndexModel([("level", ASCENDING), ("type", ASCENDING)], name="level_type"),
        IndexModel([("subject", ASCENDING)], name="subject"),
    ],
    "quizzes": [
        IndexModel([("quiz_id", ASCENDING)], name="quiz_id", unique=True),
        IndexModel([("lesson_id", ASCENDING)], name="lesson_id"),
    ],
    "user_avatars": [
        IndexModel([("avatar_id", ASCENDING)], name="avatar_id", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
    ],
    "quiz_attempts": [
        IndexModel([("user_id", ASCENDING)], name="user_id"),
        IndexModel([("quiz_id", ASCENDING)], name="quiz_id"),
    ],
    "quiz_sessions": [
        IndexModel([("session_id", ASCENDING)], name="session_id", unique=True),
        IndexModel([("user_id", ASCENDING), ("quiz_id", ASCENDING)], name="user_quiz"),
    ],
    "mistakes": [
        IndexModel(
            [("user_id", ASCENDING), ("quiz_id", ASCENDING), ("question_id", ASCENDING)],
            name="user_quiz_question",
            unique=True,
        ),
        IndexModel([("user_id", ASCENDING), ("status", ASCENDING)], name="user_status"),
        IndexModel([("mistake_id", ASCENDING)], name="mistake_id", unique=True),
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
    "saved_lessons": [
        IndexModel([("user_id", ASCENDING), ("lesson_id", ASCENDING)], name="user_lesson", unique=True),
    ],
    "glossary_terms": [
        IndexModel([("term_id", ASCENDING)], name="term_id", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
    "flashcard_reviews": [
        IndexModel([("user_id", ASCENDING), ("card_id", ASCENDING)], name="user_card", unique=True),
        IndexModel([("user_id", ASCENDING), ("next_review_at", ASCENDING)], name="user_due"),
    ],
    "support_requests": [
        IndexModel([("request_id", ASCENDING)], name="request_id", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
}

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Cron-Secret"],
)


@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


# ------------------------------------------------------------------ helpers


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + timedelta(days=30),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def public_user(user: dict) -> dict:
    return {
        "user_id": user["user_id"],
        "name": user["name"],
        "email": user["email"],
        "role": user.get("role", "student"),
        "level": user.get("level", "school"),
        "language": user.get("language", "en"),
        "points": user.get("points", 0),
        "streak_count": user.get("streak_count", 0),
        "phone": user.get("phone", ""),
        "location": user.get("location", ""),
        "birthday": user.get("birthday", ""),
        "school_name": user.get("school_name", ""),
        "grade_year": user.get("grade_year", ""),
        "major": user.get("major", ""),
        "interests": user.get("interests", []),
        "academic_goals": user.get("academic_goals", ""),
        "glossary_enabled": user.get("glossary_enabled", True),
        "calculator_enabled": user.get("calculator_enabled", False),
        "ai_lang": user.get("ai_lang", ""),
        "ai_style": user.get("ai_style", ""),
        "ai_difficulty": user.get("ai_difficulty", ""),
        "notif_learning": user.get("notif_learning", True),
        "notif_assignments": user.get("notif_assignments", True),
        "notif_materials": user.get("notif_materials", True),
        "notif_announcements": user.get("notif_announcements", False),
        "notif_email": user.get("notif_email", False),
        "notif_streak": user.get("notif_streak", True),
        "notif_tutor": user.get("notif_tutor", True),
        "avatar_url": user.get("avatar_url") or None,
        "provider": user.get("provider", "password"),
        "created_at": serialize(user.get("created_at")),
    }


async def get_current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = auth[7:]
    user_id: Optional[str] = None
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        user_id = payload.get("sub")
    except Exception:
        sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
        if sess:
            expires = sess.get("expires_at")
            if isinstance(expires, datetime) and expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires and expires > datetime.now(timezone.utc):
                user_id = sess.get("user_id")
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
    token = create_token(user.user_id)
    return {"token": token, "user": public_user(user.to_mongo())}


@app.post("/api/auth/login")
async def login(input: LoginInput):
    user = await db.users.find_one({"email": input.email.lower()}, {"_id": 0})
    if not user or not user.get("password_hash") or not verify_password(input.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if user.get("banned"):
        raise HTTPException(status_code=403, detail="This account has been suspended")
    token = create_token(user["user_id"])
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
    session_token = data.get("session_token") or create_token(user["user_id"])
    await db.user_sessions.insert_one(
        SessionDoc(
            session_token=session_token,
            user_id=user["user_id"],
            created_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
        ).to_mongo()
    )
    return {"session_token": session_token, "token": session_token, "user": public_user(user)}


@app.get("/api/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


class PasswordChangeInput(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


@app.post("/api/auth/password")
async def change_password(input: PasswordChangeInput, user: dict = Depends(get_current_user)):
    if user.get("provider") == "google" or not user.get("password_hash"):
        raise HTTPException(status_code=400, detail="This account uses Google sign-in")
    if not verify_password(input.current_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Incorrect current password")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"password_hash": hash_password(input.new_password)}})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return public_user(fresh)


@app.post("/api/auth/logout-all")
async def logout_all(request: Request, user: dict = Depends(get_current_user)):
    await db.user_sessions.delete_many({"user_id": user["user_id"]})
    return {"ok": True}


@app.get("/api/auth/sessions")
async def list_sessions(request: Request, user: dict = Depends(get_current_user)):
    docs = await db.user_sessions.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return {"count": len(docs)}


class DeleteAccountInput(BaseModel):
    password: str = Field(default="", max_length=128)


@app.delete("/api/users/me")
async def delete_me(input: DeleteAccountInput, user: dict = Depends(get_current_user)):
    # A Google account has no password to type. The Bearer token already proves
    # who the caller is, and the app asks for a second confirmation before it
    # calls this route. An email/password account must still type its password.
    if user.get("provider") != "google":
        if not user.get("password_hash") or not verify_password(input.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Incorrect password")
    uid = user["user_id"]
    chat_ids = [c["chat_id"] for c in await db.tutor_chats.find({"user_id": uid}, {"chat_id": 1}).to_list(500)]
    await db.tutor_messages.delete_many({"chat_id": {"$in": chat_ids}})
    await db.tutor_chats.delete_many({"user_id": uid})
    await db.quiz_attempts.delete_many({"user_id": uid})
    await db.quiz_sessions.delete_many({"user_id": uid})
    await db.mistakes.delete_many({"user_id": uid})
    await db.pronunciation_attempts.delete_many({"user_id": uid})
    await db.lesson_progress.delete_many({"user_id": uid})
    await db.notifications.delete_many({"user_id": uid})
    await db.user_avatars.delete_many({"user_id": uid})
    await db.saved_lessons.delete_many({"user_id": uid})
    await db.glossary_terms.delete_many({"user_id": uid})
    await db.flashcard_reviews.delete_many({"user_id": uid})
    await db.support_requests.delete_many({"user_id": uid})
    await db.user_sessions.delete_many({"user_id": uid})
    await db.users.delete_one({"user_id": uid})
    return {"ok": True}


@app.post("/api/auth/logout")
async def logout(request: Request, user: dict = Depends(get_current_user)):
    auth = request.headers.get("Authorization", "")
    token = auth[7:] if auth.startswith("Bearer ") else ""
    await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# --------------------------------------------------------------- user routes


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    language: Optional[str] = None
    level: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    birthday: Optional[str] = None
    school_name: Optional[str] = None
    grade_year: Optional[str] = None
    major: Optional[str] = None
    interests: Optional[List[str]] = None
    academic_goals: Optional[str] = None
    glossary_enabled: Optional[bool] = None
    calculator_enabled: Optional[bool] = None
    ai_lang: Optional[str] = None
    ai_style: Optional[str] = None
    ai_difficulty: Optional[str] = None
    notif_learning: Optional[bool] = None
    notif_assignments: Optional[bool] = None
    notif_materials: Optional[bool] = None
    notif_announcements: Optional[bool] = None
    notif_email: Optional[bool] = None
    notif_streak: Optional[bool] = None
    notif_tutor: Optional[bool] = None


@app.patch("/api/users/me")
async def update_me(input: ProfileUpdate, user: dict = Depends(get_current_user)):
    updates: Dict[str, Any] = {}
    if input.name and input.name.strip():
        updates["name"] = input.name.strip()[:80]
    if input.language in ("en", "ar"):
        updates["language"] = input.language
    if input.level in ("school", "university"):
        updates["level"] = input.level
    for field in ("phone", "location", "birthday", "school_name", "grade_year", "major", "academic_goals"):
        value = getattr(input, field)
        if value is not None:
            updates[field] = value.strip()[:160]
    if input.interests is not None:
        cleaned = []
        for item in input.interests:
            text = str(item).strip()[:60]
            if text and text not in cleaned:
                cleaned.append(text)
        updates["interests"] = cleaned[:12]
    if input.glossary_enabled is not None:
        updates["glossary_enabled"] = bool(input.glossary_enabled)
    if input.calculator_enabled is not None:
        updates["calculator_enabled"] = bool(input.calculator_enabled)
    if input.ai_lang in ("ar", "en", "both"):
        updates["ai_lang"] = input.ai_lang
    if input.ai_style in ("short", "detailed", "examples"):
        updates["ai_style"] = input.ai_style
    if input.ai_difficulty in ("beginner", "intermediate", "advanced", "adaptive"):
        updates["ai_difficulty"] = input.ai_difficulty
    for field in ("notif_learning", "notif_assignments", "notif_materials", "notif_announcements", "notif_email", "notif_streak", "notif_tutor"):
        value = getattr(input, field)
        if value is not None:
            updates[field] = bool(value)
    if updates:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    fresh = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return public_user(fresh)


# ------------------------------------------------------------- profile picture
# The picture lives in MongoDB, not on the phone and not on the disk of one server.
# The URL contains a random id, so a replaced picture is never served from a cache.

AVATAR_MAX_BYTES = 2 * 1024 * 1024


def detect_image_type(data: bytes) -> Optional[str]:
    """Trust the bytes, not the file name the phone sends."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@app.post("/api/users/me/avatar")
async def upload_avatar(
    image: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    uid = user["user_id"]
    data = await image.read(AVATAR_MAX_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="The photo is empty")
    if len(data) > AVATAR_MAX_BYTES:
        raise HTTPException(status_code=413, detail="The photo is too large. The limit is 2 MB")
    mime = detect_image_type(data)
    if not mime:
        raise HTTPException(status_code=400, detail="Use a JPEG, PNG or WebP photo")

    avatar_id = f"av_{uuid.uuid4().hex}"
    doc = UserAvatarDoc(
        avatar_id=avatar_id,
        user_id=uid,
        mime=mime,
        data=base64.b64encode(data).decode("ascii"),
        size_bytes=len(data),
    )
    await db.user_avatars.insert_one(doc.to_mongo())
    # One picture per student: drop the old bytes after the new ones are safe.
    await db.user_avatars.delete_many({"user_id": uid, "avatar_id": {"$ne": avatar_id}})
    await db.users.update_one(
        {"user_id": uid},
        {"$set": {"avatar_url": f"/api/avatars/{avatar_id}", "avatar_updated_at": utcnow()}},
    )
    fresh = await db.users.find_one({"user_id": uid}, {"_id": 0})
    return public_user(fresh)


@app.delete("/api/users/me/avatar")
async def delete_avatar(user: dict = Depends(get_current_user)):
    uid = user["user_id"]
    await db.user_avatars.delete_many({"user_id": uid})
    await db.users.update_one({"user_id": uid}, {"$unset": {"avatar_url": ""}})
    fresh = await db.users.find_one({"user_id": uid}, {"_id": 0})
    return public_user(fresh)


@app.get("/api/avatars/{avatar_id}")
async def get_avatar(avatar_id: str):
    doc = await db.user_avatars.find_one({"avatar_id": avatar_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Photo not found")
    # Send only the photo bytes. The type comes from the bytes checked at upload
    # time, so it is always an image. Never send JSON or a database document here.
    return Response(
        content=base64.b64decode(doc["data"]),
        media_type=doc.get("mime", "image/jpeg"),
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "Content-Disposition": "inline",
            # Stop the browser from guessing another type, e.g. HTML or SVG.
            "X-Content-Type-Options": "nosniff",
        },
    )


@app.get("/api/users/me/progress")
async def my_progress(user: dict = Depends(get_current_user)):
    lessons = await db.lessons.find({"published": True, "deleted_at": None}, {"_id": 0}).to_list(500)
    total = len(lessons)
    completed = set(user.get("completed_lesson_ids", []))
    by_id = {l["lesson_id"]: l for l in lessons}

    attempts = await db.quiz_attempts.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    # A timed attempt that ran out of time is kept as a record, but it is not a
    # real score. Leave it out of the average and the mastery count.
    scored = [a for a in attempts if not a.get("timed_out")]
    quizzes_taken = len({a["quiz_id"] for a in attempts})
    avg = round(100 * sum(a["score"] / max(a["total"], 1) for a in scored) / len(scored)) if scored else 0

    # Quizzes answered with 80% or more (used by the Milestones screen).
    mastered = {a["quiz_id"] for a in scored if a["score"] / max(a["total"], 1) >= 0.8}
    quizzes_mastered = len(mastered)

    pron_attempts = await db.pronunciation_attempts.count_documents({"user_id": user["user_id"]})

    # last opened lesson = continue learning
    last_lesson = None
    if user.get("last_lesson_id") and user["last_lesson_id"] in by_id:
        last_lesson = lesson_summary(by_id[user["last_lesson_id"]], user.get("language", "en"))
    recent = []
    if not last_lesson and lessons:
        recent = [lesson_summary(l, user.get("language", "en")) for l in lessons[:3]]

    # Per-subject completion, so the progress screen can filter its ring.
    by_subject: dict = {}
    for l in lessons:
        key = l.get("subject") or "Other"
        row = by_subject.setdefault(key, {"subject": key, "done": 0, "total": 0})
        row["total"] += 1
        if l["lesson_id"] in completed:
            row["done"] += 1

    return {
        "user": public_user(user),
        "points": user.get("points", 0),
        "streak_count": user.get("streak_count", 0),
        "completed_count": len(completed & set(by_id.keys())),
        "total_lessons": total,
        "subjects": sorted(by_subject.values(), key=lambda s: s["subject"]),
        "quizzes_taken": quizzes_taken,
        "quizzes_mastered": quizzes_mastered,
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
    done = set(user.get("completed_lesson_ids", []))
    return {
        "lessons": [
            {**lesson_summary(d, lang), "completed": d["lesson_id"] in done} for d in docs
        ],
        "total": len(docs),
    }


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
                "time_limit_seconds": int(d.get("time_limit_seconds") or TIMED_QUIZ_DEFAULT_SECONDS),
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
        "time_limit_seconds": int(doc.get("time_limit_seconds") or TIMED_QUIZ_DEFAULT_SECONDS),
        "questions": questions,
    }


TIMED_QUIZ_DEFAULT_SECONDS = 300
SUBMIT_GRACE_SECONDS = 15  # network time for the automatic submit at zero
MISTAKE_STATUSES = ("new", "needs_practice", "mastered")


class QuizSubmitInput(BaseModel):
    answers: List[Dict[str, Any]]  # [{question_id, answer_index}]
    session_id: Optional[str] = None  # timed runs only


@app.post("/api/quizzes/{quiz_id}/start")
async def start_quiz(quiz_id: str, user: dict = Depends(get_current_user)):
    """Open a timed run. The server sets the deadline and keeps it."""
    doc = await db.quizzes.find_one({"quiz_id": quiz_id, "published": True, "deleted_at": None}, {"_id": 0})
    if not doc or not doc.get("questions"):
        raise HTTPException(status_code=404, detail="Quiz not found")
    limit = int(doc.get("time_limit_seconds") or TIMED_QUIZ_DEFAULT_SECONDS)
    now_ts = time.time()
    open_session = await db.quiz_sessions.find_one(
        {"user_id": user["user_id"], "quiz_id": quiz_id, "submitted": False, "deadline_ts": {"$gt": now_ts}},
        {"_id": 0},
    )
    if open_session:
        return {
            "session_id": open_session["session_id"],
            "time_limit_seconds": open_session["time_limit_seconds"],
            "deadline_at": datetime.fromtimestamp(open_session["deadline_ts"], timezone.utc).isoformat(),
            "seconds_left": max(0, int(open_session["deadline_ts"] - now_ts)),
        }
    deadline_ts = now_ts + limit
    session = QuizSessionDoc(
        session_id=f"qs_{uuid.uuid4().hex[:12]}",
        quiz_id=quiz_id,
        user_id=user["user_id"],
        time_limit_seconds=limit,
        started_ts=now_ts,
        deadline_ts=deadline_ts,
    )
    await db.quiz_sessions.insert_one(session.to_mongo())
    return {
        "session_id": session.session_id,
        "time_limit_seconds": limit,
        "deadline_at": datetime.fromtimestamp(deadline_ts, timezone.utc).isoformat(),
        "seconds_left": limit,
    }


async def record_wrong_answers(user_id: str, quiz_id: str, wrong: List[Dict[str, Any]]) -> None:
    """Save every wrong answer as a mistake the student can review later."""
    now = utcnow()
    for item in wrong:
        existing = await db.mistakes.find_one(
            {"user_id": user_id, "quiz_id": quiz_id, "question_id": item["question_id"]}, {"_id": 0}
        )
        if existing:
            updates: Dict[str, Any] = {
                "last_answer_index": item["answer_index"],
                "last_attempted_at": now,
                "updated_at": now,
            }
            if existing.get("status") == "mastered":
                updates["status"] = "needs_practice"
                updates["mastered_at"] = None
            await db.mistakes.update_one(
                {"mistake_id": existing["mistake_id"]}, {"$set": updates, "$inc": {"wrong_count": 1}}
            )
            continue
        try:
            await db.mistakes.insert_one(
                MistakeDoc(
                    mistake_id=f"mis_{uuid.uuid4().hex[:12]}",
                    user_id=user_id,
                    quiz_id=quiz_id,
                    question_id=item["question_id"],
                    status="new",
                    wrong_count=1,
                    review_count=0,
                    last_answer_index=item["answer_index"],
                    last_attempted_at=now,
                ).to_mongo()
            )
        except DuplicateKeyError:
            # Two attempts saved this question at the same time. Keep one record
            # and count the extra wrong answer on it.
            update: Dict[str, Any] = {
                "last_answer_index": item["answer_index"],
                "last_attempted_at": now,
                "updated_at": now,
            }
            existing = await db.mistakes.find_one(
                {"user_id": user_id, "quiz_id": quiz_id, "question_id": item["question_id"]}, {"_id": 0}
            )
            if existing and existing.get("status") == "mastered":
                update["status"] = "needs_practice"
                update["mastered_at"] = None
            await db.mistakes.update_one(
                {"user_id": user_id, "quiz_id": quiz_id, "question_id": item["question_id"]},
                {"$set": update, "$inc": {"wrong_count": 1}},
            )


@app.post("/api/quizzes/{quiz_id}/submit")
async def submit_quiz(quiz_id: str, input: QuizSubmitInput, user: dict = Depends(get_current_user)):
    doc = await db.quizzes.find_one({"quiz_id": quiz_id, "deleted_at": None}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Quiz not found")
    questions = {q["question_id"]: q for q in doc.get("questions", [])}
    total = len(questions)
    mode = "practice"
    session: Optional[dict] = None

    if input.session_id:
        session = await db.quiz_sessions.find_one(
            {"session_id": input.session_id, "user_id": user["user_id"]}, {"_id": 0}
        )
        if not session or session.get("quiz_id") != quiz_id:
            raise HTTPException(status_code=404, detail="Timed session not found")
        if session.get("submitted"):
            raise HTTPException(status_code=409, detail="This quiz is already submitted")
        # Claim the session in one step, so two fast submits cannot both win.
        claim = await db.quiz_sessions.find_one_and_update(
            {"session_id": session["session_id"], "user_id": user["user_id"], "submitted": False},
            {"$set": {"submitted": True, "submitted_at": utcnow()}},
        )
        if not claim:
            raise HTTPException(status_code=409, detail="This quiz is already submitted")
        mode = "timed"
        now_ts = time.time()
        if now_ts > float(session["deadline_ts"]) + SUBMIT_GRACE_SECONDS:
            # The clock ran out before the answers arrived. Keep an honest record
            # and give no points.
            attempt_id = f"att_{uuid.uuid4().hex[:12]}"
            await db.quiz_attempts.insert_one(
                QuizAttemptDoc(
                    attempt_id=attempt_id,
                    quiz_id=quiz_id,
                    user_id=user["user_id"],
                    score=0,
                    total=total,
                    points_earned=0,
                    mode="timed",
                    session_id=session["session_id"],
                    answers=[],
                    timed_out=True,
                    started_at=datetime.fromtimestamp(session["started_ts"], timezone.utc),
                    submitted_at=utcnow(),
                ).to_mongo()
            )
            await db.quiz_sessions.update_one(
                {"session_id": session["session_id"]}, {"$set": {"attempt_id": attempt_id}}
            )
            return {"score": 0, "total": total, "points_earned": 0, "timed_out": True, "attempt_id": attempt_id, "answers": []}

    chosen: Dict[str, int] = {}
    for item in input.answers:
        question_id = item.get("question_id")
        answer_index = item.get("answer_index")
        if question_id in questions and question_id not in chosen and isinstance(answer_index, int):
            chosen[question_id] = answer_index

    records: List[Dict[str, Any]] = []
    wrong: List[Dict[str, Any]] = []
    score = 0
    for question_id, question in questions.items():
        correct_index = question["correct_index"]
        answer_index = chosen.get(question_id)
        is_correct = answer_index == correct_index
        if is_correct:
            score += 1
        elif answer_index is not None:
            wrong.append({"question_id": question_id, "answer_index": answer_index})
        records.append(
            QuizAnswerRecord(
                question_id=question_id,
                answer_index=answer_index,
                correct_index=correct_index,
                is_correct=is_correct,
            ).model_dump()
        )

    points_earned = score * 2
    attempt_id = f"att_{uuid.uuid4().hex[:12]}"
    await db.quiz_attempts.insert_one(
        QuizAttemptDoc(
            attempt_id=attempt_id,
            quiz_id=quiz_id,
            user_id=user["user_id"],
            score=score,
            total=total,
            points_earned=points_earned,
            mode=mode,
            session_id=session["session_id"] if session else None,
            answers=records,
            timed_out=False,
            started_at=datetime.fromtimestamp(session["started_ts"], timezone.utc) if session else None,
            submitted_at=utcnow(),
        ).to_mongo()
    )
    if session:
        await db.quiz_sessions.update_one(
            {"session_id": session["session_id"]}, {"$set": {"attempt_id": attempt_id}}
        )

    updates = touch_streak(user)
    updates["points"] = user.get("points", 0) + points_earned
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    await record_wrong_answers(user["user_id"], quiz_id, wrong)
    return {
        "score": score,
        "total": total,
        "points_earned": points_earned,
        "timed_out": False,
        "attempt_id": attempt_id,
        "answers": records,
    }


class QuizCheckInput(BaseModel):
    question_id: str
    answer_index: int


@app.post("/api/quizzes/{quiz_id}/check")
async def check_quiz_answer(quiz_id: str, input: QuizCheckInput, user: dict = Depends(get_current_user)):
    """Check one answer without saving an attempt (used by the quick check card)."""
    doc = await db.quizzes.find_one({"quiz_id": quiz_id, "deleted_at": None}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Quiz not found")
    question = next((q for q in doc.get("questions", []) if q["question_id"] == input.question_id), None)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    correct_index = question["correct_index"]
    return {"correct": input.answer_index == correct_index, "correct_index": correct_index}


# ------------------------------------------------------------------ mistakes


@app.get("/api/mistakes")
async def list_mistakes(status: str = "all", user: dict = Depends(get_current_user)):
    """Every wrong answer this student still has to review."""
    query: Dict[str, Any] = {"user_id": user["user_id"]}
    if status in MISTAKE_STATUSES:
        query["status"] = status
    docs = await db.mistakes.find(query, {"_id": 0}).sort("updated_at", -1).to_list(200)
    all_docs = await db.mistakes.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    counts = {key: 0 for key in MISTAKE_STATUSES}
    for doc in all_docs:
        if doc.get("status") in counts:
            counts[doc["status"]] += 1
    counts["total"] = len(all_docs)

    quiz_ids = sorted({d["quiz_id"] for d in docs})
    quizzes = {
        q["quiz_id"]: q
        for q in await db.quizzes.find({"quiz_id": {"$in": quiz_ids}}, {"_id": 0}).to_list(200)
    }
    items = []
    for doc in docs:
        quiz = quizzes.get(doc["quiz_id"])
        if not quiz:
            continue
        question = next((q for q in quiz.get("questions", []) if q["question_id"] == doc["question_id"]), None)
        if not question:
            continue
        items.append(
            {
                "mistake_id": doc["mistake_id"],
                "quiz_id": doc["quiz_id"],
                "quiz_title_en": quiz.get("title_en", ""),
                "quiz_title_ar": quiz.get("title_ar", ""),
                "subject": quiz.get("subject", ""),
                "question_id": doc["question_id"],
                "prompt_en": question["prompt_en"],
                "prompt_ar": question["prompt_ar"],
                "options_en": question["options_en"],
                "options_ar": question["options_ar"],
                "correct_index": question["correct_index"],
                "explanation_en": question.get("explanation_en", ""),
                "explanation_ar": question.get("explanation_ar", ""),
                "my_answer_index": doc.get("last_answer_index"),
                "status": doc.get("status", "new"),
                "wrong_count": doc.get("wrong_count", 1),
                "review_count": doc.get("review_count", 0),
                "updated_at": serialize(doc.get("updated_at")),
            }
        )
    return {"mistakes": items, "counts": counts}


class MistakeReviewInput(BaseModel):
    answer_index: int


@app.post("/api/mistakes/{mistake_id}/review")
async def review_mistake(mistake_id: str, input: MistakeReviewInput, user: dict = Depends(get_current_user)):
    """Try one mistake again. A correct answer marks it mastered."""
    doc = await db.mistakes.find_one({"mistake_id": mistake_id, "user_id": user["user_id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Mistake not found")
    quiz = await db.quizzes.find_one({"quiz_id": doc["quiz_id"]}, {"_id": 0})
    question = None
    if quiz:
        question = next((q for q in quiz.get("questions", []) if q["question_id"] == doc["question_id"]), None)
    if not question:
        raise HTTPException(status_code=404, detail="This question is no longer available")
    correct_index = question["correct_index"]
    is_correct = input.answer_index == correct_index
    now = utcnow()
    updates: Dict[str, Any] = {
        "review_count": doc.get("review_count", 0) + 1,
        "last_answer_index": input.answer_index,
        "last_attempted_at": now,
        "updated_at": now,
        "status": "mastered" if is_correct else "needs_practice",
    }
    if is_correct:
        updates["mastered_at"] = now
    await db.mistakes.update_one({"mistake_id": mistake_id}, {"$set": updates})
    return {
        "correct": is_correct,
        "correct_index": correct_index,
        "explanation_en": question.get("explanation_en", ""),
        "explanation_ar": question.get("explanation_ar", ""),
        "status": updates["status"],
        "review_count": updates["review_count"],
    }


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
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"pron-{uuid.uuid4().hex[:8]}",
            system_message="You are a friendly pronunciation coach for students. Be brief, warm and specific.",
        ).with_model(*FEEDBACK_MODEL)
        resp = await asyncio.wait_for(chat.send_message(UserMessage(text=prompt)), timeout=20)
        text = resp.content if hasattr(resp, "content") else str(resp)
        text = (text or "").strip()
        if text:
            return text
    except Exception as exc:
        logger.warning("pronunciation feedback failed: %s", exc)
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
    pref_lang = user.get("ai_lang")
    if pref_lang == "ar":
        language_txt = "Arabic (Modern Standard Arabic), written naturally"
    elif pref_lang == "en":
        language_txt = "English"
    elif pref_lang == "both":
        language_txt = "both Arabic and English: explain in Arabic first, then give the key English term or expression alongside it"
    else:
        language_txt = "English" if lang == "en" else "Arabic (Modern Standard Arabic), written naturally"
    style_txt = {
        "short": "Keep every answer short and very simple, one or two sentences where possible.",
        "detailed": "Explain in detail, step by step, checking understanding along the way.",
        "examples": "Explain through examples and practical applications as much as possible.",
    }.get(user.get("ai_style", ""), "")
    diff_txt = {
        "beginner": "Assume the student is a beginner: use simple words and build from the basics.",
        "intermediate": "Aim explanations at an intermediate student: assume the basics are known.",
        "advanced": "Aim explanations at an advanced student: be precise and cover the nuance.",
        "adaptive": "Adapt the difficulty automatically to the student's replies: simplify when they struggle, go deeper when they succeed.",
    }.get(user.get("ai_difficulty", ""), "")
    prompt = (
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
    extras = " ".join(p for p in (style_txt, diff_txt) if p)
    if extras:
        prompt += f"\nStudent learning preferences: {extras}"
    return prompt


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
    # Optional session hint from the tutor screen: subject, teaching mode, level.
    context: str = Field(default="", max_length=300)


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

    system_prompt = tutor_system_prompt(user, input.lang)
    if input.context:
        system_prompt += f"\n\nSession settings chosen by the student: {input.context}. Follow them."

    history = await db.tutor_messages.find({"chat_id": chat_id}, {"_id": 0}).sort("seq", 1).to_list(60)
    msgs: List[Dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    msgs += [{"role": m["role"], "content": m["text"]} for m in history[:-1]]

    async def event_stream():
        full: List[str] = []
        try:
            llm = LlmChat(
                api_key=EMERGENT_LLM_KEY,
                session_id=f"tutor-{chat_id}",
                system_message=system_prompt,
                initial_messages=msgs,
            ).with_model(*TUTOR_MODEL)
            async for event in llm.stream_message(UserMessage(text=input.text)):
                if isinstance(event, TextDelta):
                    full.append(event.content)
                    yield f"data: {json.dumps({'type': 'delta', 'text': event.content})}\n\n"
                elif isinstance(event, StreamDone):
                    break
        except Exception as exc:
            logger.error("tutor stream failed: %s", exc)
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


# ------------------------------------------------------------- saved lessons
# Saved lessons live in MongoDB, so a new phone or a reinstall keeps them.


@app.get("/api/me/saved-lessons")
async def list_saved_lessons(user: dict = Depends(get_current_user)):
    docs = (
        await db.saved_lessons.find({"user_id": user["user_id"]}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(500)
    )
    return {"lesson_ids": [d["lesson_id"] for d in docs], "count": len(docs)}


@app.put("/api/me/saved-lessons/{lesson_id}")
async def save_lesson(lesson_id: str, user: dict = Depends(get_current_user)):
    lesson = await db.lessons.find_one({"lesson_id": lesson_id, "deleted_at": None}, {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    try:
        await db.saved_lessons.insert_one(
            SavedLessonDoc(user_id=user["user_id"], lesson_id=lesson_id).to_mongo()
        )
    except DuplicateKeyError:
        # Saving twice is not an error. The unique index keeps one row.
        pass
    return {"saved": True, "lesson_id": lesson_id}


@app.delete("/api/me/saved-lessons/{lesson_id}")
async def unsave_lesson(lesson_id: str, user: dict = Depends(get_current_user)):
    await db.saved_lessons.delete_one({"user_id": user["user_id"], "lesson_id": lesson_id})
    return {"saved": False, "lesson_id": lesson_id}


# ------------------------------------------------------------ glossary terms


def glossary_term_response(doc: dict) -> dict:
    return {
        "term_id": doc["term_id"],
        "en": doc.get("en", ""),
        "ar": doc.get("ar", ""),
        "definition_en": doc.get("definition_en", ""),
        "definition_ar": doc.get("definition_ar", ""),
        "example_en": doc.get("example_en", ""),
        "example_ar": doc.get("example_ar", ""),
        "category": doc.get("category", "General"),
        "collection": doc.get("collection", ""),
        "phonetic": doc.get("phonetic", ""),
        "part_of_speech": doc.get("part_of_speech", ""),
        "note": doc.get("note", ""),
        "learned": bool(doc.get("learned", False)),
        "created_at": serialize(doc.get("created_at")),
        "updated_at": serialize(doc.get("updated_at")),
    }


class GlossaryTermInput(BaseModel):
    en: str = Field(min_length=1, max_length=120)
    ar: str = Field(min_length=1, max_length=120)
    definition_en: str = Field(default="", max_length=600)
    definition_ar: str = Field(default="", max_length=600)
    example_en: str = Field(default="", max_length=600)
    example_ar: str = Field(default="", max_length=600)
    category: str = Field(default="General", max_length=60)
    collection: str = Field(default="", max_length=60)
    phonetic: str = Field(default="", max_length=80)
    part_of_speech: str = Field(default="", max_length=40)
    note: str = Field(default="", max_length=600)
    learned: bool = False


class GlossaryTermPatch(BaseModel):
    learned: Optional[bool] = None
    note: Optional[str] = Field(default=None, max_length=600)
    category: Optional[str] = Field(default=None, max_length=60)
    collection: Optional[str] = Field(default=None, max_length=60)


@app.get("/api/glossary/terms")
async def list_glossary_terms(user: dict = Depends(get_current_user)):
    docs = (
        await db.glossary_terms.find({"user_id": user["user_id"]}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(500)
    )
    return {"terms": [glossary_term_response(d) for d in docs], "count": len(docs)}


@app.post("/api/glossary/terms")
async def create_glossary_term(input: GlossaryTermInput, user: dict = Depends(get_current_user)):
    now = utcnow()
    doc = GlossaryTermDoc(
        term_id=f"trm_{uuid.uuid4().hex[:12]}",
        user_id=user["user_id"],
        en=input.en.strip(),
        ar=input.ar.strip(),
        definition_en=input.definition_en.strip(),
        definition_ar=input.definition_ar.strip(),
        example_en=input.example_en.strip(),
        example_ar=input.example_ar.strip(),
        category=input.category.strip() or "General",
        collection=input.collection.strip(),
        phonetic=input.phonetic.strip(),
        part_of_speech=input.part_of_speech.strip(),
        note=input.note.strip(),
        learned=bool(input.learned),
        created_at=now,
        updated_at=now,
    )
    await db.glossary_terms.insert_one(doc.to_mongo())
    return glossary_term_response(doc.to_mongo())


@app.patch("/api/glossary/terms/{term_id}")
async def update_glossary_term(
    term_id: str, input: GlossaryTermPatch, user: dict = Depends(get_current_user)
):
    updates: Dict[str, Any] = {"updated_at": utcnow()}
    if input.learned is not None:
        updates["learned"] = bool(input.learned)
    if input.note is not None:
        updates["note"] = input.note.strip()
    if input.category is not None:
        updates["category"] = input.category.strip() or "General"
    if input.collection is not None:
        updates["collection"] = input.collection.strip()
    result = await db.glossary_terms.update_one(
        {"term_id": term_id, "user_id": user["user_id"]}, {"$set": updates}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Term not found")
    fresh = await db.glossary_terms.find_one(
        {"term_id": term_id, "user_id": user["user_id"]}, {"_id": 0}
    )
    return glossary_term_response(fresh)


@app.delete("/api/glossary/terms/{term_id}")
async def delete_glossary_term(term_id: str, user: dict = Depends(get_current_user)):
    result = await db.glossary_terms.delete_one({"term_id": term_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Term not found")
    return {"ok": True, "term_id": term_id}


# ------------------------------------------------------- flashcards (spaced)
# SM-2 style scheduling. Again = 1 minute, Good = grow the gap, Easy = grow it
# faster. Every rating is saved, so the next session starts where this one stopped.

FLASHCARD_RATINGS = ("again", "good", "easy")
FLASHCARD_AGAIN_MINUTES = 1
FLASHCARD_FIRST_GOOD_DAYS = 1.0
FLASHCARD_FIRST_EASY_DAYS = 4.0


def next_flashcard_state(state: dict, rating: str) -> Dict[str, Any]:
    ease = float(state.get("ease", 2.5))
    interval = float(state.get("interval_days", 0.0))
    reps = int(state.get("reps", 0))
    lapses = int(state.get("lapses", 0))
    if rating == "again":
        lapses += 1
        reps = 0
        ease = max(1.3, round(ease - 0.2, 2))
        interval = FLASHCARD_AGAIN_MINUTES / 1440
    elif rating == "good":
        reps += 1
        interval = FLASHCARD_FIRST_GOOD_DAYS if interval < 1 else round(interval * ease, 2)
    else:  # easy
        reps += 1
        ease = min(3.0, round(ease + 0.15, 2))
        interval = FLASHCARD_FIRST_EASY_DAYS if interval < 1 else round(interval * ease * 1.3, 2)
    interval = min(interval, 3650.0)
    minutes = max(1, int(round(interval * 1440)))
    return {
        "ease": ease,
        "interval_days": interval,
        "reps": reps,
        "lapses": lapses,
        "next_review_at": utcnow() + timedelta(minutes=minutes),
    }


def flashcard_response(doc: dict) -> dict:
    next_at = doc.get("next_review_at")
    if isinstance(next_at, datetime) and next_at.tzinfo is None:
        next_at = next_at.replace(tzinfo=timezone.utc)
    due = bool(next_at and next_at <= utcnow())
    return {
        "card_id": doc["card_id"],
        "ease": round(float(doc.get("ease", 2.5)), 2),
        "interval_days": round(float(doc.get("interval_days", 0.0)), 2),
        "reps": int(doc.get("reps", 0)),
        "lapses": int(doc.get("lapses", 0)),
        "review_count": int(doc.get("review_count", 0)),
        "last_rating": doc.get("last_rating", ""),
        "next_review_at": serialize(next_at),
        "due": due,
    }


@app.get("/api/flashcards/progress")
async def flashcard_progress(user: dict = Depends(get_current_user)):
    docs = (
        await db.flashcard_reviews.find({"user_id": user["user_id"]}, {"_id": 0})
        .sort("next_review_at", 1)
        .to_list(1000)
    )
    cards = [flashcard_response(d) for d in docs]
    return {
        "cards": cards,
        "count": len(cards),
        "due_count": sum(1 for c in cards if c["due"]),
    }


class FlashcardReviewInput(BaseModel):
    card_id: str = Field(min_length=1, max_length=80)
    rating: str  # again | good | easy


@app.post("/api/flashcards/review")
async def review_flashcard(input: FlashcardReviewInput, user: dict = Depends(get_current_user)):
    if input.rating not in FLASHCARD_RATINGS:
        raise HTTPException(status_code=400, detail="Rating must be again, good or easy")
    if not input.card_id.startswith("lesson_"):
        raise HTTPException(status_code=404, detail="Card not found")
    lesson_id = input.card_id[len("lesson_"):]
    lesson = await db.lessons.find_one({"lesson_id": lesson_id, "deleted_at": None}, {"_id": 0})
    if not lesson:
        raise HTTPException(status_code=404, detail="Card not found")

    existing = await db.flashcard_reviews.find_one(
        {"user_id": user["user_id"], "card_id": input.card_id}, {"_id": 0}
    )
    state = next_flashcard_state(existing or {}, input.rating)
    now = utcnow()
    if existing:
        await db.flashcard_reviews.update_one(
            {"user_id": user["user_id"], "card_id": input.card_id},
            {
                "$set": {
                    **state,
                    "last_rating": input.rating,
                    "last_reviewed_at": now,
                    "updated_at": now,
                },
                "$inc": {"review_count": 1},
            },
        )
    else:
        try:
            await db.flashcard_reviews.insert_one(
                FlashcardReviewDoc(
                    user_id=user["user_id"],
                    card_id=input.card_id,
                    review_count=1,
                    last_rating=input.rating,
                    last_reviewed_at=now,
                    next_review_at=state["next_review_at"],
                    ease=state["ease"],
                    interval_days=state["interval_days"],
                    reps=state["reps"],
                    lapses=state["lapses"],
                    updated_at=now,
                ).to_mongo()
            )
        except DuplicateKeyError:
            # Two fast taps made one card twice. Keep one row and apply the rating.
            await db.flashcard_reviews.update_one(
                {"user_id": user["user_id"], "card_id": input.card_id},
                {
                    "$set": {
                        **state,
                        "last_rating": input.rating,
                        "last_reviewed_at": now,
                        "updated_at": now,
                    },
                    "$inc": {"review_count": 1},
                },
            )
    fresh = await db.flashcard_reviews.find_one(
        {"user_id": user["user_id"], "card_id": input.card_id}, {"_id": 0}
    )
    return flashcard_response(fresh)


# ------------------------------------------------------------ support requests
# A real message goes into MongoDB and can be read back by the student. There is
# no fake success message. An admin reads the queue in the database or admin API.

SUPPORT_CATEGORIES = ("general", "account", "learning", "technical", "feedback", "report")


class SupportRequestInput(BaseModel):
    category: str = "general"
    message: str = Field(min_length=10, max_length=2000)


@app.post("/api/support/requests")
async def create_support_request(input: SupportRequestInput, user: dict = Depends(get_current_user)):
    if input.category not in SUPPORT_CATEGORIES:
        raise HTTPException(status_code=400, detail="Unknown support category")
    recent = await db.support_requests.count_documents(
        {"user_id": user["user_id"], "created_at": {"$gte": utcnow() - timedelta(hours=1)}}
    )
    if recent >= 5:
        raise HTTPException(status_code=429, detail="You sent several messages. Please wait one hour")
    request = SupportRequestDoc(
        request_id=f"sup_{uuid.uuid4().hex[:12]}",
        user_id=user["user_id"],
        email=user["email"],
        category=input.category,
        message=input.message.strip(),
    )
    await db.support_requests.insert_one(request.to_mongo())
    return {
        "request_id": request.request_id,
        "category": request.category,
        "status": "open",
        "created_at": serialize(request.created_at),
    }


@app.get("/api/support/requests")
async def list_support_requests(user: dict = Depends(get_current_user)):
    docs = (
        await db.support_requests.find({"user_id": user["user_id"]}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(50)
    )
    return {
        "requests": [
            {
                "request_id": d["request_id"],
                "category": d.get("category", "general"),
                "message": d.get("message", ""),
                "status": d.get("status", "open"),
                "created_at": serialize(d.get("created_at")),
            }
            for d in docs
        ]
    }


@app.get("/api/admin/support/requests")
async def admin_support_requests(admin: dict = Depends(require_admin)):
    docs = await db.support_requests.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {
        "requests": [
            {
                "request_id": d["request_id"],
                "user_id": d["user_id"],
                "email": d.get("email", ""),
                "category": d.get("category", "general"),
                "message": d.get("message", ""),
                "status": d.get("status", "open"),
                "created_at": serialize(d.get("created_at")),
            }
            for d in docs
        ]
    }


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
    role: Optional[str] = None
    banned: Optional[bool] = None


@app.patch("/api/admin/users/{user_id}")
async def admin_update_user(user_id: str, input: AdminUserUpdate, admin: dict = Depends(require_admin)):
    updates: Dict[str, Any] = {}
    if input.role in ("student", "admin"):
        updates["role"] = input.role
    if input.banned is not None:
        updates["banned"] = input.banned
    if not updates:
        raise HTTPException(status_code=400, detail="Nothing to update")
    if admin["user_id"] == user_id and input.role == "student":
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


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


@app.on_event("startup")
async def on_startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    try:
        await seed(db)
    except Exception:
        logger.exception("seeding failed")
    # never ship the seed placeholder hashes
    await db.users.update_one(
        {"email": "admin@studenthub.app", "password_hash": "$2b$12$PLACEHOLDER"},
        {"$set": {"password_hash": hash_password("Admin@12345")}},
    )
    await db.users.update_one(
        {"email": "student@demo.com", "password_hash": "$2b$12$PLACEHOLDER"},
        {"$set": {"password_hash": hash_password("Student@123")}},
    )


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
