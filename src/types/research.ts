export interface DocumentItem {
  id: string;
  title: string;
  file_name: string;
  storage_path: string;
  page_count: number;
  chunk_count: number;
  file_size: number;
  created_at: string;
}

export interface Citation {
  index: number;
  kind: "pdf" | "web";
  document_id: string | null;
  document_title: string;
  file_name: string | null;
  page_number: number | null;
  chunk_index: number | null;
  similarity: number | null;
  excerpt: string;
  url: string | null;
}

export interface AgentStep {
  step: string;
  status: string;
  detail: string;
}

export interface ResearchReport {
  id: string;
  query: string;
  report_markdown: string;
  citations: Citation[];
  agent_trace: AgentStep[];
  created_at: string;
}

export interface HealthStatus {
  status: string;
  storage_mode: string;
  embedding_dim: number;
  chunk_size: number;
  gemini_configured: boolean;
  tavily_configured: boolean;
}
