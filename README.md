# RetrievalResearchCopilot

RAG Agentic Research Workspace built with Next.js, FastAPI, LangGraph, Supabase (PostgreSQL + pgvector + Storage), Gemini, and Tavily.

## Features

- Autonomous LangGraph research agent (`retrieve_local` -> `grade_evidence` -> `web_search_and_scrape` -> `synthesize_report`)
- Tavily search and HTTP/BeautifulSoup web-scraping fallbacks
- Semantic retrieval via Supabase PostgreSQL + `pgvector` (3072-dim embeddings, 800-char chunks)
- Interactive citation system with a synchronized PDF viewer
- Supabase Storage cloud document management (with local fallback when env vars are unset)
- Production deployment configs for Vercel (`vercel.json`) and Railway (`backend/Dockerfile`, `backend/railway.json`)

## Local Setup

1. Copy `.env.example` to `.env.local` and fill in `GEMINI_API_KEY`, `TAVILY_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. Run the SQL migration in `supabase/migrations/001_initial_schema.sql` on your Supabase project.
3. Start the FastAPI backend:
   ```bash
   backend\.venv\Scripts\uvicorn main:app --app-dir backend --reload --port 8000
   ```
4. Start the Next.js frontend:
   ```bash
   npm run dev
   ```
