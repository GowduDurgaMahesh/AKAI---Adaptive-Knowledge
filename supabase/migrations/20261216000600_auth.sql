-- Only the migration owner can bootstrap. Pass verified IDs from Auth, never a login name.
create function akai.bootstrap_owner(uid uuid, subject text) returns uuid
language plpgsql set search_path='' as $$
declare result uuid;
begin
 if exists(select from akai.accounts where role='owner') or not exists(
   select from auth.identities where user_id=uid and provider='github'
    and provider_id=subject and subject ~ '^[1-9][0-9]{0,19}$')
 then raise exception 'owner setup refused'; end if;
 insert into akai.accounts(auth_user_id,github_subject,display_name,role,state,can_create)
 values(uid,subject,'Owner','owner','active',true) returning id into result;
 return result;
end $$;
revoke all on function akai.bootstrap_owner(uuid,text) from public,anon,authenticated;

-- Require the same GitHub subject and a live Supabase session even with an unexpired JWT.
create function akai.github_id() returns text language sql stable security definer
set search_path='' as $$
 select i.provider_id from auth.identities i join auth.sessions s on s.user_id=i.user_id
 where i.provider='github' and i.user_id=auth.uid()
 and s.id::text=auth.jwt()->>'session_id'
 and i.provider_id ~ '^[1-9][0-9]{0,19}$'
$$;
revoke all on function akai.github_id() from public,anon,authenticated;

create or replace function akai.access_level(p uuid) returns text language sql stable
security definer set search_path='' as $$
 select case when a.role='owner' then 'owner' else m.role end
 from akai.accounts a left join akai.memberships m
 on m.account_id=a.id and m.project_id=p and m.state='active' and m.revoked_at is null
 where a.auth_user_id=auth.uid() and a.github_subject=akai.github_id() and a.state='active'
$$;

create unique index one_pending_invite on akai.invitations(project_id,github_subject) where state='pending';

