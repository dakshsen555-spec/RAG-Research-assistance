"use client";

import { ChevronLeft, ChevronRight, ExternalLink, FileText } from "lucide-react";
import { getDocumentFileUrl } from "@/lib/api";
import { Citation, DocumentItem } from "@/types/research";

interface PdfViewerProps {
  documents: DocumentItem[];
  selectedDocId: string | null;
  page: number;
  activeCitation: Citation | null;
  onSelectDoc: (docId: string) => void;
  onChangePage: (page: number) => void;
}

export default function PdfViewer({
  documents,
  selectedDocId,
  page,
  activeCitation,
  onSelectDoc,
  onChangePage,
}: PdfViewerProps) {
  const activeDoc = documents.find((d) => d.id === selectedDocId) || null;
  const maxPages = activeDoc?.page_count || 1;
  const isPdf = activeDoc?.file_name.toLowerCase().endsWith(".pdf");

  return (
    <div className="flex h-full flex-col bg-[#1a1a1a]">
      <div className="flex items-center justify-between border-b border-[#363636] bg-[#262626] px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#2f80ed]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#f3f4f6]">
            Synchronized PDF Viewer
          </span>
        </div>
        {activeDoc && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onChangePage(Math.max(1, page - 1))}
              className="rounded border border-[#363636] bg-[#303030] p-1 text-[#60a5fa] hover:border-[#2f80ed] disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-xs text-[#d1d5db]">
              Page {page} / {maxPages}
            </span>
            <button
              type="button"
              disabled={page >= maxPages}
              onClick={() => onChangePage(Math.min(maxPages, page + 1))}
              className="rounded border border-[#363636] bg-[#303030] p-1 text-[#60a5fa] hover:border-[#2f80ed] disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <a
              href={getDocumentFileUrl(activeDoc.id, page)}
              target="_blank"
              rel="noreferrer"
              className="ml-1 rounded border border-[#363636] bg-[#303030] p-1 text-[#60a5fa] hover:border-[#2f80ed]"
              title="Open file in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>

      {documents.length > 0 && (
        <div className="border-b border-[#363636] bg-[#202020] px-4 py-2">
          <select
            value={selectedDocId || ""}
            onChange={(e) => onSelectDoc(e.target.value)}
            className="w-full rounded border border-[#363636] bg-[#303030] px-2.5 py-1.5 text-xs text-[#f3f4f6] focus:border-[#2f80ed] focus:outline-none"
          >
            <option value="" disabled>
              Select a document
            </option>
            {documents.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.file_name} ({doc.page_count}p)
              </option>
            ))}
          </select>
        </div>
      )}

      {activeCitation && (
        <div className="border-b border-[#ffa116]/40 bg-[#2b2314] px-4 py-2.5">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#ffa116]">
              Citation [{activeCitation.index}]{" "}
              {activeCitation.kind === "pdf"
                ? `Page ${activeCitation.page_number}`
                : "Web Source"}
            </span>
            {activeCitation.similarity !== null && (
              <span className="font-medium text-[#00b8a3]">
                Score: {(activeCitation.similarity * 100).toFixed(1)}%
              </span>
            )}
          </div>
          <p className="max-h-24 overflow-y-auto text-xs leading-relaxed text-[#f3f4f6]">
            {activeCitation.excerpt}
          </p>
          {activeCitation.url && (
            <a
              href={activeCitation.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-[#60a5fa] underline"
            >
              Open Web Source <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      <div className="flex-1 overflow-hidden bg-[#1a1a1a]">
        {activeDoc ? (
          isPdf ? (
            <iframe
              key={`${activeDoc.id}-${page}`}
              src={getDocumentFileUrl(activeDoc.id, page)}
              className="h-full w-full border-0"
              title={activeDoc.file_name}
            />
          ) : (
            <iframe
              key={activeDoc.id}
              src={getDocumentFileUrl(activeDoc.id)}
              className="h-full w-full border-0 bg-[#262626]"
              title={activeDoc.file_name}
            />
          )
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-xs text-[#9ca3af]">
            <FileText className="mb-2 h-8 w-8 text-[#363636]" />
            <p>Upload a PDF or click any citation badge to inspect the source page.</p>
          </div>
        )}
      </div>
    </div>
  );
}
