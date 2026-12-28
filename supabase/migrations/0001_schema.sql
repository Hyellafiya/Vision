-- Vision by AIOWtech: core schema
create extension if not exists pgcrypto;

create table v_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null default 'user' check (role in ('user','admin')),
  status text not null default 'active' check (status in ('active','suspended')),
  plan text not null default 'free' check (plan in ('free','pro','premium','enterprise')),
  credits int not null default 0 check (credits >= 0),
  credits_reset_at timestamptz not null default now(),
  daily_spend_limit_usd numeric,
  created_at timestamptz not null default now()
);

create table v_user_preferences (
  user_id uuid primary key references v_profiles(id) on delete cascade,
  response_style text not null default '',
  language text not null default '',
  default_mode text not null default 'quick',
  default_model text,
  research_preferences text not null default '',
  memory_enabled boolean not null default false,
  memory text not null default '',
  updated_at timestamptz not null default now()
);

create table v_providers (
  id text primary key,
  enabled boolean not null default true,
  priority int not null default 0,
  updated_at timestamptz not null default now()
);

create table v_models (
  id text primary key,                       -- "provider:model-name"
  provider text not null,
  model text not null,
  capabilities text[] not null default '{chat}',
  tier text not null default 'smart' check (tier in ('fast','smart')),
  context_window int not null default 32000 check (context_window > 0),
  input_cost numeric,                        -- USD per 1M tokens, null = unpriced
  output_cost numeric,
  priority int not null default 0,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table v_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  title text not null,
  mode text not null default 'quick',
  share_token text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on v_conversations (user_id, updated_at desc);

create table v_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references v_conversations(id) on delete cascade,
  user_id uuid not null references v_profiles(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  model_id text,
  related jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index on v_messages (conversation_id, created_at);

create table v_sources (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references v_messages(id) on delete cascade,
  user_id uuid not null references v_profiles(id) on delete cascade,
  n int not null,
  title text not null,
  url text not null,
  snippet text not null default '',
  published text,
  unique (message_id, n)
);

create table v_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  name text not null,
  kind text not null,
  size int not null check (size >= 0),
  storage_path text,
  text_content text not null default '',
  created_at timestamptz not null default now()
);
create index on v_documents (user_id, created_at desc);

create table v_research_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  kind text not null default 'research' check (kind in ('research','agent')),
  question text not null,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  progress int not null default 0 check (progress between 0 and 100),
  stage text not null default 'Waiting to start',
  report text not null default '',
  error text,
  attempts int not null default 0,
  cost_credits int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on v_research_jobs (status, created_at);
create index on v_research_jobs (user_id, created_at desc);

create table v_research_sources (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references v_research_jobs(id) on delete cascade,
  user_id uuid not null references v_profiles(id) on delete cascade,
  n int not null, title text not null, url text not null,
  snippet text not null default '', published text,
  unique (job_id, n)
);

create table v_agent_tasks (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references v_research_jobs(id) on delete cascade,
  user_id uuid not null references v_profiles(id) on delete cascade,
  n int not null,
  agent text not null,
  instruction text not null,
  status text not null default 'pending' check (status in ('pending','running','done','failed')),
  output text not null default ''
);

create table v_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  name text not null,
  share_token text unique,
  created_at timestamptz not null default now()
);

create table v_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  collection_id uuid references v_collections(id) on delete cascade,
  kind text not null check (kind in ('answer','source','note')),
  title text not null,
  content text not null default '',
  url text,
  created_at timestamptz not null default now()
);
create index on v_bookmarks (user_id, collection_id);

create table v_model_comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  kind text not null default 'compare' check (kind in ('compare','council')),
  question text not null,
  results jsonb not null default '[]',
  synthesis text not null default '',
  preferred_model text,
  created_at timestamptz not null default now()
);

create table v_routing_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references v_profiles(id) on delete set null,
  task text not null, complexity text not null,
  chosen_model text, attempted jsonb not null default '[]',
  success boolean not null, latency_ms int,
  created_at timestamptz not null default now()
);
create index on v_routing_logs (created_at desc);

create table v_model_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references v_profiles(id) on delete set null,
  model_id text not null,
  purpose text not null,
  input_tokens int not null, output_tokens int not null,
  estimated boolean not null default false,
  cost_usd numeric,
  latency_ms int not null,
  created_at timestamptz not null default now()
);
create index on v_model_usage (user_id, created_at desc);

create table v_subscriptions (
  user_id uuid primary key references v_profiles(id) on delete cascade,
  plan text not null,
  status text not null check (status in ('active','cancelled')),
  provider text not null,
  reference text,
  updated_at timestamptz not null default now()
);

create table v_credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  amount int not null,
  reason text not null,
  reference text unique,
  created_at timestamptz not null default now()
);
create index on v_credit_transactions (user_id, created_at desc);

create table v_system_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table v_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references v_profiles(id) on delete cascade,  -- null = announcement
  message text not null,
  created_at timestamptz not null default now()
);

create table v_admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references v_profiles(id) on delete set null,
  action text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table v_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  name text not null,
  key_hash text not null unique,
  prefix text not null,
  created_at timestamptz not null default now()
);

create table v_kg_relations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references v_profiles(id) on delete cascade,
  subject text not null, relation text not null, object text not null,
  created_at timestamptz not null default now(),
  unique (user_id, subject, relation, object)
);

insert into v_system_settings (key, value) values
 ('plan_credits', '{"free":50,"pro":1000,"premium":5000,"enterprise":20000}'),
 ('features', '{"council":true,"compare":true,"research":true,"agents":true,"news":true,"api":true}'),
 ('limits', '{"requests_per_minute":80,"guest_per_hour":5,"daily_spend_usd":null}');
