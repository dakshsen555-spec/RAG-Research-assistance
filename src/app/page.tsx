"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  FileUp,
  Globe,
  Loader2,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import PdfViewer from "@/components/PdfViewer";
import ReportView from "@/components/ReportView";
import {
  deleteDocumentById,
  fetchDocuments,
  fetchHealth,
  fetchReports,
  runResearch,
  uploadDocumentFile,
} from "@/lib/api";
import {
  Citation,
  DocumentItem,
  HealthStatus,
  ResearchReport,
} from "@/types/research";

export default function Home() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [reports, setReports] = useState<ResearchReport[]>([]);
  const [currentReport, setCurrentReport] = useState<ResearchReport | null>(null);
  const [query, setQuery] = useState("");
  const [useWebFallback, setUseWebFallback] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [researching, setResearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [viewerDocId, setViewerDocId] = useState<string | null>(null);
  const [viewerPage, setViewerPage] = useState(1);
  const [activeCitationIndex, setActiveCitationIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [h, docs, reps] = await Promise.all([
          fetchHealth(),
          fetchDocuments(),
          fetchReports(),
        ]);
        setHealth(h);
        setDocuments(docs);
        if (docs.length > 0) {
          setViewerDocId(docs[0].id);
        }
        setReports(reps);
        if (reps.length > 0) {
          setCurrentReport(reps[0]);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to connect to backend");
      }
    };
    loadInitial();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const doc = await uploadDocumentFile(file);
      setDocuments((prev) => [doc, ...prev]);
      setViewerDocId(doc.id);
      setViewerPage(1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    setErrorMsg(null);
    try {
      await deleteDocumentById(docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      setSelectedDocIds((prev) => prev.filter((id) => id !== docId));
      if (viewerDocId === docId) {
        setViewerDocId(null);
        setViewerPage(1);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const toggleDocSelection = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setResearching(true);
    setErrorMsg(null);
    setActiveCitationIndex(null);
    try {
      const report = await runResearch(query.trim(), selectedDocIds, useWebFallback);
      setCurrentReport(report);
      setReports((prev) => [report, ...prev]);
      const firstPdf = report.citations.find((c) => c.kind === "pdf" && c.document_id);
      if (firstPdf && firstPdf.document_id) {
        setViewerDocId(firstPdf.document_id);
        setViewerPage(firstPdf.page_number || 1);
        setActiveCitationIndex(firstPdf.index);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Research failed");
    } finally {
      setResearching(false);
    }
  };

  const handleSelectCitation = (index: number) => {
    if (!currentReport) return;
    const cite = currentReport.citations.find((c) => c.index === index);
    if (!cite) return;
    setActiveCitationIndex(index);
    if (cite.kind === "pdf" && cite.document_id) {
      setViewerDocId(cite.document_id);
      setViewerPage(cite.page_number || 1);
    }
  };

  const handleExportReport = () => {
    if (!currentReport) return;
    const escapeHtml = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    const formatInline = (s: string) =>
      escapeHtml(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

    const bodyHtml = currentReport.report_markdown
      .split("\n")
      .map((raw) => {
        const line = raw.trim();
        if (!line) return "<div style='height:8px'></div>";
        if (line.startsWith("# ")) return `<h1>${formatInline(line.slice(2))}</h1>`;
        if (line.startsWith("## ")) return `<h2>${formatInline(line.slice(3))}</h2>`;
        if (line.startsWith("### ")) return `<h3>${formatInline(line.slice(4))}</h3>`;
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return `<li>${formatInline(line.slice(2))}</li>`;
        }
        return `<p>${formatInline(line)}</p>`;
      })
      .join("\n");

    const sourcesHtml = currentReport.citations
      .map((c) => {
        const label =
          c.kind === "pdf"
            ? `${escapeHtml(c.document_title)} (Page ${c.page_number})`
            : `${escapeHtml(c.document_title)} — ${escapeHtml(c.url || "")}`;
        return `<li><strong>[${c.index}]</strong> ${label}</li>`;
      })
      .join("\n");

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(currentReport.query)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #111; max-width: 780px; margin: 36px auto; padding: 0 20px; line-height: 1.55; font-size: 13px; }
    h1 { font-size: 20px; border-bottom: 2px solid #b8860b; padding-bottom: 6px; margin-bottom: 14px; }
    h2 { font-size: 16px; margin-top: 18px; margin-bottom: 8px; color: #222; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
    h3 { font-size: 14px; margin-top: 14px; margin-bottom: 6px; color: #333; }
    p { margin: 6px 0; }
    li { margin: 4px 0 4px 18px; }
    hr { border: none; border-top: 1px solid #ccc; margin: 22px 0 14px; }
  </style>
</head>
<body>
  ${bodyHtml}
  ${sourcesHtml ? `<hr /><h2>Sources</h2><ul>${sourcesHtml}</ul>` : ""}
</body>
</html>`;

    const printWin = window.open("", "_blank", "width=900,height=700");
    if (!printWin) return;
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  const activeCitation: Citation | null =
    currentReport?.citations.find((c) => c.index === activeCitationIndex) || null;

  return (
    <div className="flex h-screen flex-col bg-[#080808] text-[#ece8dc]">
      <header className="flex items-center justify-between border-b border-[#2a2414] bg-[#0c0c0c] px-5 py-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-bold tracking-tight text-[#d4af37]">
            RetrievalResearchCopilot
          </h1>
          <span className="text-xs text-[#9c9276]">
            RAG Agentic Research Workspace
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden rounded border border-[#2e2715] bg-[#141414] px-2.5 py-1 text-xs text-[#b5aa8c] md:inline-block">
            {health
              ? `${health.storage_mode} · ${health.embedding_dim}d · ${health.chunk_size}c`
              : "Connecting..."}
          </span>
          <button
            type="button"
            disabled={!currentReport}
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 rounded border border-[#d4af37]/60 bg-[#181408] px-3 py-1.5 text-xs font-medium text-[#d4af37] hover:bg-[#d4af37] hover:text-black disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            Print PDF
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="border-b border-red-900/60 bg-red-950/50 px-5 py-2 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        <aside className="flex flex-col border-b border-[#2a2414] bg-[#0a0a0a] lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="border-b border-[#221d10] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
                Documents
              </span>
              <span className="text-xs text-[#8f856b]">{documents.length} files</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded border border-[#d4af37] bg-[#d4af37] px-3 py-2 text-xs font-semibold text-black hover:bg-[#e0be4c] disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileUp className="h-3.5 w-3.5" />
              )}
              {uploading ? "Indexing 800-char chunks..." : "Upload PDF / Text"}
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {documents.length === 0 ? (
              <p className="p-2 text-xs text-[#7d7663]">
                No documents uploaded yet. Upload a PDF to index 800-char chunks with 3072-dim embeddings.
              </p>
            ) : (
              documents.map((doc) => {
                const checked = selectedDocIds.includes(doc.id);
                const isViewing = viewerDocId === doc.id;
                return (
                  <div
                    key={doc.id}
                    className={
                      isViewing
                        ? "rounded border border-[#d4af37]/70 bg-[#171308] p-2.5"
                        : "rounded border border-[#241f12] bg-[#111111] p-2.5"
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDocSelection(doc.id)}
                          className="mt-0.5 accent-[#d4af37]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setViewerDocId(doc.id);
                            setViewerPage(1);
                          }}
                          className="text-left text-xs font-medium text-[#ece8dc] hover:text-[#d4af37]"
                        >
                          {doc.file_name}
                        </button>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(doc.id)}
                        className="text-[#7d7663] hover:text-red-400"
                        title="Delete document"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 pl-5 text-[11px] text-[#8f856b]">
                      <span>{doc.page_count} pages</span>
                      <span>{doc.chunk_count} chunks</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {reports.length > 0 && (
            <div className="border-t border-[#221d10] p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9c9276]">
                Recent Reports
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {reports.slice(0, 6).map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => {
                      setCurrentReport(rep);
                      setActiveCitationIndex(null);
                    }}
                    className={
                      currentReport?.id === rep.id
                        ? "block w-full truncate rounded border border-[#d4af37]/50 bg-[#171308] px-2 py-1.5 text-left text-xs text-[#d4af37]"
                        : "block w-full truncate rounded px-2 py-1.5 text-left text-xs text-[#b5aa8c] hover:bg-[#141414]"
                    }
                  >
                    {rep.query}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <main className="flex min-h-0 flex-col border-b border-[#2a2414] bg-[#080808] lg:col-span-5 lg:border-b-0 lg:border-r">
          <form onSubmit={handleRunResearch} className="border-b border-[#221d10] p-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask a research question across your PDFs or the web..."
                className="flex-1 rounded border border-[#2e2715] bg-[#111111] px-3 py-2 text-sm text-[#ece8dc] placeholder-[#6b6350] focus:border-[#d4af37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={researching || !query.trim()}
                className="inline-flex items-center gap-1.5 rounded border border-[#d4af37] bg-[#d4af37] px-4 py-2 text-xs font-semibold text-black hover:bg-[#e0be4c] disabled:opacity-45"
              >
                {researching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                {researching ? "Running..." : "Research"}
              </button>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-[#9c9276]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={useWebFallback}
                  onChange={(e) => setUseWebFallback(e.target.checked)}
                  className="accent-[#d4af37]"
                />
                <Globe className="h-3.5 w-3.5 text-[#d4af37]" />
                <span>Tavily + web-scraping fallback</span>
              </label>
              <span>
                {selectedDocIds.length > 0
                  ? `${selectedDocIds.length} doc(s) scoped`
                  : "All indexed docs"}
              </span>
            </div>
          </form>

          {currentReport?.agent_trace && currentReport.agent_trace.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-[#221d10] bg-[#0d0d0d] px-4 py-2.5">
              {currentReport.agent_trace.map((step, idx) => (
                <div
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded border border-[#2e2715] bg-[#141414] px-2 py-1 text-[11px] text-[#c7bfa8]"
                  title={step.detail}
                >
                  <CheckCircle2 className="h-3 w-3 text-[#d4af37]" />
                  <span className="font-medium text-[#f0d882]">{step.step}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5">
            {currentReport ? (
              <div className="space-y-6">
                <ReportView
                  markdown={currentReport.report_markdown}
                  citations={currentReport.citations}
                  activeCitationIndex={activeCitationIndex}
                  onSelectCitation={handleSelectCitation}
                />

                {currentReport.citations.length > 0 && (
                  <div className="border-t border-[#2a2414] pt-4">
                    <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
                      Citations ({currentReport.citations.length})
                    </h3>
                    <div className="space-y-2">
                      {currentReport.citations.map((c) => {
                        const isActive = activeCitationIndex === c.index;
                        return (
                          <button
                            key={c.index}
                            type="button"
                            onClick={() => handleSelectCitation(c.index)}
                            className={
                              isActive
                                ? "block w-full rounded border border-[#d4af37] bg-[#171307] p-2.5 text-left"
                                : "block w-full rounded border border-[#241f12] bg-[#101010] p-2.5 text-left hover:border-[#d4af37]/50"
                            }
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#d4af37]">
                                [{c.index}] {c.document_title}
                              </span>
                              <span className="text-[11px] text-[#8f856b]">
                                {c.kind === "pdf" ? `Page ${c.page_number}` : "Web"}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-[#b5aa8c]">
                              {c.excerpt}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[#7d7663]">
                <p className="mb-1 text-sm font-medium text-[#d4af37]">
                  Autonomous LangGraph Research Agent
                </p>
                <p className="max-w-sm">
                  Upload PDFs on the left or submit a research query above to generate a cited report with synchronized PDF navigation.
                </p>
              </div>
            )}
          </div>
        </main>

        <section className="min-h-[360px] lg:col-span-4">
          <PdfViewer
            documents={documents}
            selectedDocId={viewerDocId}
            page={viewerPage}
            activeCitation={activeCitation}
            onSelectDoc={(docId) => {
              setViewerDocId(docId);
              setViewerPage(1);
            }}
            onChangePage={setViewerPage}
          />
        </section>
      </div>
    </div>
  );
}
