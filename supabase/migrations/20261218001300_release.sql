-- One approved publication per decision. The isolated site reads only active assets.
create index release_origin on akai.releases(target,created_at desc);
create index decision_inbox on akai.approvals(project_id,created_at desc);
create function akai.fingerprint(body text) returns text language sql immutable strict set search_path='' as $$
 select encode(sha256(convert_to(body,'UTF8')),'hex')
$$;
create function akai.live_release(origin text) returns uuid language sql stable set search_path='' as $$
 select id from akai.releases where target=origin and (state='verified' or
  (state='verifying' and (evidence->>'deadline')::timestamptz>now())) order by created_at desc,id desc limit 1
$$;
revoke all on function akai.live_release(text),akai.fingerprint(text) from public,anon,authenticated;
create function public.akai_site(proof text,origin text,visibility text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('release',r.id,'sha256',a.sha256,'files',a.source_bundle->'files')
 from akai.releases r join akai.artifacts a on a.id=r.artifact_id join akai.projects p on p.id=r.project_id
 where r.id=akai.live_release(origin) and p.state='active' and r.visibility=$3
 and r.evidence->>'binding'=akai.fingerprint(proof) and length(proof)=64),'{}'::jsonb)
$$;
revoke all on function public.akai_site(text,text,text) from public,authenticated;
grant execute on function public.akai_site(text,text,text) to anon;

alter function public.akai_routing(text,text,jsonb) rename to routing_v12;
alter function public.routing_v12(text,text,jsonb) set schema akai;
revoke all on function akai.routing_v12(text,text,jsonb) from public,anon,authenticated;
create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 pid uuid; me akai.accounts; p akai.projects; rev akai.revisions; a akai.artifacts; ap akai.approvals; rel akai.releases;
 doc akai.document_versions; sid uuid; op uuid; prior uuid; scope jsonb; ok boolean; atarget jsonb; ids jsonb;
 origin text; h text; summary text; n int; decision text; cleanup boolean;
