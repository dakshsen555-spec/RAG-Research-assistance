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
    <div className="flex h-full flex-col bg-[#0c0c0c]">
      <div className="flex items-center justify-between border-b border-[#2a2414] px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#d4af37]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
            Synchronized PDF Viewer
          </span>
        </div>
        {activeDoc && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onChangePage(Math.max(1, page - 1))}
              className="rounded border border-[#2e2715] bg-[#141414] p-1 text-[#d4af37] disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-xs text-[#c7bfa8]">
              Page {page} / {maxPages}
            </span>
            <button
              type="button"
              disabled={page >= maxPages}
              onClick={() => onChangePage(Math.min(maxPages, page + 1))}
              className="rounded border border-[#2e2715] bg-[#141414] p-1 text-[#d4af37] disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <a
              href={getDocumentFileUrl(activeDoc.id, page)}
              target="_blank"
              rel="noreferrer"
              className="ml-1 rounded border border-[#2e2715] bg-[#141414] p-1 text-[#d4af37] hover:border-[#d4af37]"
              title="Open file in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>

      {documents.length > 0 && (
        <div className="border-b border-[#221d10] bg-[#101010] px-4 py-2">
          <select
            value={selectedDocId || ""}
            onChange={(e) => onSelectDoc(e.target.value)}
            className="w-full rounded border border-[#2e2715] bg-[#0a0a0a] px-2.5 py-1.5 text-xs text-[#ece8dc] focus:border-[#d4af37] focus:outline-none"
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
        <div className="border-b border-[#d4af37]/30 bg-[#171307] px-4 py-2.5">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#d4af37]">
              Citation [{activeCitation.index}]{" "}
              {activeCitation.kind === "pdf"
                ? `Page ${activeCitation.page_number}`
                : "Web Source"}
            </span>
            {activeCitation.similarity !== null && (
              <span className="text-[#a89b72]">
                Score: {(activeCitation.similarity * 100).toFixed(1)}%
              </span>
            )}
          </div>
          <p className="max-h-24 overflow-y-auto text-xs leading-relaxed text-[#e6dec6]">
            {activeCitation.excerpt}
          </p>
          {activeCitation.url && (
            <a
              href={activeCitation.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-[#d4af37] underline"
            >
              Open Web Source <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      <div className="flex-1 overflow-hidden bg-[#090909]">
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
              className="h-full w-full border-0 bg-[#111111]"
              title={activeDoc.file_name}
            />
          )
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-xs text-[#7d7663]">
            <FileText className="mb-2 h-8 w-8 text-[#42391d]" />
            <p>Upload a PDF or click any citation badge to inspect the source page.</p>
          </div>
        )}
      </div>
    </div>
  );
}
