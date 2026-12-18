-- Disposable cluster only. Minimal platform doubles, never apply to Supabase.
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated;
grant select,insert on storage.objects to anon,authenticated;
create policy permissive_fixture on storage.objects for all using(true) with check(true);
create table auth.identities(user_id uuid,provider text,provider_id text unique);
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$
 select jsonb_build_object('session_id',auth.uid())
$$;
