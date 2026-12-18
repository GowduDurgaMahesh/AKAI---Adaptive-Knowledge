alter table akai.artifacts add column source_bundle jsonb;
create unique index unique_w3 on akai.artifacts(project_id,revision_id,sha256) where kind='source-zip';
alter function public.akai_routing(text,text,jsonb) rename to routing_v10;
alter function public.routing_v10(text,text,jsonb) set schema akai;
revoke all on function akai.routing_v10(text,text,jsonb) from public,anon,authenticated;

create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 pid uuid; p akai.projects; me akai.accounts; r akai.revisions; o akai.operations;
 a akai.artifacts; run uuid; key0 text; h text; payload0 jsonb; ready boolean;
begin
 if cmd not in ('code','bundle','reserveDelivery','finishDelivery','checkDelivery') then
  return akai.routing_v10(proof,cmd,args); end if;
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
 and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active' and github_subject=akai.github_id();
 if not found then return '{"error":403}'; end if;
 pid:=(args->>'project')::uuid;
 if coalesce(akai.access_level(pid),'') not in ('owner','editor') then return '{"error":404}'; end if;
 select * into p from akai.projects where id=pid and state='active' for update;
 if not found then return '{"error":404}'; end if;
 select * into r from akai.revisions where id=p.current_revision_id;
 ready:=akai.docs_ready(pid,r.id) and akai.design_ready(r.id);
 if cmd='code' then
  return jsonb_build_object('ready',ready,'base',r.id,'owner',me.role='owner','layout',r.snapshot->'design'->'layout',
   'items',coalesce((select jsonb_agg(t.item) from (
    select f.source_bundle||jsonb_build_object('id',f.id,'sha256',f.sha256,'created',f.created_at,'revision',f.revision_id,
    'delivery',(select result from akai.operations where project_id=pid and actor_ref='w3-delivery' and dedup_key=f.id::text and state='complete')) as item
    from akai.artifacts f where f.project_id=pid and f.kind='source-zip'
    order by f.created_at desc limit 20) t),'[]'));
 end if;
 if cmd='bundle' then
  if not ready or r.id is distinct from (args->>'base')::uuid then return '{"error":409}'; end if;
  h:=args->>'sha256';
  select * into a from akai.artifacts where project_id=pid and revision_id=r.id and kind='source-zip' and sha256=h;
  if found then return jsonb_build_object('id',a.id); end if;
  insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result,task_id)
  values(pid,'w3-build',h,h,'manual','complete',jsonb_build_object('actor',me.id),1,now(),'{}',r.task_id) returning * into o;
  insert into akai.runs(project_id,task_id,revision_id,workspace,attempt,state,operation_id,details,started_at,ended_at)
  select pid,r.task_id,r.id,3,coalesce(max(attempt),0)+1,'complete',o.id,args->'checks',now(),now()
  from akai.runs where project_id=pid and task_id=r.task_id and workspace=3 returning id into run;
  insert into akai.artifacts(project_id,run_id,revision_id,kind,external_ref,sha256,source_bundle)
  values(pid,run,r.id,'source-zip','urn:sha256:'||h,h,args-'project'-'base'-'sha256') returning * into a;
  return jsonb_build_object('id',a.id);
 end if;
 if me.role<>'owner' then return '{"error":403}'; end if;
 select * into a from akai.artifacts where project_id=pid and id=(args->>'artifact')::uuid and kind='source-zip';
 if not found or a.source_bundle->>'manualOnly'<>'false' then return '{"error":409}'; end if;
 key0:=a.id::text;
 select * into o from akai.operations where project_id=pid and actor_ref='w3-delivery' and dedup_key=key0 for update;
 if cmd='finishDelivery' then
  if o.id is null or o.payload->>'lease' is distinct from args->>'lease' or o.state<>'running' then return '{"error":409}'; end if;
  update akai.operations set state='complete',result=args->'result',external_id=args->'result'->>'commit',lease_until=null where id=o.id;
  return args->'result';
 end if;
 if not ready or r.id is distinct from a.revision_id or r.id is distinct from (args->>'base')::uuid then return '{"error":409}'; end if;
 if cmd='checkDelivery' then
  if o.id is null or o.payload->>'lease' is distinct from args->>'lease' or o.state<>'running' or o.lease_until<=clock_timestamp() then return '{"error":409}'; end if;
  return '{"ok":true}';
 end if;
 payload0:=jsonb_build_object('actor',me.id,'repo',args->>'repo','expected',args->>'expected','lease',gen_random_uuid());
 h:=encode(sha256(convert_to((payload0-'lease')::text,'UTF8')),'hex');
 if o.id is not null then
  if h<>o.request_hash then return '{"error":409}'; end if;
  if o.state='complete' then return jsonb_build_object('prior',o.result); end if;
  if o.lease_until>clock_timestamp() then return '{"error":409}'; end if;
  update akai.operations set payload=payload0,attempts=attempts+1,lease_until=now()+interval '120 seconds' where id=o.id;
 else
  insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result,lease_until,task_id)
  values(pid,'w3-delivery',key0,h,'github','running',payload0,1,now(),'{}',now()+interval '120 seconds',r.task_id);
 end if;
 return jsonb_build_object('lease',payload0->>'lease');
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
