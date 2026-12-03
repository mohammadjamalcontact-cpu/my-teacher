import importlib.util
import os
import sys
import types
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("MONGO_URL", "mongodb://127.0.0.1:27017/?serverSelectionTimeoutMS=500")
os.environ.setdefault("DB_NAME", "my_teacher_tests")
os.environ.setdefault("JWT_SECRET", "test-only-secret-for-local-test-signing")
os.environ.setdefault("EMERGENT_LLM_KEY", "test-only-disabled")

if importlib.util.find_spec("emergentintegrations") is None:
    root = types.ModuleType("emergentintegrations")
    root.__path__ = []
    llm = types.ModuleType("emergentintegrations.llm")
    llm.__path__ = []
    chat = types.ModuleType("emergentintegrations.llm.chat")
    openai = types.ModuleType("emergentintegrations.llm.openai")

    class LlmChat:
        pass

    class StreamDone:
        pass

    class TextDelta:
        def __init__(self, content):
            self.content = content

    class UserMessage:
        def __init__(self, text):
            self.text = text

    class OpenAISpeechToText:
        pass

    chat.LlmChat = LlmChat
    chat.StreamDone = StreamDone
    chat.TextDelta = TextDelta
    chat.UserMessage = UserMessage
    openai.OpenAISpeechToText = OpenAISpeechToText
    sys.modules.update(
        {
            "emergentintegrations": root,
            "emergentintegrations.llm": llm,
            "emergentintegrations.llm.chat": chat,
            "emergentintegrations.llm.openai": openai,
        }
    )
