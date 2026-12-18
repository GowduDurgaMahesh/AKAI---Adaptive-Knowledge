-- The Worker authenticates with a second, random capability in addition to the user's JWT.
-- Install its SHA-256 verifier, never the capability itself, through trusted setup.
create unique index one_worker_verifier on akai.secrets(purpose)
 where purpose='worker-verifier' and revoked_at is null;
create function akai.install_worker_verifier(hex_digest text) returns void
language plpgsql set search_path='' as $$
begin
 if hex_digest is null or hex_digest !~ '^[a-f0-9]{64}$' then raise exception 'invalid verifier'; end if;
 update akai.secrets set revoked_at=now() where purpose='worker-verifier' and revoked_at is null;
 insert into akai.secrets(ciphertext,nonce,key_version,purpose)
 values(decode(hex_digest,'hex'),uuid_send(gen_random_uuid()),0,'worker-verifier');
end $$;
revoke all on function akai.install_worker_verifier(text) from public,anon,authenticated;
alter table akai.operations add column task_id uuid,
 add foreign key(project_id,task_id) references akai.tasks(project_id,id);
create index op_task on akai.operations(task_id);
create index actor_tasks on akai.tasks(actor_id,updated_at desc);
create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me akai.accounts; p akai.projects; t akai.tasks; op akai.operations; r akai.provider_routes;
 s akai.secrets; k text; h text; pid uuid; tid uuid; wid uuid; ids uuid[]:='{}';
 b text; lim int; day0 timestamptz:=date_trunc('day',now(),'UTC');
 spec jsonb; full_bucket boolean:=false;
