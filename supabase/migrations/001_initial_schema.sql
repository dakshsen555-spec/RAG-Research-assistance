create extension if not exists vector;

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  file_name text not null,
  storage_path text not null,
  page_count integer not null default 1,
  chunk_count integer not null default 0,
  file_size bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  page_number integer not null default 1,
  chunk_index integer not null default 0,
  content text not null,
  embedding vector(3072) not null,
  created_at timestamptz not null default now()
);

create table if not exists research_reports (
  id uuid primary key default gen_random_uuid(),
  query text not null,
  report_markdown text not null,
  citations jsonb not null default '[]'::jsonb,
  agent_trace jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists document_chunks_doc_id_idx on document_chunks(document_id);

create or replace function match_document_chunks(
  query_embedding vector(3072),
  match_count int default 6,
  filter_doc_ids uuid[] default null
)
returns table (
  id uuid,
  document_id uuid,
  document_title text,
  file_name text,
  page_number int,
  chunk_index int,
  content text,
  similarity float
)
language sql
stable
as $$
  select
    dc.id,
    dc.document_id,
    d.title as document_title,
    d.file_name,
    dc.page_number,
    dc.chunk_index,
    dc.content,
    1 - (dc.embedding <=> query_embedding) as similarity
  from document_chunks dc
  join documents d on d.id = dc.document_id
  where filter_doc_ids is null or dc.document_id = any(filter_doc_ids)
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

insert into storage.buckets (id, name, public)
values ('research-docs', 'research-docs', false)
on conflict (id) do nothing;
