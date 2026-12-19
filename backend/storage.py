import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
from supabase import create_client
from config import (
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    STORAGE_BUCKET,
    LOCAL_DATA_DIR,
    LOCAL_FILES_DIR,
    LOCAL_STORE_PATH,
    is_valid_key,
)

def _use_supabase() -> bool:
    return is_valid_key(SUPABASE_URL) and is_valid_key(SUPABASE_SERVICE_ROLE_KEY)

def _sb_client():
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

def _ensure_local_store() -> dict:
    LOCAL_DATA_DIR.mkdir(parents=True, exist_ok=True)
    LOCAL_FILES_DIR.mkdir(parents=True, exist_ok=True)
    if not LOCAL_STORE_PATH.exists():
        initial = {"documents": [], "chunks": [], "reports": []}
        LOCAL_STORE_PATH.write_text(json.dumps(initial), encoding="utf-8")
        return initial
    return json.loads(LOCAL_STORE_PATH.read_text(encoding="utf-8"))

def _save_local_store(data: dict) -> None:
    LOCAL_DATA_DIR.mkdir(parents=True, exist_ok=True)
    LOCAL_STORE_PATH.write_text(json.dumps(data), encoding="utf-8")

def get_storage_mode() -> str:
    return "supabase" if _use_supabase() else "local"

def list_documents() -> list[dict]:
    if _use_supabase():
        try:
            sb = _sb_client()
            res = sb.table("documents").select("*").order("created_at", desc=True).execute()
            return res.data or []
        except Exception:
            pass
    store = _ensure_local_store()
    docs = sorted(store["documents"], key=lambda d: d["created_at"], reverse=True)
    return docs

def save_document(
    title: str,
    file_name: str,
    file_bytes: bytes,
    page_count: int,
    chunks: list[dict],
    embeddings: list[list[float]],
) -> dict:
    doc_id = str(uuid.uuid4())
    storage_path = f"{doc_id}/{file_name}"
    created_at = datetime.now(timezone.utc).isoformat()
    doc_record = {
        "id": doc_id,
        "title": title,
        "file_name": file_name,
        "storage_path": storage_path,
        "page_count": page_count,
        "chunk_count": len(chunks),
        "file_size": len(file_bytes),
        "created_at": created_at,
    }

    if _use_supabase():
        try:
            sb = _sb_client()
            content_type = "application/pdf" if file_name.lower().endswith(".pdf") else "text/plain"
            sb.storage.from_(STORAGE_BUCKET).upload(
                storage_path,
                file_bytes,
                file_options={"content-type": content_type, "upsert": "true"},
            )
            sb.table("documents").insert(doc_record).execute()
            chunk_rows = []
            for ch, emb in zip(chunks, embeddings):
                chunk_rows.append({
                    "id": str(uuid.uuid4()),
                    "document_id": doc_id,
                    "page_number": ch["page_number"],
                    "chunk_index": ch["chunk_index"],
                    "content": ch["content"],
                    "embedding": emb,
                })
            for i in range(0, len(chunk_rows), 50):
                sb.table("document_chunks").insert(chunk_rows[i : i + 50]).execute()
            return doc_record
        except Exception:
            pass

    store = _ensure_local_store()
    local_file_path = LOCAL_FILES_DIR / f"{doc_id}_{file_name}"
    local_file_path.write_bytes(file_bytes)
    doc_record["storage_path"] = str(local_file_path)
    store["documents"].append(doc_record)
    for ch, emb in zip(chunks, embeddings):
        store["chunks"].append({
            "id": str(uuid.uuid4()),
            "document_id": doc_id,
            "document_title": title,
            "file_name": file_name,
            "page_number": ch["page_number"],
            "chunk_index": ch["chunk_index"],
            "content": ch["content"],
            "embedding": emb,
        })
    _save_local_store(store)
    return doc_record

def get_document_file(doc_id: str) -> tuple[bytes, str] | None:
    if _use_supabase():
        try:
            sb = _sb_client()
            res = sb.table("documents").select("file_name,storage_path").eq("id", doc_id).single().execute()
            if res.data:
                raw = sb.storage.from_(STORAGE_BUCKET).download(res.data["storage_path"])
                return raw, res.data["file_name"]
        except Exception:
            pass

    store = _ensure_local_store()
    for doc in store["documents"]:
        if doc["id"] == doc_id:
            path = Path(doc["storage_path"])
            if path.exists():
                return path.read_bytes(), doc["file_name"]
    return None

def delete_document(doc_id: str) -> bool:
    if _use_supabase():
        try:
            sb = _sb_client()
            res = sb.table("documents").select("storage_path").eq("id", doc_id).single().execute()
            if res.data:
                try:
                    sb.storage.from_(STORAGE_BUCKET).remove([res.data["storage_path"]])
                except Exception:
                    pass
                sb.table("documents").delete().eq("id", doc_id).execute()
                return True
        except Exception:
            pass

    store = _ensure_local_store()
    target = next((d for d in store["documents"] if d["id"] == doc_id), None)
    if not target:
        return False
    path = Path(target["storage_path"])
    if path.exists():
        path.unlink()
    store["documents"] = [d for d in store["documents"] if d["id"] != doc_id]
    store["chunks"] = [c for c in store["chunks"] if c["document_id"] != doc_id]
    _save_local_store(store)
    return True

def search_chunks(query_embedding: list[float], top_k: int = 6, document_ids: list[str] | None = None) -> list[dict]:
    if _use_supabase():
        try:
            sb = _sb_client()
            payload = {"query_embedding": query_embedding, "match_count": top_k}
            if document_ids:
                payload["filter_doc_ids"] = document_ids
            res = sb.rpc("match_document_chunks", payload).execute()
            return res.data or []
        except Exception:
            pass

    store = _ensure_local_store()
    candidates = store["chunks"]
    if document_ids:
        allowed = set(document_ids)
        candidates = [c for c in candidates if c["document_id"] in allowed]
    if not candidates:
        return []

    q_vec = np.array(query_embedding, dtype=np.float32)
    q_norm = np.linalg.norm(q_vec) or 1.0
    scored = []
    for ch in candidates:
        c_vec = np.array(ch["embedding"], dtype=np.float32)
        c_norm = np.linalg.norm(c_vec) or 1.0
        sim = float(np.dot(q_vec, c_vec) / (q_norm * c_norm))
        scored.append({
            "id": ch["id"],
            "document_id": ch["document_id"],
            "document_title": ch["document_title"],
            "file_name": ch["file_name"],
            "page_number": ch["page_number"],
            "chunk_index": ch["chunk_index"],
            "content": ch["content"],
            "similarity": sim,
        })
    scored.sort(key=lambda x: x["similarity"], reverse=True)
    return scored[:top_k]

def save_report(query: str, report_markdown: str, citations: list[dict], agent_trace: list[dict]) -> dict:
    report = {
        "id": str(uuid.uuid4()),
        "query": query,
        "report_markdown": report_markdown,
        "citations": citations,
        "agent_trace": agent_trace,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    if _use_supabase():
        try:
            sb = _sb_client()
            sb.table("research_reports").insert(report).execute()
            return report
        except Exception:
            pass
    store = _ensure_local_store()
    store["reports"].append(report)
    _save_local_store(store)
    return report

def list_reports() -> list[dict]:
    if _use_supabase():
        try:
            sb = _sb_client()
            res = sb.table("research_reports").select("*").order("created_at", desc=True).limit(20).execute()
            return res.data or []
        except Exception:
            pass
    store = _ensure_local_store()
    return sorted(store["reports"], key=lambda r: r["created_at"], reverse=True)[:20]
