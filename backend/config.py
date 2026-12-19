import os
from pathlib import Path
from dotenv import load_dotenv

root_dir = Path(__file__).resolve().parent.parent
load_dotenv(root_dir / ".env.local")
load_dotenv(root_dir / ".env")
load_dotenv(Path(__file__).resolve().parent / ".env")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "").strip()
SUPABASE_URL = (os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").strip()
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
STORAGE_BUCKET = os.getenv("SUPABASE_STORAGE_BUCKET", "research-docs")

CHUNK_SIZE = 800
CHUNK_OVERLAP = 100
EMBEDDING_DIM = 3072

LOCAL_DATA_DIR = Path(__file__).resolve().parent / "local_data"
LOCAL_FILES_DIR = LOCAL_DATA_DIR / "files"
LOCAL_STORE_PATH = LOCAL_DATA_DIR / "store.json"

def is_valid_key(value: str) -> bool:
    if not value:
        return False
    lowered = value.lower()
    if "your_" in lowered or "here" in lowered or "placeholder" in lowered:
        return False
    return True
