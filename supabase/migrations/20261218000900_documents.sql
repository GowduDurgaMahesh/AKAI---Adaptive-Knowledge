alter table akai.projects add column review_epoch integer not null default 0;
alter table akai.sources add column reviews jsonb not null default '[]';
create function akai.docs_ready(pid uuid,rid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from akai.projects p join akai.revisions r on r.id=p.current_revision_id
 where p.id=pid and r.id=rid and p.state='active' and r.snapshot->>'approved'='true'
 and (r.snapshot->>'brief')::int=p.intake_version and (r.snapshot->>'epoch')::int=p.review_epoch
 and (select count(*) from akai.revision_docs where revision_id=rid)=6
 and not exists(select from akai.sources where project_id=pid and state='conflicting'))
$$;
revoke all on function akai.docs_ready(uuid,uuid) from public,anon,authenticated;
create or replace function akai.require_documents() returns trigger language plpgsql set search_path='' as $$
begin
 if new.workspace>1 and not akai.docs_ready(new.project_id,new.revision_id) then
 raise exception 'valid current documents required'; end if;
 return new;
end $$;

alter function public.akai_routing(text,text,jsonb) rename to routing_v8;
alter function public.routing_v8(text,text,jsonb) set schema akai;
revoke all on function akai.routing_v8(text,text,jsonb) from public,anon,authenticated;

create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 pid uuid; rid uuid; tid uuid; did uuid; sid uuid; topic uuid; me akai.accounts; p akai.projects;
 item jsonb; snap jsonb; result jsonb; digest0 text; part text; ord int:=0; issues jsonb:='[]';
 stage int; allowed boolean; action text:=args->>'action'; q text:=coalesce(args->>'q','');
