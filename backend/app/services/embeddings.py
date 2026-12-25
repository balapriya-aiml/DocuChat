import re
import time
from typing import Callable, List, TypeVar
from google import genai
from google.genai import types
from app.config import EMBEDDING_MODEL, GEMINI_API_KEY

T = TypeVar("T")

EMBEDDING_TIMEOUT_MS = 30_000
GENERATION_TIMEOUT_MS = 60_000


def get_client(timeout_ms: int = GENERATION_TIMEOUT_MS) -> genai.Client:
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY environment variable is not configured.")
    return genai.Client(
        api_key=GEMINI_API_KEY,
        http_options=types.HttpOptions(timeout=timeout_ms),
    )


def format_gemini_error(exc: Exception) -> str:
    raw = str(exc)
    if re.search(r"timed? ?out|timeout|deadline", raw, re.IGNORECASE):
        return "The request to the Gemini API timed out. Please try again."
    if re.search(r"API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b403\b", raw, re.IGNORECASE):
        return "Gemini API authentication failed. Please check GEMINI_API_KEY."
    if re.search(r"RESOURCE_EXHAUSTED|\b429\b|quota", raw, re.IGNORECASE):
        return "Gemini API rate limit or quota exceeded. Please wait and try again."
    if re.search(r"NOT_FOUND|\b404\b", raw, re.IGNORECASE):
        return f"Requested Gemini model was not found ({raw})."
    return raw or "An unexpected Gemini API error occurred."


def get_gemini_http_status(exc: Exception) -> int:
    raw = str(exc)
    if re.search(r"timed? ?out|timeout|deadline", raw, re.IGNORECASE):
        return 504
    if re.search(r"RESOURCE_EXHAUSTED|\b429\b|quota", raw, re.IGNORECASE):
        return 429
    if re.search(r"API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b403\b|not configured|NOT_FOUND|\b404\b", raw, re.IGNORECASE):
        return 502
    return 500


def with_retry(fn: Callable[[], T], max_attempts: int = 3) -> T:
    last_exc: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            return fn()
        except Exception as exc:
            last_exc = exc
            raw = str(exc)
            is_timeout = bool(re.search(r"timed? ?out|timeout|deadline", raw, re.IGNORECASE))
            is_retryable = (not is_timeout) and bool(
                re.search(r"\b429\b|RESOURCE_EXHAUSTED|\b503\b|\b500\b|UNAVAILABLE", raw, re.IGNORECASE)
            )
            if not is_retryable or attempt >= max_attempts:
                raise
            time.sleep(0.6 * (2 ** (attempt - 1)))
    assert last_exc is not None
    raise last_exc


def generate_embeddings(texts: List[str]) -> List[List[float]]:
    if not texts:
        return []
    client = get_client(timeout_ms=EMBEDDING_TIMEOUT_MS)
    vectors: List[List[float]] = []

    for text in texts:
        response = with_retry(
            lambda t=text: client.models.embed_content(
                model=EMBEDDING_MODEL,
                contents=t,
            )
        )
        if not response.embeddings or not response.embeddings[0].values:
            raise RuntimeError("Received an empty embedding vector from Gemini.")
        vectors.append(list(response.embeddings[0].values))

    return vectors


def generate_query_embedding(query: str) -> List[float]:
    return generate_embeddings([query])[0]
