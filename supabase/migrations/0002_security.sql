-- Browsers may only READ their own rows. Every write goes through the API (service role),
-- so a client can never set its own plan, role or credits.
do $$
declare t text;
begin
  foreach t in array array['v_profiles','v_user_preferences','v_providers','v_models','v_conversations','v_messages',
    'v_sources','v_documents','v_research_jobs','v_research_sources','v_agent_tasks','v_collections','v_bookmarks',
    'v_model_comparisons','v_routing_logs','v_model_usage','v_subscriptions','v_credit_transactions',
    'v_system_settings','v_notifications','v_admin_audit_logs','v_api_keys','v_kg_relations']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  foreach t in array array['v_user_preferences','v_conversations','v_messages','v_sources','v_documents',
    'v_research_jobs','v_research_sources','v_agent_tasks','v_collections','v_bookmarks','v_model_comparisons',
    'v_model_usage','v_subscriptions','v_credit_transactions','v_kg_relations']
  loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy own_read on %I for select to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

grant select on v_profiles, v_notifications to authenticated;
create policy own_profile on v_profiles for select to authenticated using (id = auth.uid());
create policy own_notes on v_notifications for select to authenticated
  using (user_id is null or user_id = auth.uid());

create or replace function v_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into v_profiles (id, email, credits)
  values (new.id, new.email,
    coalesce((select (value->>'free')::int from v_system_settings where key='plan_credits'), 0));
  insert into v_user_preferences (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function v_handle_new_user();

-- Atomic charge with monthly allowance reset. Returns remaining credits, or -1 if insufficient.
create or replace function v_consume_credits(p_user uuid, p_amount int, p_reason text) returns int
language plpgsql security definer set search_path = public as $$
declare p v_profiles%rowtype; allowance int;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select * into p from v_profiles where id = p_user for update;
  if not found then return -1; end if;
  if p.credits_reset_at <= now() - interval '1 month' then
    select coalesce((value->>p.plan)::int, 0) into allowance from v_system_settings where key='plan_credits';
    p.credits := coalesce(allowance, 0);
    update v_profiles set credits = p.credits, credits_reset_at = now() where id = p_user;
  end if;
  if p.credits < p_amount then return -1; end if;
  update v_profiles set credits = credits - p_amount where id = p_user;
  insert into v_credit_transactions (user_id, amount, reason) values (p_user, -p_amount, p_reason);
  return p.credits - p_amount;
end $$;

create or replace function v_refund_credits(p_user uuid, p_amount int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_amount <= 0 then return; end if;
  update v_profiles set credits = credits + p_amount where id = p_user;
  insert into v_credit_transactions (user_id, amount, reason) values (p_user, p_amount, p_reason);
end $$;

-- Grants a paid plan exactly once per payment reference.
create or replace function v_apply_payment(p_user uuid, p_plan text, p_reference text) returns boolean
language plpgsql security definer set search_path = public as $$
declare allowance int;
begin
  select coalesce((value->>p_plan)::int, 0) into allowance from v_system_settings where key='plan_credits';
  insert into v_credit_transactions (user_id, amount, reason, reference)
  values (p_user, coalesce(allowance,0), p_plan || ' payment', p_reference)
  on conflict (reference) do nothing;
  if not found then return false; end if;
  update v_profiles set plan = p_plan, credits = coalesce(allowance,0), credits_reset_at = now() where id = p_user;
  insert into v_subscriptions (user_id, plan, status, provider, reference)
  values (p_user, p_plan, 'active', 'paystack', p_reference)
  on conflict (user_id) do update set plan = excluded.plan, status='active', reference = excluded.reference, updated_at = now();
  return true;
end $$;

-- Safe for several workers at once. Also reclaims jobs stuck for 15 minutes (max 3 attempts).
create or replace function v_claim_research_job() returns setof v_research_jobs
language sql security definer set search_path = public as $$
  update v_research_jobs set status='running', attempts = attempts + 1, updated_at = now()
  where id = (
    select id from v_research_jobs
    where attempts < 3 and (status='queued' or (status='running' and updated_at < now() - interval '15 minutes'))
    order by created_at for update skip locked limit 1)
  returning *;
$$;

revoke all on function v_consume_credits(uuid,int,text), v_refund_credits(uuid,int,text),
  v_claim_research_job(), v_handle_new_user(), v_apply_payment(uuid,text,text) from public, anon, authenticated;
grant execute on function v_consume_credits(uuid,int,text), v_refund_credits(uuid,int,text),
  v_claim_research_job(), v_apply_payment(uuid,text,text) to service_role;

-- To make yourself the first administrator (run once in the SQL editor):
-- update v_profiles set role='admin' where email='you@example.com';
