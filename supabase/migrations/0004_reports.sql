-- Reports of AI-generated content. Writes are handled by the API only.
create table content_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references v_profiles(id) on delete set null,
  reason text not null check (reason in ('harmful','inaccurate','offensive','other')),
  content text not null,
  created_at timestamptz not null default now()
);
create index on content_reports (created_at desc);
alter table content_reports enable row level security;
revoke all on content_reports from anon, authenticated;
grant all on content_reports to service_role;
