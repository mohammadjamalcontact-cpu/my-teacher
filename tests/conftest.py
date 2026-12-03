import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("MONGO_URL", "mongodb://127.0.0.1:27017/?serverSelectionTimeoutMS=500")
os.environ.setdefault("DB_NAME", "my_teacher_tests")
os.environ.setdefault("JWT_SECRET", "test-only-secret-for-local-test-signing")
os.environ.setdefault("EMERGENT_LLM_KEY", "test-only-disabled")
