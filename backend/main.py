from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel
from agent import run_research_agent
from config import CHUNK_SIZE, EMBEDDING_DIM, GEMINI_API_KEY, TAVILY_API_KEY, is_valid_key
from embeddings import embed_texts
from pdf_processor import chunk_pages, extract_pages_from_pdf, extract_pages_from_text
from storage import (
    delete_document,
    get_document_file,
    get_storage_mode,
    list_documents,
    list_reports,
    save_document,
    save_report,
)

app = FastAPI(title="RetrievalResearchCopilot API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ResearchRequest(BaseModel):
    query: str
    document_ids: list[str] = []
    use_web_fallback: bool = True

@app.get("/health")
def health():
    return {
        "status": "ok",
        "storage_mode": get_storage_mode(),
        "embedding_dim": EMBEDDING_DIM,
        "chunk_size": CHUNK_SIZE,
        "gemini_configured": is_valid_key(GEMINI_API_KEY),
        "tavily_configured": is_valid_key(TAVILY_API_KEY),
    }

@app.get("/api/documents")
def get_documents():
    return {"documents": list_documents()}

@app.post("/api/documents/upload")
async def upload_document(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file")

    lower_name = file.filename.lower()
    if lower_name.endswith(".pdf"):
        pages = extract_pages_from_pdf(raw)
    elif lower_name.endswith((".txt", ".md")):
        pages = extract_pages_from_text(raw)
    else:
        raise HTTPException(status_code=400, detail="Only PDF, TXT, and MD files are supported")

    chunks = chunk_pages(pages)
    if not chunks:
        raise HTTPException(status_code=400, detail="No extractable text found in document")

    vectors = embed_texts([c["content"] for c in chunks])
    title = file.filename.rsplit(".", 1)[0]
    doc = save_document(
        title=title,
        file_name=file.filename,
        file_bytes=raw,
        page_count=len(pages),
        chunks=chunks,
        embeddings=vectors,
    )
    return {"document": doc}

@app.get("/api/documents/{doc_id}/file")
def download_document_file(doc_id: str):
    result = get_document_file(doc_id)
    if not result:
        raise HTTPException(status_code=404, detail="Document not found")
    raw, file_name = result
    media_type = "application/pdf" if file_name.lower().endswith(".pdf") else "text/plain; charset=utf-8"
    return Response(
        content=raw,
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{file_name}"'},
    )

@app.delete("/api/documents/{doc_id}")
def remove_document(doc_id: str):
    deleted = delete_document(doc_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"deleted": True, "id": doc_id}

@app.post("/api/research")
def execute_research(payload: ResearchRequest):
    query = payload.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query cannot be empty")
    result = run_research_agent(
        query=query,
        document_ids=payload.document_ids,
        use_web_fallback=payload.use_web_fallback,
    )
    saved = save_report(
        query=result["query"],
        report_markdown=result["report_markdown"],
        citations=result["citations"],
        agent_trace=result["agent_trace"],
    )
    return saved

@app.get("/api/reports")
def get_reports():
    return {"reports": list_reports()}
