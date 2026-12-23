-- Minimal stand-in for Supabase's auth schema and roles, for testing on plain Postgres only.
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create role anon; create role authenticated; create role service_role bypassrls;
grant usage on schema auth, public to anon, authenticated, service_role;
