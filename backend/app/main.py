import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.config import (
    ALLOWED_EXTENSIONS,
    ALLOWED_MODELS,
    EMBEDDING_MODEL,
    GEMINI_API_KEY,
    MAX_UPLOAD_BYTES,
    MAX_UPLOAD_MB,
    UPLOAD_DIR,
)
from app.services.embeddings import format_gemini_error, get_gemini_http_status
from app.services.metadata_store import find_document, load_state, save_state
from app.services.rag_pipeline import answer_question, process_document, retrieve_chunks
from app.services.vector_db import (
    count_chunks,
    count_indexed_documents,
    delete_document_vectors,
    get_chunks_by_document,
)

app = FastAPI(title="DocuChat API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_ORIGIN", "http://localhost:5173"), "http://localhost:3000"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)


class SettingsUpdate(BaseModel):
    chunkSize: Optional[int] = Field(default=None, ge=200, le=4000)
    chunkOverlap: Optional[int] = Field(default=None, ge=0, le=1500)
    topK: Optional[int] = Field(default=None, ge=1, le=15)
    similarityThreshold: Optional[float] = Field(default=None, ge=0.0, le=0.95)
    model: Optional[str] = None


class ChatMessageInput(BaseModel):
    role: str
    content: str


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    history: Optional[List[ChatMessageInput]] = None
    documentIds: Optional[List[str]] = None
    topK: Optional[int] = Field(default=None, ge=1, le=15)
    similarityThreshold: Optional[float] = Field(default=None, ge=0.0, le=0.95)


class RetrieveRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1000)
    documentIds: Optional[List[str]] = None
    topK: Optional[int] = Field(default=None, ge=1, le=15)
    similarityThreshold: Optional[float] = Field(default=None, ge=0.0, le=0.95)


def _sanitize_name(filename: str) -> str:
    base = Path(filename or "document.txt").name
    cleaned = re.sub(r"[^\w.\- ()]", "_", base).strip()
    return cleaned[:180] or "document.txt"


@app.get("/api/health")
def health():
    state = load_state()
    docs = state["documents"]
    return {
        "status": "ok",
        "runtime": "fastapi-chromadb",
        "geminiConfigured": bool(GEMINI_API_KEY),
        "embeddingModel": EMBEDDING_MODEL,
        "totalDocuments": len(docs),
        "processedDocuments": sum(1 for d in docs if d["status"] == "processed"),
        "indexedDocuments": count_indexed_documents(),
        "totalChunks": count_chunks(),
        "totalQuestions": state["stats"]["totalQuestions"],
        "maxUploadMb": MAX_UPLOAD_MB,
    }


@app.get("/api/documents")
def list_documents():
    state = load_state()
    docs = sorted(state["documents"], key=lambda d: d["uploadedAt"], reverse=True)
    return {
        "documents": docs,
        "summary": {
            "totalDocuments": len(docs),
            "processedDocuments": sum(1 for d in docs if d["status"] == "processed"),
            "indexedDocuments": count_indexed_documents(),
            "totalChunks": count_chunks(),
            "totalQuestions": state["stats"]["totalQuestions"],
        },
    }


@app.post("/api/documents/upload", status_code=201)
async def upload_documents(
    files: List[UploadFile] = File(...),
    autoProcess: str = Form("true"),
):
    created = []
    errors = []
    state = load_state()

    for up in files:
        safe_name = _sanitize_name(up.filename or "document.txt")
        ext = Path(safe_name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            errors.append({"filename": safe_name, "error": "Unsupported file type. Use PDF, DOCX, or TXT."})
            continue

        content = await up.read()
        if len(content) == 0:
            errors.append({"filename": safe_name, "error": "The uploaded file is empty (0 bytes)."})
            continue
        if len(content) > MAX_UPLOAD_BYTES:
            errors.append({"filename": safe_name, "error": f"File exceeds {MAX_UPLOAD_MB} MB limit."})
            continue

        doc_id = str(uuid.uuid4())
        stored_name = f"{doc_id}{ext}"
        dest = (UPLOAD_DIR / stored_name).resolve()
        dest.write_bytes(content)

        record = {
            "id": doc_id,
            "originalName": safe_name,
            "storedName": stored_name,
            "extension": ext,
            "mimeType": up.content_type or "application/octet-stream",
            "sizeBytes": len(content),
            "pageCount": None,
            "chunkCount": 0,
            "charCount": 0,
            "status": "uploaded",
            "errorMessage": None,
            "uploadedAt": datetime.now(timezone.utc).isoformat(),
            "processedAt": None,
            "embeddingModel": None,
        }
        state["documents"].append(record)
        save_state(state)

        if autoProcess.lower() != "false":
            try:
                processed = process_document(doc_id)
                created.append(processed)
                state = load_state()
            except Exception as exc:
                state = load_state()
                created.append(find_document(state, doc_id) or record)
                errors.append({"filename": safe_name, "error": str(exc)})
        else:
            created.append(record)

    if not created and errors:
        raise HTTPException(status_code=400, detail=errors[0]["error"])
    return {"documents": created, "errors": errors}


@app.post("/api/documents/{document_id}/process")
def process_document_endpoint(document_id: str):
    try:
        updated = process_document(document_id)
        return {"document": updated}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=get_gemini_http_status(exc), detail=format_gemini_error(exc))