begin
 if cmd not in ('inbox','prepare','decide','activate','revert','confirmLive','memory','readback','cleanup') then
  return akai.routing_v12(proof,cmd,args); end if;
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
 and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active' and github_subject=akai.github_id();
 if not found then return '{"error":403}'; end if;
 pid:=(args->>'project')::uuid;
 if coalesce(akai.access_level(pid),'') not in ('owner','editor') then return '{"error":404}'; end if;
 select * into p from akai.projects where id=pid and state='active' for update;
 if not found then return '{"error":404}'; end if;
 if cmd='memory' then
  select * into doc from akai.document_versions where project_id=pid and kind='memory' order by version desc limit 1;
  return jsonb_build_object('id',doc.id,'version',doc.version,'body',doc.body,'sha256',doc.sha256,'checked',doc.verified_at);
 end if;
 if cmd='inbox' then
  return jsonb_build_object('owner',me.role='owner',
   'passages',(select count(*) from akai.passages where project_id=pid),
   'decisions',coalesce((select jsonb_agg(t) from (select id,state,action_hash as hash,payload-'binding' as scope,reason,expires_at
    from akai.approvals where project_id=pid and action='publish' order by created_at desc limit 30)t),'[]'),
   'releases',coalesce((select jsonb_agg(t) from (select id,approval_id,artifact_id,revision_id,state,target,visibility,prior_id,
    id=akai.live_release(target) as active,evidence-'binding' as evidence from akai.releases
    where project_id=pid order by created_at desc limit 30)t),'[]'));
 end if;
 if cmd<>'prepare' and me.role<>'owner' then return '{"error":403}'; end if;
 if cmd='prepare' then
  atarget:=args->'target';
  if atarget is null or atarget->>'zero' is distinct from 'true' then return '{"error":403}'; end if;
  origin:=atarget->>'origin';
  perform pg_advisory_xact_lock(hashtextextended(origin,10));
  prior:=akai.live_release(origin);
  if exists(select from akai.releases where target=origin and (project_id<>pid or (id=prior and
    (visibility<>atarget->>'visibility' or evidence->>'binding'<>atarget->>'binding' or state<>'verified')))) then return '{"error":409}';end if;
  select * into a from akai.artifacts where project_id=pid and id=(args->>'artifact')::uuid;
  if not found or not akai.quality_ready(pid,a.id) then return '{"error":409}';end if;
  select * into rev from akai.revisions where id=a.revision_id;
  select id into sid from akai.operations where project_id=pid and kind='records-1' and payload->>'artifact'=a.id::text order by created_at desc,id desc limit 1;
  cleanup:=coalesce((args->>'cleanup')::boolean,false);
  select coalesce(jsonb_agg(id order by id),'[]') into ids from akai.passages where project_id=pid and cleanup;
  scope:=atarget||jsonb_build_object('artifact',a.id,'revision',rev.id,'sha256',a.sha256,'commit',akai.delivery_sha(a.id),'session',sid,
    'prior',prior,'rollback',case when prior is null then 'Take site offline' else 'Restore previous static release' end,
    'cost',0,'requestedBy',me.id,'passages',jsonb_array_length(ids),'cacheHash',akai.fingerprint(ids::text),'cleanup',cleanup);
  h:=akai.fingerprint(scope::text);
  select * into ap from akai.approvals where project_id=pid and action_hash=h and state='pending' and expires_at>now();
  if not found then
   insert into akai.approvals(project_id,task_id,revision_id,action,payload,action_hash,state,expires_at)
   values(pid,rev.task_id,rev.id,'publish',scope,h,'pending',now()+interval '30 minutes') returning * into ap;
  end if;
  return jsonb_build_object('id',ap.id,'hash',h);
 end if;
 if cmd='decide' then
  select * into ap from akai.approvals where project_id=pid and id=(args->>'approval')::uuid and action='publish' for update;
  if not found or ap.action_hash is distinct from args->>'hash' then return '{"error":409}';end if;
  if ap.state='consumed' and args->>'decision'='approve' then
   return jsonb_build_object('id',(select id from akai.releases where approval_id=ap.id),'replay',true);
  end if;
  if ap.state<>'pending' then return '{"error":409}';end if;
  if args->>'decision'='deny' then
   update akai.approvals set state='denied',decided_at=now(),decided_by=me.id,reason=args->>'reason' where id=ap.id;
   return '{"state":"denied"}';
  end if;
 else
  select * into rel from akai.releases where project_id=pid and id=(args->>'release')::uuid for update;
  if not found then return '{"error":404}';end if;
  select * into ap from akai.approvals where id=rel.approval_id;
 end if;
 scope:=ap.payload; origin:=scope->>'origin';prior:=(scope->>'prior')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(origin,10));
 select * into a from akai.artifacts where id=(scope->>'artifact')::uuid and project_id=pid;
 if cmd in ('readback','cleanup') then
  if rel.state<>'verified' or akai.live_release(origin) is distinct from rel.id or p.current_revision_id<>rel.revision_id then return '{"error":409}'; end if;
  select * into doc from akai.document_versions where project_id=pid and kind='memory' order by version desc limit 1;
  if doc.id is distinct from (rel.evidence->>'memory')::uuid or doc.sha256 is distinct from args->>'sha256'
    or doc.sha256<>akai.fingerprint(doc.body) then return '{"error":409}'; end if;
  if cmd='readback' then
    update akai.document_versions set verified_at=now() where id=doc.id;
    return '{"verified":true}';
  end if;
  if doc.verified_at is null or scope->>'cleanup'<>'true' or not akai.quality_ready(pid,a.id) then return '{"error":409}';end if;
  if rel.evidence?'cleared' then return jsonb_build_object('removed',rel.evidence->'cleared'); end if;
  select coalesce(jsonb_agg(id order by id),'[]') into ids from akai.passages where project_id=pid;
  if akai.fingerprint(ids::text)<>scope->>'cacheHash' then return '{"error":409}'; end if;
  delete from akai.passages where project_id=pid and id in(select value::uuid from jsonb_array_elements_text(ids));
  get diagnostics n=row_count;
  update akai.releases set evidence=evidence||jsonb_build_object('cleared',n) where id=rel.id;
  return jsonb_build_object('removed',n);
 end if;
 if cmd='revert' then
  if rel.state='rolled_back' then return '{"state":"rolled_back"}';end if;
  if rel.state not in ('verified','verifying') or (akai.live_release(origin) is distinct from rel.id and
   not(rel.state='verifying' and akai.live_release(origin) is not distinct from prior)) then return '{"error":409}';end if;
  update akai.releases set state='rolled_back',evidence=evidence||jsonb_build_object('rollbackAt',now()) where id=rel.id;
  update akai.operations set state='cancelled' where id=rel.operation_id;
  return jsonb_build_object('state','rolled_back','restored',akai.live_release(origin));
 end if;
 select id into sid from akai.operations where project_id=pid and kind='records-1' and payload->>'artifact'=a.id::text order by created_at desc,id desc limit 1;
 ok:=coalesce(args->'target' is not null and scope @> (args->'target') and args->'target'->>'zero'='true'
 and ap.action_hash=akai.fingerprint(scope::text) and akai.quality_ready(pid,a.id) and sid::text=scope->>'session'
 and a.sha256=scope->>'sha256' and akai.delivery_sha(a.id) is not distinct from scope->>'commit',false);
 if cmd in ('decide','activate') then
  if cmd='activate' and rel.state<>'queued' then return jsonb_build_object('id',rel.id,'state',rel.state,'replay',true);end if;
  if not ok or ap.expires_at<=now() or akai.live_release(origin) is distinct from prior then
   if cmd='decide' then update akai.approvals set state='expired' where id=ap.id;
   else update akai.releases set state='blocked' where id=rel.id;
    update akai.operations set state='blocked' where id=rel.operation_id;end if;
   return '{"state":"expired"}';
  end if;
  if cmd='decide' then
   if args->>'decision' is distinct from 'approve' then return '{"error":400}';end if;
   update akai.approvals set state='consumed',decided_by=me.id,decided_at=now(),consumed_at=now() where id=ap.id;
   insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result,task_id)
   values(pid,me.id::text,ap.id::text,ap.action_hash,'publish','queued',scope,0,now(),'{}',ap.task_id) returning id into op;
   insert into akai.releases(project_id,artifact_id,revision_id,approval_id,target,visibility,operation_id,prior_id,state,evidence)
   values(pid,a.id,a.revision_id,ap.id,origin,scope->>'visibility',op,prior,'queued',jsonb_build_object('binding',scope->>'binding','sha256',a.sha256)) returning * into rel;
  else
   update akai.operations set state='running',attempts=1 where id=rel.operation_id;
   update akai.releases set state='verifying',provider_ref=id::text,evidence=evidence||jsonb_build_object('deadline',now()+interval '15 minutes')
     where id=rel.id returning * into rel;
  end if;
  return jsonb_build_object('id',rel.id,'state',rel.state);
 end if;
 if rel.state='verified' then return jsonb_build_object('id',rel.id,'state','verified','replay',true);end if;
 if rel.state<>'verifying' then return '{"error":409}';end if;
 if not ok or akai.live_release(origin) is distinct from rel.id or args->>'passed' is distinct from 'true' then
  update akai.releases set state='failed',evidence=evidence||jsonb_build_object('failure','journey or scope check failed') where id=rel.id;
  update akai.operations set state='failed' where id=rel.operation_id;
  return jsonb_build_object('state','failed','restored',akai.live_release(origin));
 end if;
 summary:=concat_ws(E'\n','# PROJECT_KNOWLEDGE.md','', '## Project',p.name,p.goal,
 '## Decisions','Budget INR 0.','Design route '||(select snapshot->'design'->>'status' from akai.revisions where id=rel.revision_id),
 '## Last verified release', 'Historical snapshot. Check Deploy for subsequent rollbacks and availability.',origin||' ('||rel.visibility||')','Release '||rel.id,'Revision '||rel.revision_id,'Artifact SHA-256 '||a.sha256,
 'Commit '||coalesce(scope->>'commit','manual source ZIP'),'Owner decision '||ap.id,'W4 and W5 session '||sid,
 'All eight required checks passed. Live assets and add, edit and reload journey verified.',
 '## Specification versions',(select string_agg(d.kind||' v'||d.version||' · '||d.sha256,E'\n' order by d.kind) from akai.revision_docs l join akai.document_versions d on d.id=l.document_id where l.revision_id=rel.revision_id),
 '## References',(select string_agg(s.id||' · '||s.digest||' · '||s.state,E'\n') from akai.sources s where project_id=pid),
 '## Limits and next steps','Browser-local records only. No database rollback. Check live state and repository before updating.',
 'Rollback plan · '||(scope->>'rollback')||coalesce(' '||prior::text,''));
 insert into akai.document_versions(project_id,kind,version,body,sha256,author_id)
 select pid,'memory',coalesce(max(version),0)+1,summary,akai.fingerprint(summary),me.id from akai.document_versions
 where project_id=pid and kind='memory' returning * into doc;
 update akai.releases set state='verified',verified_at=now(),evidence=evidence||jsonb_build_object('memory',doc.id,'receipt',args->>'digest') where id=rel.id;
 update akai.operations set state='complete',result=jsonb_build_object('memory',doc.id) where id=rel.operation_id;
 return jsonb_build_object('id',rel.id,'state','verified','memory',doc.id);
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
