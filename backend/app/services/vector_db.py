from typing import Any, Dict, List, Optional
import chromadb
from app.config import CHROMA_PERSIST_DIR

COLLECTION_NAME = "docuchat_chunks"

_client = chromadb.PersistentClient(path=str(CHROMA_PERSIST_DIR))
_collection = _client.get_or_create_collection(
    name=COLLECTION_NAME,
    metadata={"hnsw:space": "cosine"},
)


def upsert_document_chunks(
    document_id: str,
    document_name: str,
    chunks: List[Dict[str, Any]],
    embeddings: List[List[float]],
    embedding_model: str,
    created_at: str,
) -> int:
    # Remove any prior records for this document ID to prevent duplicates on re-processing
    delete_document_vectors(document_id)

    ids = [f"{document_id}-chunk-{c['chunkIndex']}" for c in chunks]
    documents = [c["text"] for c in chunks]
    metadatas = [
        {
            "documentId": document_id,
            "documentName": document_name,
            "pageNumber": c["pageNumber"] if c["pageNumber"] is not None else -1,
            "chunkIndex": c["chunkIndex"],
            "charCount": c["charCount"],
            "embeddingModel": embedding_model,
            "createdAt": created_at,
        }
        for c in chunks
    ]

    _collection.add(
        ids=ids,
        embeddings=embeddings,
        documents=documents,
        metadatas=metadatas,
    )
    return len(ids)


def delete_document_vectors(document_id: str) -> int:
    existing = _collection.get(where={"documentId": document_id}, include=[])
    count = len(existing.get("ids", []))
    if count > 0:
        _collection.delete(where={"documentId": document_id})
    return count


def get_chunks_by_document(document_id: str) -> List[Dict[str, Any]]:
    res = _collection.get(where={"documentId": document_id}, include=["documents", "metadatas"])
    items: List[Dict[str, Any]] = []
    for idx, chunk_id in enumerate(res.get("ids", [])):
        meta = res["metadatas"][idx]
        items.append(
            {
                "id": chunk_id,
                "documentId": meta["documentId"],
                "documentName": meta["documentName"],
                "pageNumber": None if meta["pageNumber"] == -1 else meta["pageNumber"],
                "chunkIndex": meta["chunkIndex"],
                "text": res["documents"][idx],
                "charCount": meta["charCount"],
                "embeddingModel": meta.get("embeddingModel"),
                "createdAt": meta.get("createdAt"),
            }
        )
    items.sort(key=lambda c: c["chunkIndex"])
    return items


def count_chunks() -> int:
    return _collection.count()


def count_indexed_documents() -> int:
    res = _collection.get(include=["metadatas"])
    return len({m["documentId"] for m in res.get("metadatas", []) if m})


def query_similar_chunks(
    query_embedding: List[float],
    top_k: int,
    similarity_threshold: float,
    document_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    total = _collection.count()
    if total == 0:
        return {"allCandidates": [], "matchedChunks": [], "totalSearched": 0}

    where = {"documentId": {"$in": document_ids}} if document_ids else None
    if where:
        filtered = _collection.get(where=where, include=[])
        total_searched = len(filtered.get("ids", []))
    else:
        total_searched = total

    if total_searched == 0:
        return {"allCandidates": [], "matchedChunks": [], "totalSearched": 0}

    n_results = min(top_k, total_searched)
    res = _collection.query(
        query_embeddings=[query_embedding],
        n_results=n_results,
        where=where,
        include=["documents", "metadatas", "distances"],
    )

    candidates: List[Dict[str, Any]] = []
    ids = res.get("ids", [[]])[0]
    docs = res.get("documents", [[]])[0]
    metas = res.get("metadatas", [[]])[0]
    distances = res.get("distances", [[]])[0]

    for idx, chunk_id in enumerate(ids):
        # ChromaDB cosine distance = 1 - cosine_similarity
        similarity = round(max(-1.0, min(1.0, 1.0 - float(distances[idx]))), 4)
        meta = metas[idx]
        candidates.append(
            {
                "id": chunk_id,
                "documentId": meta["documentId"],
                "documentName": meta["documentName"],
                "pageNumber": None if meta["pageNumber"] == -1 else meta["pageNumber"],
                "chunkIndex": meta["chunkIndex"],
                "text": docs[idx],
                "similarity": similarity,
                "aboveThreshold": similarity >= similarity_threshold,
            }
        )

    matched = [c for c in candidates if c["aboveThreshold"]]
    return {
        "allCandidates": candidates,
        "matchedChunks": matched,
        "totalSearched": total_searched,
    }
