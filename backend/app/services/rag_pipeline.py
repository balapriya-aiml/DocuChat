import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from google.genai import types
from app.config import (
    ALLOWED_MODELS,
    DEFAULT_GEMINI_MODEL,
    EMBEDDING_MODEL,
    INSUFFICIENT_INFO_MESSAGE,
    UPLOAD_DIR,
)
from app.services.document_processor import chunk_pages, extract_pages
from app.services.embeddings import (
    GENERATION_TIMEOUT_MS,
    generate_embeddings,
    generate_query_embedding,
    get_client,
    with_retry,
)
from app.services.metadata_store import find_document, load_state, save_state
from app.services.vector_db import (
    count_chunks,
    query_similar_chunks,
    upsert_document_chunks,
)

ALLOWED_MODEL_IDS = {m["id"] for m in ALLOWED_MODELS}


def _build_contextual_search_query(question: str, history: Optional[List[Dict[str, str]]]) -> str:
    trimmed = question.strip()
    if not history or len(trimmed.split()) > 12:
        return trimmed
    if not re.search(r"\b(it|its|they|them|their|this|that|these|those|he|she|more|above|elaborate|explain|summarize)\b", trimmed, re.IGNORECASE):
        return trimmed
    for turn in reversed(history):
        if turn.get("role") == "user" and turn.get("content"):
            return f"{turn['content']} — Follow-up: {trimmed}"
    return trimmed


def process_document(document_id: str) -> Dict[str, Any]:
    state = load_state()
    doc = find_document(state, document_id)
    if not doc:
        raise FileNotFoundError("Document not found.")

    file_path = (UPLOAD_DIR / doc["storedName"]).resolve()
    if not str(file_path).startswith(str(UPLOAD_DIR.resolve()) + "/"):
        raise ValueError("Invalid document path.")
    if not file_path.exists():
        raise FileNotFoundError("Uploaded file is missing from disk.")

    doc["status"] = "processing"
    doc["errorMessage"] = None
    save_state(state)

    try:
        settings = state["settings"]
        extracted = extract_pages(file_path, doc["extension"])
        chunks = chunk_pages(
            extracted["pages"], settings["chunkSize"], settings["chunkOverlap"]
        )
        if not chunks:
            raise ValueError("No chunks were generated from this document.")

        embeddings = generate_embeddings([c["text"] for c in chunks])
        now = datetime.now(timezone.utc).isoformat()
        upsert_document_chunks(
            document_id=document_id,
            document_name=doc["originalName"],
            chunks=chunks,
            embeddings=embeddings,
            embedding_model=EMBEDDING_MODEL,
            created_at=now,
        )

        doc.update(
            {
                "status": "processed",
                "pageCount": extracted["pageCount"],
                "chunkCount": len(chunks),
                "charCount": extracted["totalChars"],
                "processedAt": now,
                "embeddingModel": EMBEDDING_MODEL,
                "errorMessage": None,
            }
        )
        save_state(state)
        return doc
    except Exception as exc:
        doc["status"] = "error"
        doc["errorMessage"] = str(exc)
        save_state(state)
        raise


def retrieve_chunks(
    query: str,
    top_k: Optional[int] = None,
    similarity_threshold: Optional[float] = None,
    document_ids: Optional[List[str]] = None,
    log_retrieval: bool = True,
) -> Dict[str, Any]:
    state = load_state()
    settings = state["settings"]
    k = top_k if top_k is not None else settings["topK"]
    threshold = (
        similarity_threshold
        if similarity_threshold is not None
        else settings["similarityThreshold"]
    )
    doc_filter = [d for d in (document_ids or []) if d]

    if count_chunks() == 0:
        return {
            "query": query,
            "topK": k,
            "similarityThreshold": threshold,
            "totalSearched": 0,
            "allCandidates": [],
            "matchedChunks": [],
        }

    query_embedding = generate_query_embedding(query)
    result = query_similar_chunks(
        query_embedding=query_embedding,
        top_k=k,
        similarity_threshold=threshold,
        document_ids=doc_filter or None,
    )

    if log_retrieval:
        entry = {
            "id": str(uuid.uuid4()),
            "query": query,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "topK": k,
            "similarityThreshold": threshold,
            "documentFilter": doc_filter,
            "totalIndexedChunks": result["totalSearched"],
            "matchedCount": len(result["matchedChunks"]),
            "chunks": result["allCandidates"],
        }
        state["recentRetrievals"].insert(0, entry)
        state["recentRetrievals"] = state["recentRetrievals"][:20]
        save_state(state)

    return {
        "query": query,
        "topK": k,
        "similarityThreshold": threshold,
        **result,
    }