begin
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
  and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active'
  and github_subject=akai.github_id();
 if not found then return '{"error":403}'; end if;

 if cmd in ('save','disable') then
  if me.role<>'owner' then return '{"error":403}'; end if;
  perform pg_advisory_xact_lock(284141);
  if cmd='disable' then
   select * into r from akai.provider_routes where id=(args->>'route')::uuid and active for update;
   if not found then return '{"error":404}'; end if;
   update akai.provider_routes set active=false where id=r.id;
   update akai.secrets set revoked_at=now() where id=r.secret_id;
   return '{"disabled":true}';
  end if;
  -- Only one active entry per slot and priority (workspace number for overrides).
  for r in select * from akai.provider_routes where active and slot=args->>'slot'
   and workspace is not distinct from (args->>'workspace')::smallint
   and (slot<>'backup' or priority=(args->>'priority')::int) for update loop
   update akai.provider_routes set active=false where id=r.id;
   update akai.secrets set revoked_at=now() where id=r.secret_id;
  end loop;
  insert into akai.secrets(ciphertext,nonce,key_version,purpose)
   values(decode(args->>'cipher','hex'),decode(args->>'nonce','hex'),1,'provider') returning * into s;
  insert into akai.provider_routes(id,provider,model,slot,workspace,secret_id,priority,eligibility,privacy_class,checked_at,active)
   values((args->>'route')::uuid,args->>'provider',args->>'model',args->>'slot',(args->>'workspace')::smallint,
    s.id,(args->>'priority')::int,'unknown',args->>'privacy',now(),true) returning * into r;
  return jsonb_build_object('id',r.id);
 elsif cmd='routes' then
  if me.role<>'owner' and akai.access_level((args->>'project')::uuid) is distinct from 'editor' then return '{"error":403}'; end if;
  return jsonb_build_object('routes',coalesce((select jsonb_agg(jsonb_build_object('id',id,
    'provider',provider,'model',model,'slot',slot,'workspace',workspace,'priority',priority,'privacy',privacy_class,'charged',coalesce((select used+reserved from akai.quota_windows where bucket='account:'||provider and window_start=day0),0))
    order by case slot when 'workspace' then 0 when 'primary' then 1 when 'gateway' then 2 else 3 end,priority,id)
    from akai.provider_routes where active),'[]'));
 end if;
 if cmd in ('submit','list') then pid:=(args->>'project')::uuid;
 else
  tid:=(args->>'task')::uuid;
  select project_id into pid from akai.tasks where id=tid;
 end if;
 select * into p from akai.projects where id=pid and state='active' for share;
 if not found or coalesce(akai.access_level(pid),'') not in ('editor','owner') then return '{"error":404}'; end if;
 if cmd='list' then
  return jsonb_build_object('tasks',coalesce((select jsonb_agg(x) from
   (select id,state,stage,updated_at from akai.tasks where project_id=pid and (actor_id=me.id or me.role='owner')
    order by updated_at desc limit 30) x),'[]'));
 end if;
 if cmd in ('submit','resume') then
  k:=args->>'key';
  h:=encode(sha256(convert_to((args-'key')::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(me.id::text||pid::text||k,0));
  select * into op from akai.operations where project_id=pid and actor_ref=me.id::text and dedup_key=k;
  if found then
   if op.request_hash<>h or op.kind<>cmd then return '{"error":409}'; end if;
   return jsonb_build_object('id',op.task_id,'operation',op.id,'replay',true);
  end if;
  if cmd='submit' then
   insert into akai.tasks(project_id,goal,constraints,mode,actor_id,state,stage,checkpoint)
    values(pid,args->>'goal',args-'key'-'goal',args->>'mode',me.id,'queued','intake',
    jsonb_build_object('revision',p.current_revision_id,'reason','queued')) returning * into t;
  else
   select * into t from akai.tasks where id=tid and actor_id=me.id for update;
   if not found or t.state not in ('paused','blocked') or t.version<>(args->>'version')::int
    or (t.checkpoint->>'revision')::uuid is distinct from p.current_revision_id
    or exists(select from akai.operations where task_id=t.id and state in ('running','reconciling','queued'))
   then return '{"error":409}'; end if;
   update akai.tasks set state='queued',checkpoint=checkpoint||'{"reason":"queued"}'::jsonb where id=t.id;
  end if;
  insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result,task_id)
   values(pid,me.id::text,k,h,cmd,'queued','{}',0,now(),'{}',t.id) returning * into op;
  return jsonb_build_object('id',t.id,'operation',op.id);
 end if;

 select * into t from akai.tasks where id=tid and (actor_id=me.id or me.role='owner') for update;
 if not found then return '{"error":404}'; end if;
 select * into op from akai.operations where task_id=tid order by created_at desc limit 1 for update;
 if not found then return '{"error":404}'; end if;
 if cmd='status' then
  if op.state='running' and op.lease_until<clock_timestamp() then
   update akai.operations set state='reconciling' where id=op.id;
   update akai.tasks set state='blocked',checkpoint=checkpoint||'{"reason":"uncertain"}'::jsonb where id=tid returning * into t;
  end if;
  return jsonb_build_object('id',tid,'project',pid,'state',t.state,'version',t.version,'stage',t.stage,'checkpoint',t.checkpoint,
    'output',op.result->>'output','operation',op.id,'workspace',t.constraints->'workspace');
 end if;
 if op.id is distinct from (args->>'operation')::uuid then return '{"error":409}'; end if;
 if cmd='recover' then
  if t.actor_id is distinct from me.id or t.state<>'queued' or op.state<>'queued'
    or op.attempts<>0 then return '{"error":409}'; end if;
  update akai.operations set state='blocked' where id=op.id;
  update akai.tasks set state='paused',checkpoint=checkpoint||'{"reason":"not_dispatched"}'::jsonb where id=tid;
  return '{"ok":true}';
 end if;
 if cmd='claim' then
  if t.actor_id is distinct from me.id or t.state<>'queued' or op.state<>'queued' then return '{"error":409}'; end if;
  if (t.checkpoint->>'revision')::uuid is distinct from p.current_revision_id then
   k:='revision_changed';
  elsif (t.constraints->>'workspace')::int>1 and
   (select count(*) from akai.revision_docs where revision_id=p.current_revision_id)<>6 then
   k:='documents_required';
  else
   k:='no_eligible_route';
   for spec in select value from jsonb_array_elements(args->'candidates') loop
    select * into r from akai.provider_routes where active and id=(spec->>'id')::uuid
     and (workspace is null or workspace=(t.constraints->>'workspace')::int)
     and (privacy_class='private' or (t.constraints->>'privacy'='public' and coalesce(p.constraints->>'privacy','public')='public'))
     and (t.constraints->'approved') ? id::text for share;
    if not found then continue; end if;
    select * into s from akai.secrets where id=r.secret_id and revoked_at is null and purpose='provider' for share;
    if not found then continue; end if;
    -- Fixed lock order. All three reservations succeed together or are rolled back.
    begin
     ids:='{}';
     foreach b in array array['account:'||r.provider,'project:'||pid,'user:'||me.id] loop
      lim:=case when b like 'account:%' then (spec->>'limit')::int
        when b like 'project:%' then 30 else 20 end;
      insert into akai.quota_windows(bucket,window_start,window_end,unit,ceiling,reserved,used)
       values(b,day0,day0+interval '24 hours','requests',lim,0,0)
       on conflict(bucket,window_start) do nothing;
      update akai.quota_windows set reserved=reserved+1 where bucket=b and window_start=day0
        and reserved+used<least(ceiling,lim) returning id into wid;
      if not found then raise exception using errcode='P0404'; end if;
      ids:=array_append(ids,wid);
     end loop;
    exception when sqlstate 'P0404' then full_bucket:=true; continue;
    end;
    update akai.operations set state='running',lease_until=now()+interval '90 seconds',
     payload=jsonb_build_object('windows',ids,'route',r.id),attempts=attempts+1 where id=op.id;
    update akai.tasks set state='running',checkpoint=checkpoint||jsonb_build_object('reason','dispatched','route',r.id) where id=tid;
    return jsonb_build_object('id',r.id,'provider',r.provider,'model',r.model,'goal',t.goal,
     'nonce',encode(s.nonce,'hex'),'cipher',encode(s.ciphertext,'hex'));
   end loop;
   if full_bucket then k:='quota'; end if;
  end if;
  update akai.operations set state='blocked' where id=op.id;
  update akai.tasks set state='paused',checkpoint=checkpoint||jsonb_build_object('reason',k) where id=tid;
  return jsonb_build_object('pause',k);
 end if;
 if cmd='unknown' and op.state='running' then
  update akai.operations set state='reconciling' where id=op.id;
  update akai.tasks set state='blocked',checkpoint=checkpoint||'{"reason":"uncertain"}'::jsonb where id=tid;
  return '{"ok":true}';
 end if;
 if (cmd='finish' and op.state='running') or
    (cmd='resolve' and me.role='owner' and op.state='reconciling' and length(trim(args->>'evidence'))>=8) then
  foreach wid in array array(select jsonb_array_elements_text(op.payload->'windows')::uuid) loop
   update akai.quota_windows set reserved=reserved-1,used=used+1 where id=wid;
  end loop;
  k:=case when cmd='resolve' then 'closed_after_review' when args?'output' then 'response_received' else 'provider_rejected' end;
  update akai.operations set state=case when args?'output' then 'complete' else 'failed' end,result=args-'task'-'operation' where id=op.id;
  update akai.tasks set state=case when args?'output' then 'complete' when cmd='resolve' then 'cancelled' else 'paused' end,
    checkpoint=checkpoint||jsonb_build_object('reason',k) where id=tid;
  return '{"ok":true}';
 end if;
 return '{"error":409}';
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
