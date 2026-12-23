-- Operational features: admin-managed AI mode controls and verified payment analytics.

insert into system_settings (key, value) values
  ('mode_overrides', '{"quick":{"enabled":true,"credits":1,"label":"Quick Search"},"reasoning":{"enabled":true,"credits":3,"label":"Reasoning"},"coding":{"enabled":true,"credits":3,"label":"Coding"},"writing":{"enabled":true,"credits":2,"label":"Writing"},"data":{"enabled":true,"credits":3,"label":"Data Analysis"},"learning":{"enabled":true,"credits":2,"label":"Learning"},"translation":{"enabled":true,"credits":1,"label":"Translation"},"summarize":{"enabled":true,"credits":1,"label":"Summarize"},"documents":{"enabled":true,"credits":2,"label":"Documents"}}'::jsonb)
on conflict (key) do nothing;

create table if not exists payment_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  reference text not null unique,
  plan text not null check (plan in ('pro','premium','enterprise')),
  amount_minor bigint not null default 0 check (amount_minor >= 0),
  currency text not null default 'NGN',
  status text not null check (status in ('success')),
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists payment_events_created_at_idx on payment_events (created_at desc);
create index if not exists payment_events_user_id_idx on payment_events (user_id, created_at desc);
alter table payment_events enable row level security;
revoke all on payment_events from anon, authenticated;
grant all on payment_events to service_role;
