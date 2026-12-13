"""Profile picture — real HTTP tests against the running API.

Run from the backend folder with the API on port 8001:
    /tmp/venv/bin/python -m pytest tests/test_profile_picture.py -o addopts=""
"""
import base64
import os
import uuid

import httpx
from dotenv import load_dotenv
from pymongo import MongoClient

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(ROOT, ".env"))

BASE = os.environ.get("SH_API_BASE", "http://127.0.0.1:8001")
TIMEOUT = 30

# A real 1x1 PNG.
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def new_student() -> dict:
    """A fresh account, so tests never touch a real student's data."""
    email = f"tmp_{uuid.uuid4().hex[:10]}@example.com"
    res = httpx.post(
        f"{BASE}/api/auth/register",
        json={"name": "Temp Student", "email": email, "password": "secret123"},
        timeout=TIMEOUT,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    return {
        "headers": {"Authorization": f"Bearer {body['token']}"},
        "user_id": body["user"]["user_id"],
    }


def upload(student: dict, data: bytes, name: str = "photo.png", mime: str = "image/png") -> httpx.Response:
    return httpx.post(
        f"{BASE}/api/users/me/avatar",
        headers=student["headers"],
        files={"image": (name, data, mime)},
        timeout=TIMEOUT,
    )


def db():
    client = MongoClient(os.environ["MONGO_URL"])
    return client[os.environ["DB_NAME"]]


def test_uploaded_photo_is_saved_and_shown_everywhere():
    student = new_student()
    res = upload(student, PNG)
    assert res.status_code == 200, res.text
    avatar_url = res.json()["avatar_url"]
    assert avatar_url and avatar_url.startswith("/api/avatars/av_")

    # The bytes come back with the right type, so the app can show the photo.
    picture = httpx.get(f"{BASE}{avatar_url}", timeout=TIMEOUT)
    assert picture.status_code == 200, picture.text
    assert picture.content == PNG
    assert picture.headers["content-type"] == "image/png"
    # Only the photo bytes go out. No JSON, no document, no other student data.
    assert picture.headers["x-content-type-options"] == "nosniff"
    assert b"user_id" not in picture.content

    # A guessed id gives a short 404 and no data.
    missing = httpx.get(f"{BASE}/api/avatars/av_doesnotexist", timeout=TIMEOUT)
    assert missing.status_code == 404
    assert set(missing.json().keys()) == {"detail"}

    # The same URL is in the sign-in answer, so Home, Library and Profile show it.
    me = httpx.get(f"{BASE}/api/auth/me", headers=student["headers"], timeout=TIMEOUT)
    assert me.status_code == 200, me.text
    assert me.json()["avatar_url"] == avatar_url


def test_a_file_that_is_not_a_photo_is_rejected():
    student = new_student()
    res = upload(student, b"not an image", name="photo.png", mime="image/png")
    assert res.status_code == 400, res.text
    assert "JPEG" in res.json()["detail"]

    me = httpx.get(f"{BASE}/api/auth/me", headers=student["headers"], timeout=TIMEOUT)
    assert me.json().get("avatar_url") is None, "a bad file must not change the picture"


def test_a_photo_over_the_size_limit_is_rejected():
    student = new_student()
    big = b"\xff\xd8\xff" + b"0" * (2 * 1024 * 1024)
    res = upload(student, big, name="big.jpg", mime="image/jpeg")
    assert res.status_code == 413, res.text

    stored = db().user_avatars.count_documents({"user_id": student["user_id"]})
    assert stored == 0, "a refused photo must not be saved"


def test_a_new_photo_replaces_the_old_one():
    student = new_student()
    first = upload(student, PNG).json()["avatar_url"]
    second = upload(student, PNG).json()["avatar_url"]
    assert first != second, "a new upload must get a new URL"

    assert httpx.get(f"{BASE}{first}", timeout=TIMEOUT).status_code == 404
    assert httpx.get(f"{BASE}{second}", timeout=TIMEOUT).status_code == 200
    stored = db().user_avatars.count_documents({"user_id": student["user_id"]})
    assert stored == 1, "one student keeps one picture"


def test_removing_the_photo_clears_it():
    student = new_student()
    avatar_url = upload(student, PNG).json()["avatar_url"]

    res = httpx.delete(f"{BASE}/api/users/me/avatar", headers=student["headers"], timeout=TIMEOUT)
    assert res.status_code == 200, res.text
    assert res.json().get("avatar_url") is None
    assert httpx.get(f"{BASE}{avatar_url}", timeout=TIMEOUT).status_code == 404

    me = httpx.get(f"{BASE}/api/auth/me", headers=student["headers"], timeout=TIMEOUT)
    assert me.json().get("avatar_url") is None


def test_upload_needs_a_signed_in_student():
    res = httpx.post(
        f"{BASE}/api/users/me/avatar",
        files={"image": ("photo.png", PNG, "image/png")},
        timeout=TIMEOUT,
    )
    assert res.status_code == 401, res.text
