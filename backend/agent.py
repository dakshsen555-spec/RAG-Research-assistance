import re
from typing import TypedDict
from google import genai
from langgraph.graph import StateGraph, END
from config import GEMINI_API_KEY, is_valid_key
from embeddings import embed_query
from storage import search_chunks
from web_tools import search_and_scrape

class ResearchState(TypedDict):
    query: str
    document_ids: list[str]
    use_web_fallback: bool
    retrieved_chunks: list[dict]
    web_results: list[dict]
    needs_web_search: bool
    agent_trace: list[dict]
    citations: list[dict]
    report_markdown: str

def _retrieve_local(state: ResearchState) -> dict:
    q_vec = embed_query(state["query"])
    doc_ids = state["document_ids"] or None
    chunks = search_chunks(q_vec, top_k=6, document_ids=doc_ids)
    trace = list(state.get("agent_trace", []))
    trace.append({
        "step": "retrieve_local",
        "status": "done",
        "detail": f"Retrieved {len(chunks)} semantic chunks (3072-dim, 800-char)",
    })
    return {"retrieved_chunks": chunks, "agent_trace": trace}

STOPWORDS = {
    "give", "research", "report", "about", "what", "how", "why", "explain",
    "summarize", "summary", "tell", "find", "the", "and", "for", "with",
    "from", "that", "this", "into", "are", "was", "were", "can", "could",
}

def _grade_evidence(state: ResearchState) -> dict:
    chunks = state.get("retrieved_chunks", [])
    raw_terms = set(re.findall(r"[a-z0-9]{3,}", state["query"].lower()))
    query_terms = raw_terms - STOPWORDS
    if not query_terms:
        query_terms = raw_terms
    needs_web = False

    if not chunks:
        needs_web = True
    else:
        top_sim = max(c.get("similarity", 0.0) for c in chunks)
        combined = " ".join(c.get("content", "").lower() for c in chunks[:4])
        overlap = sum(1 for t in query_terms if t in combined)
        coverage = overlap / max(1, len(query_terms))
        if top_sim < 0.45 or coverage < 0.4:
            needs_web = True

    trace = list(state.get("agent_trace", []))
    decision = "Triggering web search fallback" if (needs_web and state["use_web_fallback"]) else "Local context sufficient"
    trace.append({
        "step": "grade_evidence",
        "status": "done",
        "detail": decision,
    })
    return {"needs_web_search": needs_web, "agent_trace": trace}

def _route_after_grade(state: ResearchState) -> str:
    if state.get("needs_web_search") and state.get("use_web_fallback"):
        return "web_search_and_scrape"
    return "synthesize_report"

def _web_search_and_scrape(state: ResearchState) -> dict:
    results = search_and_scrape(state["query"], max_results=4)
    trace = list(state.get("agent_trace", []))
    trace.append({
        "step": "web_search_and_scrape",
        "status": "done",
        "detail": f"Collected {len(results)} web sources via Tavily/scraper",
    })
    return {"web_results": results, "agent_trace": trace}

def _build_citations(chunks: list[dict], web_results: list[dict]) -> list[dict]:
    citations = []
    idx = 1
    for ch in chunks:
        citations.append({
            "index": idx,
            "kind": "pdf",
            "document_id": ch["document_id"],
            "document_title": ch.get("document_title") or ch.get("file_name") or "Document",
            "file_name": ch.get("file_name") or "document.pdf",
            "page_number": ch.get("page_number", 1),
            "chunk_index": ch.get("chunk_index", 0),
            "similarity": round(float(ch.get("similarity", 0.0)), 4),
            "excerpt": ch.get("content", ""),
            "url": None,
        })
        idx += 1
    for wr in web_results:
        citations.append({
            "index": idx,
            "kind": "web",
            "document_id": None,
            "document_title": wr.get("title") or wr.get("url") or "Web Source",
            "file_name": None,
            "page_number": None,
            "chunk_index": None,
            "similarity": None,
            "excerpt": wr.get("content", ""),
            "url": wr.get("url"),
        })
        idx += 1
    return citations

