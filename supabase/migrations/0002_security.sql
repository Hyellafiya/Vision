-- Browsers may only READ their own rows. Every write goes through the API (service role),
-- so a client can never set its own plan, role or credits.
do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','providers','models','conversations','messages',
    'sources','documents','research_jobs','research_sources','agent_tasks','collections','bookmarks',
    'model_comparisons','routing_logs','model_usage','subscriptions','credit_transactions',
    'system_settings','notifications','admin_audit_logs','api_keys','kg_relations']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  foreach t in array array['user_preferences','conversations','messages','sources','documents',
    'research_jobs','research_sources','agent_tasks','collections','bookmarks','model_comparisons',
    'model_usage','subscriptions','credit_transactions','kg_relations']
  loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy own_read on %I for select to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

grant select on profiles, notifications to authenticated;
create policy own_profile on profiles for select to authenticated using (id = auth.uid());
create policy own_notes on notifications for select to authenticated
  using (user_id is null or user_id = auth.uid());

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, credits)
  values (new.id, new.email,
    coalesce((select (value->>'free')::int from system_settings where key='plan_credits'), 0));
  insert into user_preferences (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Atomic charge with monthly allowance reset. Returns remaining credits, or -1 if insufficient.
create or replace function consume_credits(p_user uuid, p_amount int, p_reason text) returns int
language plpgsql security definer set search_path = public as $$
declare p profiles%rowtype; allowance int;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select * into p from profiles where id = p_user for update;
  if not found then return -1; end if;
  if p.credits_reset_at <= now() - interval '1 month' then
    select coalesce((value->>p.plan)::int, 0) into allowance from system_settings where key='plan_credits';
    p.credits := coalesce(allowance, 0);
    update profiles set credits = p.credits, credits_reset_at = now() where id = p_user;
  end if;
  if p.credits < p_amount then return -1; end if;
  update profiles set credits = credits - p_amount where id = p_user;
  insert into credit_transactions (user_id, amount, reason) values (p_user, -p_amount, p_reason);
  return p.credits - p_amount;
end $$;

create or replace function refund_credits(p_user uuid, p_amount int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_amount <= 0 then return; end if;
  update profiles set credits = credits + p_amount where id = p_user;
  insert into credit_transactions (user_id, amount, reason) values (p_user, p_amount, p_reason);
end $$;

-- Grants a paid plan exactly once per payment reference.
create or replace function apply_payment(p_user uuid, p_plan text, p_reference text) returns boolean
language plpgsql security definer set search_path = public as $$
declare allowance int;
begin
  select coalesce((value->>p_plan)::int, 0) into allowance from system_settings where key='plan_credits';
  insert into credit_transactions (user_id, amount, reason, reference)
  values (p_user, coalesce(allowance,0), p_plan || ' payment', p_reference)
  on conflict (reference) do nothing;
  if not found then return false; end if;
  update profiles set plan = p_plan, credits = coalesce(allowance,0), credits_reset_at = now() where id = p_user;
  insert into subscriptions (user_id, plan, status, provider, reference)
  values (p_user, p_plan, 'active', 'paystack', p_reference)
  on conflict (user_id) do update set plan = excluded.plan, status='active', reference = excluded.reference, updated_at = now();
  return true;
end $$;

-- Safe for several workers at once. Also reclaims jobs stuck for 15 minutes (max 3 attempts).
create or replace function claim_research_job() returns setof research_jobs
language sql security definer set search_path = public as $$
  update research_jobs set status='running', attempts = attempts + 1, updated_at = now()
  where id = (
    select id from research_jobs
    where attempts < 3 and (status='queued' or (status='running' and updated_at < now() - interval '15 minutes'))
    order by created_at for update skip locked limit 1)
  returning *;
$$;

revoke all on function consume_credits(uuid,int,text), refund_credits(uuid,int,text),
  claim_research_job(), handle_new_user(), apply_payment(uuid,text,text) from public, anon, authenticated;
grant execute on function consume_credits(uuid,int,text), refund_credits(uuid,int,text),
  claim_research_job(), apply_payment(uuid,text,text) to service_role;

-- To make yourself the first administrator (run once in the SQL editor):
-- update profiles set role='admin' where email='you@example.com';