@app.get("/api/documents/{document_id}/chunks")
def document_chunks_endpoint(document_id: str):
    state = load_state()
    doc = find_document(state, document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    chunks = get_chunks_by_document(document_id)
    return {"document": doc, "chunks": chunks, "totalChunks": len(chunks)}


@app.delete("/api/documents/{document_id}")
def delete_document_endpoint(document_id: str):
    state = load_state()
    doc = find_document(state, document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    vectors_removed = delete_document_vectors(document_id)
    target = (UPLOAD_DIR / doc["storedName"]).resolve()
    if str(target).startswith(str(UPLOAD_DIR.resolve()) + "/") and target.exists():
        target.unlink()

    state["documents"] = [d for d in state["documents"] if d["id"] != document_id]
    save_state(state)
    return {
        "deletedId": document_id,
        "vectorsRemoved": vectors_removed,
        "totalChunks": count_chunks(),
    }


@app.post("/api/ask")
def ask_endpoint(payload: AskRequest):
    try:
        history = [m.model_dump() for m in payload.history] if payload.history else []
        return answer_question(
            question=payload.question,
            history=history,
            document_ids=payload.documentIds,
            top_k=payload.topK,
            similarity_threshold=payload.similarityThreshold,
        )
    except Exception as exc:
        raise HTTPException(status_code=get_gemini_http_status(exc), detail=format_gemini_error(exc))


@app.post("/api/retrieve")
def retrieve_endpoint(payload: RetrieveRequest):
    try:
        return retrieve_chunks(
            query=payload.query,
            top_k=payload.topK,
            similarity_threshold=payload.similarityThreshold,
            document_ids=payload.documentIds,
            log_retrieval=True,
        )
    except Exception as exc:
        raise HTTPException(status_code=get_gemini_http_status(exc), detail=format_gemini_error(exc))


@app.get("/api/retrievals")
def retrievals_endpoint():
    state = load_state()
    return {
        "retrievals": state["recentRetrievals"],
        "totalChunks": count_chunks(),
        "indexedDocuments": count_indexed_documents(),
        "embeddingModel": EMBEDDING_MODEL,
    }


@app.get("/api/settings")
def get_settings():
    state = load_state()
    return {
        "settings": state["settings"],
        "availableModels": ALLOWED_MODELS,
        "embeddingModel": EMBEDDING_MODEL,
    }


@app.put("/api/settings")
def update_settings(payload: SettingsUpdate):
    state = load_state()
    current = dict(state["settings"])
    updates = payload.model_dump(exclude_none=True)

    if "model" in updates and updates["model"] not in {m["id"] for m in ALLOWED_MODELS}:
        raise HTTPException(status_code=400, detail="Unsupported Gemini model.")

    next_size = updates.get("chunkSize", current["chunkSize"])
    next_overlap = updates.get("chunkOverlap", current["chunkOverlap"])
    if next_overlap >= next_size:
        raise HTTPException(status_code=400, detail="Chunk overlap must be smaller than chunk size.")

    current.update(updates)
    state["settings"] = current
    save_state(state)
    return {
        "settings": current,
        "availableModels": ALLOWED_MODELS,
        "embeddingModel": EMBEDDING_MODEL,
    }