def answer_question(
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
    document_ids: Optional[List[str]] = None,
    top_k: Optional[int] = None,
    similarity_threshold: Optional[float] = None,
) -> Dict[str, Any]:
    trimmed_history = (history or [])[-6:]
    search_query = _build_contextual_search_query(question, trimmed_history)

    retrieval = retrieve_chunks(
        query=search_query,
        top_k=top_k,
        similarity_threshold=similarity_threshold,
        document_ids=document_ids,
        log_retrieval=True,
    )

    state = load_state()
    settings = state["settings"]
    state["stats"]["totalQuestions"] = state["stats"].get("totalQuestions", 0) + 1
    total_questions = state["stats"]["totalQuestions"]
    save_state(state)

    configured_model = settings.get("model", DEFAULT_GEMINI_MODEL)
    model_name = configured_model if configured_model in ALLOWED_MODEL_IDS else DEFAULT_GEMINI_MODEL

    matched = retrieval["matchedChunks"]
    if not matched:
        return {
            "answer": INSUFFICIENT_INFO_MESSAGE,
            "insufficientInfo": True,
            "sources": [],
            "candidates": retrieval["allCandidates"],
            "searchQuery": search_query,
            "modelUsed": model_name,
            "totalQuestions": total_questions,
            "topK": retrieval["topK"],
            "similarityThreshold": retrieval["similarityThreshold"],
        }

    context_blocks = []
    for idx, chunk in enumerate(matched, start=1):
        loc = (
            f"Page {chunk['pageNumber']}"
            if chunk["pageNumber"] is not None
            else f"Chunk {chunk['chunkIndex'] + 1}"
        )
        context_blocks.append(
            f"[Passage {idx} | Document: {chunk['documentName']} | {loc} | Similarity: {chunk['similarity']:.3f}]\n{chunk['text']}"
        )

    history_text = ""
    if trimmed_history:
        lines = [
            f"{'User' if turn.get('role') == 'user' else 'Assistant'}: {turn.get('content', '')}"
            for turn in trimmed_history
        ]
        history_text = "\nRecent conversation (for reference only):\n" + "\n".join(lines) + "\n"

    system_instruction = (
        "You are DocuChat, a strict Retrieval-Augmented Generation assistant.\n"
        "Answer ONLY using facts explicitly present in the Retrieved Document Context.\n"
        f'If the context does not contain enough information, respond with EXACTLY: "{INSUFFICIENT_INFO_MESSAGE}"\n'
        "Cite sources inline as (Source: filename, Page N)."
    )

    prompt = (
        f"{history_text}\nRetrieved Document Context:\n"
        + "\n\n---\n\n".join(context_blocks)
        + f"\n\nUser Question:\n{question}\n"
    )

    client = get_client(timeout_ms=GENERATION_TIMEOUT_MS)
    response = with_retry(
        lambda: client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(system_instruction=system_instruction),
        )
    )
    answer = (response.text or "").strip() or INSUFFICIENT_INFO_MESSAGE
    lower = answer.lower()
    insufficient = lower == INSUFFICIENT_INFO_MESSAGE.lower() or (
        len(answer) <= 220
        and (
            "couldn't find sufficient information about this in your uploaded documents" in lower
            or "could not find sufficient information about this in your uploaded documents" in lower
        )
    )

    return {
        "answer": INSUFFICIENT_INFO_MESSAGE if insufficient else answer,
        "insufficientInfo": insufficient,
        "sources": [] if insufficient else matched,
        "candidates": retrieval["allCandidates"],
        "searchQuery": search_query,
        "modelUsed": model_name,
        "totalQuestions": total_questions,
        "topK": retrieval["topK"],
        "similarityThreshold": retrieval["similarityThreshold"],
    }