def _fallback_report(query: str, citations: list[dict]) -> str:
    if not citations:
        return (
            f"## Research Report: {query}\n\n"
            "No matching document chunks or web results were found for this query. "
            "Upload a PDF in the left panel or enable web search fallback."
        )
    lines = [f"## Research Report: {query}", "", "### Executive Summary", ""]
    pdf_cites = [c for c in citations if c["kind"] == "pdf"]
    web_cites = [c for c in citations if c["kind"] == "web"]

    if pdf_cites:
        lines.append("### Document Findings")
        lines.append("")
        for c in pdf_cites[:4]:
            snippet = c["excerpt"][:360].strip()
            lines.append(f"- {snippet} [{c['index']}]")
        lines.append("")

    if web_cites:
        lines.append("### Web & Scraped Findings")
        lines.append("")
        for c in web_cites[:4]:
            snippet = c["excerpt"][:320].strip()
            lines.append(f"- **{c['document_title']}**: {snippet} [{c['index']}]")
        lines.append("")

    lines.append("### Conclusion")
    lines.append("")
    cite_refs = " ".join(f"[{c['index']}]" for c in citations[:5])
    lines.append(f"Synthesized from {len(pdf_cites)} local document chunks and {len(web_cites)} web sources {cite_refs}.")
    return "\n".join(lines)

def _synthesize_report(state: ResearchState) -> dict:
    chunks = state.get("retrieved_chunks", [])
    web_results = state.get("web_results", [])
    citations = _build_citations(chunks, web_results)

    report = ""
    if is_valid_key(GEMINI_API_KEY) and citations:
        context_blocks = []
        for c in citations:
            if c["kind"] == "pdf":
                header = f"[{c['index']}] PDF: {c['document_title']} (Page {c['page_number']})"
            else:
                header = f"[{c['index']}] WEB: {c['document_title']} ({c['url']})"
            context_blocks.append(f"{header}\n{c['excerpt']}")

        prompt = (
            "You are RetrievalResearchCopilot, an academic and technical research assistant.\n"
            f"Query: {state['query']}\n\n"
            "Write a clear, structured Markdown research report answering the query using ONLY the relevant numbered sources below.\n"
            "Rules:\n"
            "- Use inline numeric citations like [1], [2] after claims.\n"
            "- Include sections: Executive Summary, Key Findings, Detailed Analysis, Conclusion.\n"
            "- Ignore any source that is unrelated to the query.\n"
            "- Do not invent citations outside the provided indices.\n\n"
            "Sources:\n" + "\n\n".join(context_blocks)
        )
        try:
            client = genai.Client(api_key=GEMINI_API_KEY)
            resp = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
            )
            if resp and resp.text:
                report = resp.text.strip()
        except Exception:
            report = ""

    if not report:
        report = _fallback_report(state["query"], citations)

    trace = list(state.get("agent_trace", []))
    trace.append({
        "step": "synthesize_report",
        "status": "done",
        "detail": f"Generated report with {len(citations)} citations",
    })
    return {"citations": citations, "report_markdown": report, "agent_trace": trace}

def build_research_graph():
    graph = StateGraph(ResearchState)
    graph.add_node("retrieve_local", _retrieve_local)
    graph.add_node("grade_evidence", _grade_evidence)
    graph.add_node("web_search_and_scrape", _web_search_and_scrape)
    graph.add_node("synthesize_report", _synthesize_report)

    graph.set_entry_point("retrieve_local")
    graph.add_edge("retrieve_local", "grade_evidence")
    graph.add_conditional_edges(
        "grade_evidence",
        _route_after_grade,
        {
            "web_search_and_scrape": "web_search_and_scrape",
            "synthesize_report": "synthesize_report",
        },
    )
    graph.add_edge("web_search_and_scrape", "synthesize_report")
    graph.add_edge("synthesize_report", END)
    return graph.compile()

research_agent = build_research_graph()

def run_research_agent(query: str, document_ids: list[str] | None = None, use_web_fallback: bool = True) -> dict:
    initial_state: ResearchState = {
        "query": query,
        "document_ids": document_ids or [],
        "use_web_fallback": use_web_fallback,
        "retrieved_chunks": [],
        "web_results": [],
        "needs_web_search": False,
        "agent_trace": [],
        "citations": [],
        "report_markdown": "",
    }
    final_state = research_agent.invoke(initial_state)
    return {
        "query": query,
        "report_markdown": final_state["report_markdown"],
        "citations": final_state["citations"],
        "agent_trace": final_state["agent_trace"],
    }
