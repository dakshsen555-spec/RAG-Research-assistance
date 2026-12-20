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
    <div className="flex h-screen flex-col bg-[#1a1a1a] text-[#f3f4f6]">
      <header className="flex items-center justify-between border-b border-[#363636] bg-[#262626] px-5 py-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-base font-bold tracking-tight text-[#f3f4f6]">
            Retrieval<span className="text-[#ffa116]">Research</span>Copilot
          </h1>
          <span className="text-xs text-[#9ca3af]">
            RAG Agentic Research Workspace
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden rounded border border-[#363636] bg-[#303030] px-2.5 py-1 text-xs text-[#00b8a3] md:inline-block">
            {health
              ? `${health.storage_mode} · ${health.embedding_dim}d · ${health.chunk_size}c`
              : "Connecting..."}
          </span>
          <button
            type="button"
            disabled={!currentReport}
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 rounded border border-[#ffa116]/60 bg-[#2b2314] px-3 py-1.5 text-xs font-medium text-[#ffa116] hover:bg-[#ffa116] hover:text-[#1a1a1a] disabled:opacity-40"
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
        <aside className="flex flex-col border-b border-[#363636] bg-[#202020] lg:col-span-3 lg:border-b-0 lg:border-r">
          <div className="border-b border-[#363636] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#60a5fa]">
                Documents
              </span>
              <span className="text-xs text-[#9ca3af]">{documents.length} files</span>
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
              className="flex w-full items-center justify-center gap-2 rounded border border-[#2f80ed] bg-[#2f80ed] px-3 py-2 text-xs font-semibold text-white hover:bg-[#3b82f6] disabled:opacity-50"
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
              <p className="p-2 text-xs text-[#9ca3af]">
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
                        ? "rounded border border-[#2f80ed]/80 bg-[#262d38] p-2.5"
                        : "rounded border border-[#363636] bg-[#262626] p-2.5 hover:border-[#4b5563]"
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDocSelection(doc.id)}
                          className="mt-0.5 accent-[#2f80ed]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setViewerDocId(doc.id);
                            setViewerPage(1);
                          }}
                          className="text-left text-xs font-medium text-[#f3f4f6] hover:text-[#60a5fa]"
                        >
                          {doc.file_name}
                        </button>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(doc.id)}
                        className="text-[#9ca3af] hover:text-[#ff375f]"
                        title="Delete document"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 pl-5 text-[11px] text-[#9ca3af]">
                      <span>{doc.page_count} pages</span>
                      <span>{doc.chunk_count} chunks</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {reports.length > 0 && (
            <div className="border-t border-[#363636] p-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af]">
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
                        ? "block w-full truncate rounded border border-[#2f80ed]/60 bg-[#262d38] px-2 py-1.5 text-left text-xs text-[#60a5fa]"
                        : "block w-full truncate rounded px-2 py-1.5 text-left text-xs text-[#d1d5db] hover:bg-[#303030]"
                    }
                  >
                    {rep.query}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <main className="flex min-h-0 flex-col border-b border-[#363636] bg-[#1a1a1a] lg:col-span-5 lg:border-b-0 lg:border-r">
          <form onSubmit={handleRunResearch} className="border-b border-[#363636] bg-[#202020] p-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask a research question across your PDFs or the web..."
                className="flex-1 rounded border border-[#363636] bg-[#303030] px-3 py-2 text-sm text-[#f3f4f6] placeholder-[#9ca3af] focus:border-[#2f80ed] focus:outline-none"
              />
              <button
                type="submit"
                disabled={researching || !query.trim()}
                className="inline-flex items-center gap-1.5 rounded border border-[#2f80ed] bg-[#2f80ed] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3b82f6] disabled:opacity-45"
              >
                {researching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                {researching ? "Running..." : "Research"}
              </button>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-[#9ca3af]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={useWebFallback}
                  onChange={(e) => setUseWebFallback(e.target.checked)}
                  className="accent-[#2f80ed]"
                />
                <Globe className="h-3.5 w-3.5 text-[#ffa116]" />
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
            <div className="flex flex-wrap gap-2 border-b border-[#363636] bg-[#262626] px-4 py-2.5">
              {currentReport.agent_trace.map((step, idx) => (
                <div
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded border border-[#363636] bg-[#303030] px-2 py-1 text-[11px] text-[#d1d5db]"
                  title={step.detail}
                >
                  <CheckCircle2 className="h-3 w-3 text-[#00b8a3]" />
                  <span className="font-medium text-[#f3f4f6]">{step.step}</span>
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
                  <div className="border-t border-[#363636] pt-4">
                    <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#ffa116]">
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
                                ? "block w-full rounded border border-[#ffa116] bg-[#2b2314] p-2.5 text-left"
                                : "block w-full rounded border border-[#363636] bg-[#262626] p-2.5 text-left hover:border-[#ffa116]/60"
                            }
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#ffa116]">
                                [{c.index}] {c.document_title}
                              </span>
                              <span className="text-[11px] text-[#9ca3af]">
                                {c.kind === "pdf" ? `Page ${c.page_number}` : "Web"}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-[#d1d5db]">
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
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[#9ca3af]">
                <p className="mb-1 text-sm font-medium text-[#60a5fa]">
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
