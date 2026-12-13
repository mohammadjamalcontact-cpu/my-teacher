"""MongoDB document models for StudentHub. All ids are app-level strings;
MongoDB's _id is always excluded from queries and responses."""
from datetime import datetime, timezone
from typing import Annotated, Any, Dict, List, Optional

from bson import ObjectId
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field


def _oid_to_str(v: Any) -> Any:
    if isinstance(v, ObjectId):
        return str(v)
    return v


PyObjectId = Annotated[str, BeforeValidator(_oid_to_str)]


class BaseDocument(BaseModel):
    """Base model for every Mongo document. Use to_mongo() to write and
    from_mongo() to read (documents must be projected with {"_id": 0})."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    def to_mongo(self) -> Dict[str, Any]:
        return self.model_dump(exclude_none=True)

    @classmethod
    def from_mongo(cls, doc: Optional[Dict[str, Any]]):
        if doc is None:
            return None
        return cls(**doc)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def serialize(value: Any) -> Any:
    """Recursively convert datetimes to ISO strings so documents are JSON safe."""
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: serialize(v) for k, v in value.items()}
    if isinstance(value, list):
        return [serialize(v) for v in value]
    return value


# --------------------------------------------------------------------------- auth


class UserDoc(BaseDocument):
    user_id: str
    name: str
    email: str
    password_hash: Optional[str] = None
    provider: str = "password"  # password | google
    role: str = "student"  # student | admin
    level: str = "school"  # school | university
    language: str = "en"  # en | ar
    points: int = 0
    streak_count: int = 0
    last_active_date: Optional[str] = None
    notif_streak: bool = True
    notif_tutor: bool = True
    # Relative path of the profile picture, e.g. "/api/avatars/av_1a2b". None = no picture.
    avatar_url: Optional[str] = None
    # Set when the student switches the in-app calculator shortcut on.
    calculator_enabled: bool = False
    completed_lesson_ids: List[str] = []
    last_lesson_id: Optional[str] = None
    banned: bool = False
    created_at: datetime = Field(default_factory=utcnow)


class SessionDoc(BaseDocument):
    session_token: str
    user_id: str
    created_at: datetime = Field(default_factory=utcnow)
    expires_at: datetime


class UserAvatarDoc(BaseDocument):
    """One profile picture. The bytes live in the database, so a new phone still shows it."""

    avatar_id: str
    user_id: str
    mime: str  # image/jpeg | image/png | image/webp
    data: str  # base64 of the image bytes
    size_bytes: int
    created_at: datetime = Field(default_factory=utcnow)


# --------------------------------------------------------------- student data
# These collections hold a student's own work, so it survives a new phone, a
# reinstall or a second device. Every query filters on user_id.


class SavedLessonDoc(BaseDocument):
    """One lesson the student saved. One row per student and lesson."""

    user_id: str
    lesson_id: str
    created_at: datetime = Field(default_factory=utcnow)


class GlossaryTermDoc(BaseDocument):
    """One glossary term the student wrote. Platform lesson terms are not stored here."""

    term_id: str
    user_id: str
    en: str
    ar: str
    definition_en: str = ""
    definition_ar: str = ""
    example_en: str = ""
    example_ar: str = ""
    category: str = "General"
    collection: str = ""
    phonetic: str = ""
    part_of_speech: str = ""
    note: str = ""
    learned: bool = False
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class FlashcardReviewDoc(BaseDocument):
    """Spaced-repetition state for one card. One row per student and card."""

    user_id: str
    card_id: str  # lesson_<lesson_id>
    ease: float = 2.5  # SM-2 style ease factor
    interval_days: float = 0.0  # current gap between reviews
    reps: int = 0  # successful reviews in a row
    lapses: int = 0  # times the student pressed Again
    review_count: int = 0
    last_rating: str = ""  # again | good | easy
    last_reviewed_at: datetime = Field(default_factory=utcnow)
    next_review_at: datetime = Field(default_factory=utcnow)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class SupportRequestDoc(BaseDocument):
    """One message a student sent to support from the Help Center."""

    request_id: str
    user_id: str
    email: str
    category: str = "general"  # general | account | learning | technical | feedback | report
    message: str
    status: str = "open"  # open | closed
    created_at: datetime = Field(default_factory=utcnow)


# ------------------------------------------------------------------- lessons


class BookPage(BaseDocument):
    title_en: str = ""
    title_ar: str = ""
    body_en: str = ""
    body_ar: str = ""


class Slide(BaseDocument):
    title_en: str = ""
    title_ar: str = ""
    body_en: str = ""
    body_ar: str = ""


class LessonDoc(BaseDocument):
    lesson_id: str
    type: str  # book | video | presentation
    level: str  # school | university
    subject: str
    title_en: str
    title_ar: str
    description_en: str = ""
    description_ar: str = ""
    thumbnail_url: str = ""
    video_url: Optional[str] = None
    book_pages: List[BookPage] = []
    slides: List[Slide] = []
    published: bool = True
    deleted_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utcnow)


# -------------------------------------------------------------------- quizzes


class QuizQuestion(BaseDocument):
    question_id: str
    prompt_en: str
    prompt_ar: str
    options_en: List[str]
    options_ar: List[str]
    correct_index: int
    explanation_en: str = ""
    explanation_ar: str = ""


class QuizDoc(BaseDocument):
    quiz_id: str
    title_en: str
    title_ar: str
    level: str
    subject: str
    lesson_id: Optional[str] = None
    questions: List[QuizQuestion] = []
    time_limit_seconds: int = 300
    published: bool = True
    deleted_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utcnow)


class QuizAnswerRecord(BaseDocument):
    question_id: str
    answer_index: Optional[int] = None
    correct_index: int
    is_correct: bool


class QuizSessionDoc(BaseDocument):
    """One timed quiz run. The server sets the deadline; the phone cannot change it."""

    session_id: str
    quiz_id: str
    user_id: str
    time_limit_seconds: int
    # Wall-clock seconds (UTC). Numbers keep the deadline check free of timezone bugs.
    started_ts: float
    deadline_ts: float
    submitted: bool = False
    attempt_id: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow)


class QuizAttemptDoc(BaseDocument):
    attempt_id: str
    quiz_id: str
    user_id: str
    score: int
    total: int
    points_earned: int
    mode: str = "practice"  # practice | timed
    session_id: Optional[str] = None
    answers: List[QuizAnswerRecord] = []
    timed_out: bool = False
    started_at: Optional[datetime] = None
    submitted_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utcnow)


class MistakeDoc(BaseDocument):
    """One wrong answer the student must review. Status moves new -> needs_practice -> mastered."""

    mistake_id: str
    user_id: str
    quiz_id: str
    question_id: str
    status: str = "new"  # new | needs_practice | mastered
    wrong_count: int = 1
    review_count: int = 0
    last_answer_index: Optional[int] = None
    last_attempted_at: datetime = Field(default_factory=utcnow)
    mastered_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


# ------------------------------------------------------------- pronunciation


class PhraseDoc(BaseDocument):
    phrase_id: str
    text_en: str
    text_ar: str
    lang: str  # en | ar
    level: str
    hint_en: str = ""
    hint_ar: str = ""


class PronunciationAttemptDoc(BaseDocument):
    attempt_id: str
    user_id: str
    phrase_id: str
    score: int
    transcript: str
    feedback: str
    created_at: datetime = Field(default_factory=utcnow)


# ------------------------------------------------------------ notifications


class NotificationDoc(BaseDocument):
    notif_id: str
    user_id: Optional[str] = None  # None = broadcast to everyone
    type: str = "system"  # system | lesson | quiz | tutor
    title_en: str
    title_ar: str
    body_en: str = ""
    body_ar: str = ""
    read_by: List[str] = []
    created_at: datetime = Field(default_factory=utcnow)


# ----------------------------------------------------------------- ai tutor


class TutorChatDoc(BaseDocument):
    chat_id: str
    user_id: str
    title: str = "New chat"
    deleted_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class TutorMessageDoc(BaseDocument):
    message_id: str
    chat_id: str
    user_id: str
    role: str  # user | assistant
    text: str
    seq: int = 0
    created_at: datetime = Field(default_factory=utcnow)
