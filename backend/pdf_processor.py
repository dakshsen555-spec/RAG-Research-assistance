import io
from pypdf import PdfReader
from config import CHUNK_SIZE, CHUNK_OVERLAP

def extract_pages_from_pdf(file_bytes: bytes) -> list[dict]:
    reader = PdfReader(io.BytesIO(file_bytes))
    pages = []
    for idx, page in enumerate(reader.pages):
        text = page.extract_text() or ""
        cleaned = " ".join(text.split())
        pages.append({"page_number": idx + 1, "text": cleaned})
    return pages

def extract_pages_from_text(file_bytes: bytes) -> list[dict]:
    text = file_bytes.decode("utf-8", errors="replace")
    cleaned = " ".join(text.split())
    return [{"page_number": 1, "text": cleaned}]

def chunk_pages(pages: list[dict], chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[dict]:
    chunks = []
    chunk_index = 0
    step = max(1, chunk_size - overlap)
    for page in pages:
        text = page["text"]
        if not text:
            continue
        start = 0
        while start < len(text):
            end = min(len(text), start + chunk_size)
            piece = text[start:end].strip()
            if piece:
                chunks.append({
                    "page_number": page["page_number"],
                    "chunk_index": chunk_index,
                    "content": piece,
                })
                chunk_index += 1
            if end >= len(text):
                break
            start += step
    return chunks
