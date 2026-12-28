-- Vector retrieval over uploaded v_documents (pgvector, 1536-dimension embeddings)
create extension if not exists vector;

create table v_document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references v_documents(id) on delete cascade,
  user_id uuid not null references v_profiles(id) on delete cascade,
  content text not null,
  embedding vector(1536) not null
);
create index on v_document_chunks using hnsw (embedding vector_cosine_ops);
create index on v_document_chunks (user_id, document_id);

alter table v_document_chunks enable row level security;
revoke all on v_document_chunks from anon, authenticated;
grant all on v_document_chunks to service_role;

create or replace function v_match_chunks(p_user uuid, p_embedding text, p_count int default 8)
returns table (document_id uuid, content text, similarity float)
language sql stable security definer set search_path = public, extensions as $$
  select c.document_id, c.content, 1 - (c.embedding <=> p_embedding::vector)
  from v_document_chunks c where c.user_id = p_user
  order by c.embedding <=> p_embedding::vector limit least(p_count, 20);
$$;
revoke all on function v_match_chunks(uuid,text,int) from public, anon, authenticated;
grant execute on function v_match_chunks(uuid,text,int) to service_role;

insert into storage.buckets (id, name, public) values ('v_documents','v_documents', false)
on conflict (id) do nothing;
