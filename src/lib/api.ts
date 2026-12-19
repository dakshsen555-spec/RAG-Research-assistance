import { DocumentItem, HealthStatus, ResearchReport } from "@/types/research";

const API_BASE = "/backend";

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/health`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Backend unavailable");
  }
  return res.json();
}

export async function fetchDocuments(): Promise<DocumentItem[]> {
  const res = await fetch(`${API_BASE}/api/documents`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Failed to load documents");
  }
  const data = await res.json();
  return data.documents || [];
}

export async function uploadDocumentFile(file: File): Promise<DocumentItem> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/api/documents/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Upload failed");
  }
  const data = await res.json();
  return data.document;
}

export async function deleteDocumentById(docId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/documents/${docId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error("Delete failed");
  }
}

export async function runResearch(
  query: string,
  documentIds: string[],
  useWebFallback: boolean
): Promise<ResearchReport> {
  const res = await fetch(`${API_BASE}/api/research`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      document_ids: documentIds,
      use_web_fallback: useWebFallback,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Research request failed");
  }
  return res.json();
}

export async function fetchReports(): Promise<ResearchReport[]> {
  const res = await fetch(`${API_BASE}/api/reports`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Failed to load reports");
  }
  const data = await res.json();
  return data.reports || [];
}

export function getDocumentFileUrl(docId: string, page?: number): string {
  const base = `${API_BASE}/api/documents/${docId}/file`;
  return page ? `${base}#page=${page}` : base;
}
