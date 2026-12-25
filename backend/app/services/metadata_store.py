import json
from typing import Any, Dict, List, Optional
from app.config import DEFAULT_SETTINGS, METADATA_PATH


def _default_state() -> Dict[str, Any]:
    return {
        "documents": [],
        "settings": dict(DEFAULT_SETTINGS),
        "stats": {"totalQuestions": 0},
        "recentRetrievals": [],
    }


def load_state() -> Dict[str, Any]:
    if not METADATA_PATH.exists():
        return _default_state()
    try:
        data = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
        return {
            "documents": data.get("documents", []),
            "settings": {**DEFAULT_SETTINGS, **data.get("settings", {})},
            "stats": {"totalQuestions": data.get("stats", {}).get("totalQuestions", 0)},
            "recentRetrievals": data.get("recentRetrievals", [])[:20],
        }
    except Exception:
        return _default_state()


def save_state(state: Dict[str, Any]) -> None:
    METADATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = METADATA_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
    tmp.replace(METADATA_PATH)


def find_document(state: Dict[str, Any], document_id: str) -> Optional[Dict[str, Any]]:
    for doc in state["documents"]:
        if doc["id"] == document_id:
            return doc
    return None
