-- A capability for one revision. No document or identity is returned.
create table akai.revision_grants (
 memory_id uuid primary key references akai.project_memory(id) on delete cascade,
 revision integer not null,
 digest bytea unique not null,
 expires_at timestamptz not null,
 remaining integer not null check (remaining between 0 and 20)
);
alter table akai.revision_grants enable row level security;
revoke all on akai.revision_grants from public, anon, authenticated;

create function akai.manage_grant(cmd text, mid uuid, expected integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
 secret text;
begin
 -- The memory check also locks the row and verifies the session and membership.
 result:=akai.memory_command('check',jsonb_build_object('id',mid));
 if result->>'status' is distinct from 'ok' or (result->>'revision')::int is distinct from expected then
   return '{"status":"denied"}';
 end if;
 if cmd='revoke' then
   delete from akai.revision_grants where memory_id=mid;
   return '{"status":"revoked"}';
 elsif cmd='issue' then
   secret:='akai_r_'||replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   insert into akai.revision_grants values(mid,expected,sha256(convert_to(secret,'UTF8')),clock_timestamp()+interval '1 hour',20)
   on conflict(memory_id) do update set digest=excluded.digest,revision=excluded.revision,
     expires_at=excluded.expires_at,remaining=20;
   return jsonb_build_object('status','issued','key',secret);
 end if;
 return '{"status":"denied"}';
end $$;
revoke all on function akai.manage_grant(text,uuid,integer) from public,anon,authenticated;
grant execute on function akai.manage_grant(text,uuid,integer) to authenticated;
create function public.akai_grant(cmd text,mid uuid,expected integer) returns jsonb
language sql security invoker set search_path='' as $$select akai.manage_grant(cmd,mid,expected)$$;
revoke all on function public.akai_grant(text,uuid,integer) from public,anon,authenticated;
grant execute on function public.akai_grant(text,uuid,integer) to authenticated;

create schema akai_integrations;
revoke all on schema akai_integrations from public,anon,authenticated;
grant usage on schema akai_integrations to anon;
create function akai_integrations.read_revision(token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if token is null or length(token)<>71 or token !~ '^akai_r_[0-9a-f]{64}$' then return '{"status":"denied"}'; end if;
 update akai.revision_grants g set remaining=g.remaining-1
 from akai.project_memory m join akai.accounts a on a.id=m.account_id
 where g.memory_id=m.id and g.revision=m.revision and g.remaining>0 and g.expires_at>clock_timestamp()
   and g.digest=sha256(convert_to(token,'UTF8')) and a.state='active' and (a.role='owner' or a.can_create)
   and exists(select from auth.identities i where i.provider='github' and i.user_id=a.auth_user_id and i.provider_id=a.github_subject)
   and (m.project_id is null or exists(select from akai.projects p where p.id=m.project_id and p.state='active'
     and (a.role='owner' or exists(select from akai.memberships x where x.account_id=a.id and x.project_id=p.id
       and x.state='active' and x.revoked_at is null and x.role='editor'))))
 returning jsonb_build_object('status','ok','revision',g.revision,'remaining',g.remaining) into result;
 return coalesce(result,'{"status":"denied"}'::jsonb);
end $$;
revoke all on function akai_integrations.read_revision(text) from public,anon,authenticated;
grant execute on function akai_integrations.read_revision(text) to anon;
create function public.akai_revision_status(token text) returns jsonb
language sql security invoker set search_path='' as $$select akai_integrations.read_revision(token)$$;
revoke all on function public.akai_revision_status(text) from public,anon,authenticated;
grant execute on function public.akai_revision_status(text) to anon;
