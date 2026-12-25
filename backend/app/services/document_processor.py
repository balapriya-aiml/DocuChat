import re
from pathlib import Path
from typing import Any, Dict, List, Optional
import fitz  # PyMuPDF
from docx import Document as DocxDocument


def clean_text(raw: str) -> str:
    text = raw.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t\f\v]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pages(file_path: Path, extension: str) -> Dict[str, Any]:
    if not file_path.exists() or file_path.stat().st_size == 0:
        raise ValueError("The uploaded file is empty.")

    if extension == ".txt":
        raw = file_path.read_text(encoding="utf-8", errors="ignore")
        cleaned = clean_text(raw)
        if not cleaned:
            raise ValueError("The text file contains no readable content.")
        return {
            "pages": [{"pageNumber": 1, "text": cleaned}],
            "pageCount": 1,
            "totalChars": len(cleaned),
        }

    if extension == ".docx":
        doc = DocxDocument(str(file_path))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                if row_text:
                    parts.append(row_text)
        cleaned = clean_text("\n\n".join(parts))
        if not cleaned:
            raise ValueError("No readable text could be extracted from this DOCX file.")
        return {
            "pages": [{"pageNumber": None, "text": cleaned}],
            "pageCount": None,
            "totalChars": len(cleaned),
        }

    if extension == ".pdf":
        pages: List[Dict[str, Any]] = []
        total_chars = 0
        with fitz.open(str(file_path)) as pdf:
            page_count = pdf.page_count
            for idx in range(page_count):
                page = pdf.load_page(idx)
                cleaned = clean_text(page.get_text("text"))
                if cleaned:
                    pages.append({"pageNumber": idx + 1, "text": cleaned})
                    total_chars += len(cleaned)
        if not pages:
            raise ValueError("No selectable text found in this PDF.")
        return {
            "pages": pages,
            "pageCount": page_count,
            "totalChars": total_chars,
        }

    raise ValueError(f"Unsupported file extension: {extension}")


def chunk_pages(
    pages: List[Dict[str, Any]], chunk_size: int = 800, chunk_overlap: int = 150
) -> List[Dict[str, Any]]:
    safe_size = max(200, min(4000, int(chunk_size)))
    safe_overlap = max(0, min(int(safe_size * 0.6), int(chunk_overlap)))
    chunks: List[Dict[str, Any]] = []
    global_idx = 0

    for page in pages:
        text: str = page["text"]
        page_num: Optional[int] = page["pageNumber"]
        if len(text) <= safe_size:
            chunks.append(
                {
                    "chunkIndex": global_idx,
                    "pageNumber": page_num,
                    "text": text,
                    "charCount": len(text),
                }
            )
            global_idx += 1
            continue

        start = 0
        while start < len(text):
            end = min(len(text), start + safe_size)
            if end < len(text):
                window_start = max(start + int(safe_size * 0.6), start + 1)
                window = text[window_start:end]
                for sep in ("\n\n", ". ", "? ", "! ", "\n", " "):
                    pos = window.rfind(sep)
                    if pos > 0:
                        end = window_start + pos + len(sep)
                        break

            chunk_text = text[start:end].strip()
            if chunk_text:
                chunks.append(
                    {
                        "chunkIndex": global_idx,
                        "pageNumber": page_num,
                        "text": chunk_text,
                        "charCount": len(chunk_text),
                    }
                )
                global_idx += 1

            if end >= len(text):
                break
            next_start = max(start + 1, end - safe_overlap)
            if next_start > 0 and next_start < end and not text[next_start - 1].isspace():
                tail = text[next_start:end]
                space_idx = next((i for i, ch in enumerate(tail) if ch.isspace()), -1)
                if space_idx > 0 and next_start + space_idx + 1 < end:
                    next_start = next_start + space_idx + 1
            start = next_start

    return chunks
