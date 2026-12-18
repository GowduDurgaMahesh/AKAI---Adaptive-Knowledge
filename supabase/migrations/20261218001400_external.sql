-- Single task engine for interactive and scoped callers. Client identity is
-- supplied only by akai_client after checking the key, scope and project.
alter table akai.client_keys add column workspace smallint check(workspace between 1 and 6),
 add column calls integer not null default 0, add column connection_id uuid,
 add foreign key(project_id,connection_id) references akai.connections(project_id,id);
alter table akai.connections add column binding text;
create index client_tasks on akai.tasks(client_id,state);
create function akai.dispatch_task(proof text,cmd text,args jsonb,client uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me akai.accounts; p akai.projects; t akai.tasks; op akai.operations; r akai.provider_routes;
 s akai.secrets; k text; h text; pid uuid; tid uuid; wid uuid; ids uuid[]:='{}';
 b text; lim int; day0 timestamptz:=date_trunc('day',now(),'UTC');
 spec jsonb; full_bucket boolean:=false;
begin
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
  and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 if client is not null then
  if cmd not in ('routes','submit','resume','claim','finish','unknown','status') then return '{"error":403}'; end if;
  me.id:=client; me.role:='collaborator';
 else
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active'
  and github_subject=akai.github_id();
 if not found then return '{"error":403}'; end if;

 end if;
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
  if client is null and me.role<>'owner' and akai.access_level((args->>'project')::uuid) is distinct from 'editor' then return '{"error":403}'; end if;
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
 if not found or (client is null and coalesce(akai.access_level(pid),'') not in ('editor','owner')) then return '{"error":404}'; end if;
 if cmd='list' then
  return jsonb_build_object('tasks',coalesce((select jsonb_agg(x) from
   (select id,state,stage,updated_at from akai.tasks where project_id=pid and ((case when client is null then actor_id=me.id else client_id=client end) or me.role='owner')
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
   insert into akai.tasks(project_id,goal,constraints,mode,actor_id,client_id,state,stage,checkpoint)
    values(pid,args->>'goal',args-'key'-'goal',args->>'mode',case when client is null then me.id end,client,'queued','intake',
    jsonb_build_object('revision',p.current_revision_id,'reason','queued')) returning * into t;
  else
   select * into t from akai.tasks where id=tid and (case when client is null then actor_id=me.id else client_id=client end) for update;
   if not found or ((t.constraints->>'workspace')::int>1 and not akai.docs_ready(pid,p.current_revision_id)) or t.state not in ('paused','blocked') or t.version<>(args->>'version')::int
    or (t.checkpoint->>'revision')::uuid is distinct from p.current_revision_id
    or exists(select from akai.operations where task_id=t.id and state in ('running','reconciling','queued'))
   then return '{"error":409}'; end if;
   update akai.tasks set state='queued',checkpoint=checkpoint||'{"reason":"queued"}'::jsonb where id=t.id;
  end if;
  insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result,task_id)
   values(pid,me.id::text,k,h,cmd,'queued','{}',0,now(),'{}',t.id) returning * into op;
  return jsonb_build_object('id',t.id,'operation',op.id);
 end if;

 select * into t from akai.tasks where id=tid and ((case when client is null then actor_id=me.id else client_id=client end) or me.role='owner') for update;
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
  if (case when client is null then t.actor_id else t.client_id end) is distinct from me.id or t.state<>'queued' or op.state<>'queued'
    or op.attempts<>0 then return '{"error":409}'; end if;
  update akai.operations set state='blocked' where id=op.id;
  update akai.tasks set state='paused',checkpoint=checkpoint||'{"reason":"not_dispatched"}'::jsonb where id=tid;
  return '{"ok":true}';
 end if;
 if cmd='claim' then
  if (case when client is null then t.actor_id else t.client_id end) is distinct from me.id or t.state<>'queued' or op.state<>'queued' then return '{"error":409}'; end if;
  if (t.checkpoint->>'revision')::uuid is distinct from p.current_revision_id then
   k:='revision_changed';
  elsif (t.constraints->>'workspace')::int>1 and
   not akai.docs_ready(pid,p.current_revision_id) then
   k:='documents_required';
  elsif (t.constraints->>'workspace')::int>2 and not akai.design_ready(p.current_revision_id) then
   k:='design_required';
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

revoke all on function akai.dispatch_task(text,text,jsonb,uuid) from public,anon,authenticated;
create or replace function akai.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language sql security definer set search_path='' as $$
 select akai.dispatch_task(proof,cmd,args,null)
$$;
create function public.akai_client(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 pid uuid:=(args->>'pid')::uuid; k akai.client_keys; p akai.projects; t akai.tasks;
 body jsonb:=args->'body'; result jsonb; link akai.connections; act text:=args->>'scope';
begin
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
 and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}';end if;
 select * into p from akai.projects where id=pid and state='active' for share;
 if not found then return '{"error":404}';end if;
 select * into k from akai.client_keys where project_id=pid and digest=decode(args->>'digest','hex')
 and revoked_at is null and expires_at>clock_timestamp() and workspace is not null for update;
 if not found or not exists(select from akai.accounts where id=k.owner_id and state='active' and role='owner') then return '{"error":401}';end if;
 if act is null or not (act=any(k.scopes)) or not (
 (act in ('submit','resume') and cmd in (act,'poll','routes','claim','finish','unknown'))
 or (act in ('status','knowledge') and cmd=act)) then return '{"error":403}';end if;
 if k.connection_id is not null then
  select * into link from akai.connections where id=k.connection_id and project_id=pid and state='connected' for share;
  if not found or link.binding is distinct from args->'bindings'->>link.kind then return '{"error":403}';end if;
 end if;
 if cmd in ('submit','routes') then
  if (body->>'project')::uuid is distinct from pid or (cmd='submit' and (body->>'workspace')::int is distinct from k.workspace)
   then return '{"error":403}';end if;
 elsif cmd<>'knowledge' then
  select * into t from akai.tasks where project_id=pid and id=(body->>'task')::uuid and client_id=k.id;
  if not found then return '{"error":404}';end if;
  if (t.checkpoint->>'revision')::uuid is distinct from p.current_revision_id then return '{"error":409}';end if;
 end if;
 if cmd=act then
  if k.calls>=k.request_limit then return '{"error":429}';end if;
  update akai.client_keys set calls=calls+1,last_used_at=clock_timestamp() where id=k.id;
 end if;
 if cmd='knowledge' then
  select jsonb_build_object('body',d.body,'sha256',d.sha256,'version',d.version) into result
  from akai.document_versions d join akai.releases r on r.project_id=d.project_id and r.evidence->>'memory'=d.id::text
  where d.project_id=pid and d.kind='memory' and d.verified_at is not null and r.revision_id=p.current_revision_id
   and r.state='verified' and r.id=akai.live_release(r.target) order by d.version desc limit 1;
  return coalesce(result,'{"error":404}'::jsonb);
 end if;
 result:=akai.dispatch_task(proof,case when cmd='poll' then 'status' else cmd end,body,k.id);
 if cmd='status' and not result?'error' then
  result:=result||jsonb_build_object('approval',(select case when state='pending' and expires_at<=now() then 'expired' else state end
   from akai.approvals where project_id=pid and (task_id=t.id or (k.workspace=6 and revision_id=p.current_revision_id and action='publish')) order by created_at desc limit 1));
 end if;
 return result;
end $$;
revoke all on function public.akai_client(text,text,jsonb) from public,authenticated;
grant execute on function public.akai_client(text,text,jsonb) to anon;

alter function public.akai_routing(text,text,jsonb) rename to routing_v13;
alter function public.routing_v13(text,text,jsonb) set schema akai;
revoke all on function akai.routing_v13(text,text,jsonb) from public,anon,authenticated;
create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 pid uuid; me akai.accounts; item uuid; fresh boolean; link akai.connections; affected uuid[];
 kind0 text:=args->>'kind'; cid uuid; valid_until timestamptz;
begin
 if cmd not in ('accessPanel','issueKey','revokeKey','rotateMaster','revokeMaster','checkMaster','connect','disconnect','linkState')
 then return akai.routing_v13(proof,cmd,args);end if;
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
 and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}';end if;
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active'
 and github_subject=akai.github_id() and role='owner';
 if not found then return '{"error":403}';end if;
 pid:=(args->>'project')::uuid;
 perform from akai.projects where id=pid and state='active' for update;
 if not found then return '{"error":404}';end if;
 fresh:=exists(select from auth.sessions where user_id=me.auth_user_id and id::text=auth.jwt()->>'session_id'
 and created_at>now()-interval '5 minutes');
 if cmd='accessPanel' then
  return jsonb_build_object('fresh',fresh,
   'master',(select jsonb_build_object('prefix',prefix,'expires_at',expires_at) from akai.master_keys where owner_id=me.id and revoked_at is null),
   'keys',coalesce((select jsonb_agg(x) from (select id,prefix,scopes,workspace,request_limit,calls,expires_at,revoked_at,last_used_at,connection_id
   from akai.client_keys where project_id=pid and owner_id=me.id order by created_at desc)x),'[]'),
   'links',coalesce((select jsonb_agg(x) from (select c.id,c.kind,c.state,c.verified_at,c.binding,
    (select count(*) from akai.tasks t join akai.client_keys k on k.id=t.client_id where k.connection_id=c.id and t.state in ('queued','paused','running','blocked')) as affected
    from akai.connections c where project_id=pid and external_id='operator')x),'[]'));
 end if;
 if cmd in ('rotateMaster','revokeMaster','checkMaster') then
  if not fresh then return '{"error":403}';end if;
  perform from akai.accounts where id=me.id for update;
  if cmd='checkMaster' then
   if not exists(select from akai.master_keys where owner_id=me.id and digest=decode(args->>'digest','hex') and expires_at>now() and revoked_at is null)
    then return '{"error":403}';end if;
   return '{"valid":true}';
  end if;
  update akai.master_keys set revoked_at=now() where owner_id=me.id and revoked_at is null;
  if cmd='rotateMaster' then
   insert into akai.master_keys(owner_id,prefix,digest,expires_at) values(me.id,args->>'prefix',decode(args->>'digest','hex'),now()+interval '30 days');
  end if;
  return '{"ok":true}';
 end if;
 if cmd='issueKey' then
  cid:=(args->>'connection')::uuid;
  if cid is not null and not exists(select from akai.connections where project_id=pid and id=cid and state='connected')
   then return '{"error":409}';end if;
  insert into akai.client_keys(project_id,owner_id,prefix,digest,workspace,scopes,request_limit,expires_at,connection_id)
  values(pid,me.id,args->>'prefix',decode(args->>'digest','hex'),(args->>'workspace')::int,
   array(select jsonb_array_elements_text(args->'scopes')),(args->>'limit')::int,now()+make_interval(days=>(args->>'days')::int),cid) returning id into item;
  return jsonb_build_object('id',item);
 end if;
 if cmd='revokeKey' then
  update akai.client_keys set revoked_at=coalesce(revoked_at,now()) where project_id=pid and owner_id=me.id and id=(args->>'id')::uuid returning id into item;
  if not found then return '{"error":404}';end if;
 else
  select * into link from akai.connections where project_id=pid and kind=kind0 and external_id='operator';
  if cmd='linkState' then return jsonb_build_object('state',link.state,'binding',link.binding,'version',link.verified_at);end if;
  if cmd='connect' then
   if link.verified_at is distinct from (args->>'version')::timestamptz or (link.state='connected' and link.binding is distinct from args->>'binding')
    then return '{"error":409}';end if;
   insert into akai.connections(project_id,kind,external_id,scopes,state,verified_at,binding)
    values(pid,kind0,'operator',array['probe'],'connected',clock_timestamp(),args->>'binding')
    on conflict(project_id,kind,external_id) do update set state='connected',verified_at=clock_timestamp(),binding=excluded.binding;
   return '{"ok":true}';
  end if;
  if link.id is null then return '{"error":404}';end if;
  update akai.connections set state='revoked',verified_at=clock_timestamp() where id=link.id;
  update akai.client_keys set revoked_at=now() where connection_id=link.id and revoked_at is null;
 end if;
 select array_agg(t.id) into affected from akai.tasks t join akai.client_keys k on t.client_id=k.id
 where (k.id=item or k.connection_id=link.id) and t.project_id=pid and t.state in ('queued','paused');
 update akai.operations set state='cancelled' where task_id=any(affected) and state='queued';
 update akai.tasks set state='cancelled',checkpoint=checkpoint||'{"reason":"access_revoked"}' where id=any(affected);
 return '{"ok":true}';
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