begin
 if cmd not in ('docs','writeDocs','knowledge','search','resume','claim','submit') then
  return akai.routing_v8(proof,cmd,args); end if;
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
 and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active' and github_subject=akai.github_id();
 if not found then return '{"error":403}'; end if;
 if cmd in ('claim','resume') then
  select project_id,(constraints->>'workspace')::int into pid,stage from akai.tasks
   where id=(args->>'task')::uuid and actor_id=me.id;
 else pid:=(args->>'project')::uuid; stage:=(args->>'workspace')::int; end if;
 if coalesce(akai.access_level(pid),'') not in ('owner','editor') then return '{"error":404}'; end if;
 if cmd in ('knowledge','writeDocs') then
  select * into p from akai.projects where id=pid and state='active' for update;
 else select * into p from akai.projects where id=pid and state='active' for share; end if;
 if p.id is null then return '{"error":404}'; end if;
 rid:=p.current_revision_id;
 if cmd in ('claim','resume','submit') then
  if stage>1 and not akai.docs_ready(pid,rid) then
   if cmd='claim' then
    result:=akai.routing_v8(proof,cmd,args||'{"candidates":[]}'::jsonb);
    if result?'pause' then
     update akai.tasks set checkpoint=checkpoint||'{"reason":"documents_required"}' where id=(args->>'task')::uuid;
     return '{"pause":"documents_required"}'; end if;
    return result;
   elsif cmd='resume' then return '{"error":409}'; end if;
  end if;
  return akai.routing_v8(proof,cmd,args);
 end if;
 if cmd='docs' then
  rid:=coalesce((args->>'revision')::uuid,rid);
  select snapshot into snap from akai.revisions where project_id=pid and id=rid;
  if rid is not null and not found then return '{"error":404}'; end if;
  return jsonb_build_object('base',p.current_revision_id,'revision',rid,'name',p.name,'brief',p.intake_version,
   'current',coalesce((snap->>'brief')::int=p.intake_version,false),'ready',akai.docs_ready(pid,rid),
   'conflicts',(select count(*) from akai.sources where project_id=pid and state='conflicting'),
   'issues',coalesce(snap->'issues','[]'),'docs',coalesce((select jsonb_agg(jsonb_build_object(
    'kind',d.kind,'body',d.body,'version',d.version,'sha256',d.sha256) order by array_position(
    array['prd','trd','app_flow','ui_ux_brief','backend_schema','implementation_plan'],d.kind))
    from akai.revision_docs l join akai.document_versions d on l.document_id=d.id where l.revision_id=rid),'[]'),
   'history',coalesce((select jsonb_agg(h) from (select id,created_at from akai.revisions
    where project_id=pid and snapshot?'brief' order by created_at desc limit 60) h),'[]'));
 end if;
 if cmd='search' then
  return jsonb_build_object('items',coalesce((select jsonb_agg(h) from (
    select s.id,s.origin,s.source_version as version,s.retrieved_at as date,s.digest,s.state,t.title as topic,t.gap,
    x.ordinal,x.body from akai.passages x join akai.sources s on s.id=x.source_id join akai.topics t on t.id=x.topic_id
    where x.project_id=pid and (q='' or x.search_vector @@ plainto_tsquery('simple'::regconfig,q))
    order by (s.state='conflicting') desc,s.created_at desc,x.ordinal limit 50 offset coalesce((args->>'offset')::int,0)) h),'[]'));
 end if;
 if rid is distinct from (args->>'base')::uuid then return '{"error":409}'; end if;
 select task_id,snapshot into tid,snap from akai.revisions where id=rid;
 if cmd='knowledge' then
  if tid is null then return '{"error":409}'; end if;
  if action='import' then
   digest0:=encode(sha256(convert_to(regexp_replace(trim(args->>'text'),'[[:space:]]+',' ','g'),'UTF8')),'hex');
   select id into sid from akai.sources where project_id=pid and digest=digest0 limit 1;
   if found then return jsonb_build_object('id',sid,'duplicate',true); end if;
   insert into akai.sources(project_id,origin,retrieved_at,source_version,digest,state)
    values(pid,args->>'origin',now(),args->>'version',digest0,'unverified') returning id into sid;
   insert into akai.topics(project_id,task_id,title,state) values(pid,tid,args->>'topic','pending') returning id into topic;
   for part in select jsonb_array_elements_text(args->'parts') loop
    ord:=ord+1;
    insert into akai.passages(project_id,source_id,topic_id,ordinal,body,digest)
    values(pid,sid,topic,ord,part,encode(sha256(convert_to(part,'UTF8')),'hex'));
   end loop;
   return jsonb_build_object('id',sid,'duplicate',false);
  end if;
  sid:=(args->>'source')::uuid;
  update akai.sources set state=case when action='dispute' then 'conflicting' else 'unverified' end,
   reviews=reviews||jsonb_build_array(jsonb_build_object('actor',me.id,'time',now(),'action',action,'reason',args->>'reason'))
   where id=sid and project_id=pid and ((action='dispute' and state<>'conflicting') or (action='resolve' and state='conflicting'));
  if not found then return '{"error":409}'; end if;
  update akai.topics set state=case when action='dispute' then 'conflicting' else 'pending' end,gap=args->>'reason'
   where id in(select topic_id from akai.passages where source_id=sid);
  update akai.projects set review_epoch=review_epoch+1 where id=pid;
  return '{"ok":true}';
 end if;
 if (args->>'brief')::int is distinct from p.intake_version then return '{"error":409}'; end if;
 if action='generate' then
  tid:=(args->>'task')::uuid;
  if not exists(select from akai.tasks where id=tid and project_id=pid and actor_id=me.id and state='complete'
   and (constraints->>'briefVersion')::int=p.intake_version) then return '{"error":409}'; end if;
 elsif (snap->>'brief')::int is distinct from p.intake_version then return '{"error":409}'; end if;
 for item in select jsonb_array_elements(args->'docs') loop issues:=issues||(item->'issues'); end loop;
 allowed:=action='validate' and issues='[]'::jsonb and not exists(select from akai.sources where project_id=pid and state='conflicting');
 if action='validate' and not allowed then return '{"error":409}'; end if;
 snap:=jsonb_build_object('brief',p.intake_version,'epoch',p.review_epoch,'approved',allowed,'issues',issues,
  'reviewer',me.id,'design','pending','source','pending','dependencies',(select jsonb_object_agg(d->>'kind',d->'depends') from jsonb_array_elements(args->'docs') d));
 insert into akai.revisions(project_id,task_id,parent_id,manifest_hash,snapshot)
 values(pid,tid,rid,encode(sha256(convert_to(jsonb_build_array(rid,snap,args->'docs')::text,'UTF8')),'hex'),snap) returning id into rid;
 for item in select jsonb_array_elements(args->'docs') loop
  digest0:=encode(sha256(convert_to(item->>'body','UTF8')),'hex');
  select id into did from akai.document_versions where project_id=pid and kind=item->>'kind' and sha256=digest0 limit 1;
  if did is null then
   insert into akai.document_versions(project_id,kind,version,body,sha256,author_id)
    select pid,item->>'kind',coalesce(max(version),0)+1,item->>'body',digest0,me.id from akai.document_versions
    where project_id=pid and kind=item->>'kind' returning id into did;
  end if;
  insert into akai.revision_docs(project_id,revision_id,document_id,kind) values(pid,rid,did,item->>'kind');
  insert into akai.requirements(project_id,revision_id,code,description,workspace,acceptance,state)
   values(pid,rid,item->>'kind',item->>'depends',(item->>'workspace')::int,item->>'acceptance',case when allowed then 'ready' else 'pending' end);
 end loop;
 update akai.projects set current_revision_id=rid where id=pid;
 return jsonb_build_object('revision',rid);
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