-- Public RPC surface. Actor comes exclusively from the verified user session.
create function public.akai_access(cmd text, args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 subject text := akai.github_id();
 me akai.accounts;
 inv akai.invitations;
 pid uuid;
 target text;
 member uuid;
 token text;
 response jsonb;
 event_id uuid;
begin
 if subject is null then return jsonb_build_object('status','denied'); end if;
 select * into me from akai.accounts where auth_user_id=uid;
 if found and (me.github_subject<>subject or me.state<>'active') then
  return jsonb_build_object('status','denied');
 end if;

 if cmd in ('inspect','accept','decline') then
  token:=args->>'token';
  if token is null or token !~ '^[a-f0-9]{64}$' then return '{"status":"invalid"}'; end if;
  select project_id into pid from akai.invitations where digest=sha256(convert_to(token,'UTF8'));
  if not found then return '{"status":"invalid"}'; end if;
  perform 1 from akai.projects where id=pid and state='active' for update;
  if not found then return '{"status":"invalid"}'; end if;
  select * into inv from akai.invitations where digest=sha256(convert_to(token,'UTF8')) for update;
  if not found or inv.state<>'pending' or inv.expires_at<=clock_timestamp()
     or not exists(select from akai.accounts where id=inv.issued_by and role='owner' and state='active')
  then return '{"status":"invalid"}'; end if;
  if inv.github_subject<>subject then return '{"status":"wrong_account"}'; end if;
  if cmd='inspect' then
   return jsonb_build_object('status','pending','subject',subject,'role',inv.role,
    'inviter',(select display_name from akai.accounts where id=inv.issued_by),
    'project',(select name from akai.projects where id=pid),'expires',inv.expires_at);
  end if;
  event_id:=inv.id;
  if cmd='accept' then
   insert into akai.accounts(auth_user_id,github_subject,display_name,role,state,can_create)
    values(uid,subject,'GitHub '||subject,'collaborator','active',false)
    on conflict(auth_user_id) do nothing;
   select * into strict me from akai.accounts where auth_user_id=uid and state='active'
     and github_subject=subject and role='collaborator' for update;
   insert into akai.memberships(project_id,account_id,role,state,granted_by)
    values(pid,me.id,inv.role,'active',inv.issued_by)
    on conflict(project_id,account_id) do update set role=excluded.role,state='active',
      granted_by=excluded.granted_by,revoked_at=null;
  end if;
  update akai.invitations set state=case when cmd='accept' then 'accepted' else 'declined' end,
   decided_at=now(),accepted_by=case when cmd='accept' then me.id end where id=inv.id;
  response:=jsonb_build_object('status',case when cmd='accept' then 'accepted' else 'declined' end,'id',pid);
 elsif me.id is null then return '{"status":"denied"}';
 elsif cmd='session' then
  return jsonb_build_object('status','active','role',me.role,'subject',subject,
   'create',me.role='owner' or me.can_create,'projects',coalesce((
   select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'access',akai.access_level(p.id))
   order by p.updated_at desc) from akai.projects p
   where p.state='active' and akai.access_level(p.id) is not null),'[]'));
 elsif cmd='create' then
  if not(me.role='owner' or me.can_create) then return '{"status":"denied"}'; end if;
  if coalesce(length(trim(args->>'name')),0) not between 1 and 100
    or coalesce(length(trim(args->>'goal')),0) not between 1 and 3000
    or coalesce(length(args->>'key'),0) not between 1 and 128 then return '{"status":"invalid"}'; end if;
  pid:=akai.create_project(me.id,args->>'key',trim(args->>'name'),trim(args->>'goal'),'{}','manual');
  return jsonb_build_object('status','created','id',pid);
 elsif me.role='owner' and cmd in ('members','invite','cancel','revoke') then
  pid:=(args->>'project')::uuid;
  perform 1 from akai.projects where id=pid and state='active' for update;
  if not found then return '{"status":"invalid"}'; end if;
  if cmd='members' then
   return jsonb_build_object('status','ok','items',coalesce((select jsonb_agg(to_jsonb(x)) from (
    select m.id,a.github_subject as subject,m.role,'active' as state from akai.memberships m
    join akai.accounts a on m.account_id=a.id where m.project_id=pid and m.state='active' and a.role<>'owner'
    union all select id,github_subject,role,'pending' from akai.invitations
    where project_id=pid and state='pending' and expires_at>now()) x),'[]'));
  elsif cmd='invite' then
   target:=args->>'subject';
   if target is null or target !~ '^[1-9][0-9]{0,19}$' or target=subject
     or coalesce(args->>'role','') not in ('viewer','editor')
     or coalesce(args->>'hours','') not in ('1','24','72')
   then return '{"status":"invalid"}'; end if;
   if exists(select from akai.memberships m join akai.accounts a on a.id=m.account_id
     where m.project_id=pid and a.github_subject=target and m.state='active')
   then return '{"status":"already_active"}'; end if;
   token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   update akai.invitations set state='revoked',decided_at=now()
    where project_id=pid and github_subject=target and state='pending';
   insert into akai.invitations(project_id,github_subject,digest,role,issued_by,expires_at,state)
    values(pid,target,sha256(convert_to(token,'UTF8')),args->>'role',me.id,
    now()+make_interval(hours=>(args->>'hours')::int),'pending') returning id into event_id;
   response:=jsonb_build_object('status','issued','token',token);
  elsif cmd='cancel' then
   update akai.invitations set state='revoked',decided_at=now()
    where project_id=pid and id=(args->>'id')::uuid and state='pending' returning id into event_id;
  else
   update akai.memberships set state='revoked',revoked_at=now() where project_id=pid
    and id=(args->>'id')::uuid and account_id<>me.id and state='active' returning id,account_id into event_id,member;
   update akai.invitations set state='revoked',decided_at=now() where project_id=pid and state='pending'
    and github_subject=(select github_subject from akai.accounts where id=member);
  end if;
  if event_id is null then return '{"status":"invalid"}'; end if;
 else return '{"status":"denied"}';
 end if;
 insert into akai.audit_events(project_id,actor_kind,actor_ref,action,entity_kind,entity_id,outcome,request_id,detail)
 values(pid,'human',uid::text,cmd,case when cmd='revoke' then 'membership' else 'invitation' end,
 event_id,'success',gen_random_uuid(),'{}');
 return coalesce(response,'{"status":"revoked"}'::jsonb);
end $$;
revoke all on function public.akai_access(text,jsonb) from public,anon;
grant execute on function public.akai_access(text,jsonb) to authenticated;
