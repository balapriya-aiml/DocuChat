import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(DATA_DIR / "uploads")))
CHROMA_PERSIST_DIR = Path(os.getenv("CHROMA_PERSIST_DIR", str(BASE_DIR / "backend" / "chroma_db")))
METADATA_PATH = DATA_DIR / "py_metadata.json"

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "gemini-embedding-2")
DEFAULT_GEMINI_MODEL = os.getenv("DEFAULT_GEMINI_MODEL", "gemini-helium")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "15"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}

ALLOWED_MODELS = [
    {
        "id": "gemini-helium",
        "label": "Gemini Helium (Default)",
        "description": "Balanced speed and grounded reasoning for document Q&A.",
    },
    {
        "id": "gemini-3.5-flash-lite",
        "label": "Gemini 3.5 Flash-Lite",
        "description": "Fastest lightweight model for quick factual lookups.",
    },
]

INSUFFICIENT_INFO_MESSAGE = (
    "I couldn't find sufficient information about this in your uploaded documents."
)

DEFAULT_SETTINGS = {
    "chunkSize": 800,
    "chunkOverlap": 150,
    "topK": 4,
    "similarityThreshold": 0.55,
    "model": DEFAULT_GEMINI_MODEL,
}

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
CHROMA_PERSIST_DIR.mkdir(parents=True, exist_ok=True)
