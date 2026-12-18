-- Test sessions are operations. Each completed session records two runs.
create index quality_ops on akai.operations(project_id,(payload->>'artifact'),created_at desc) where kind='records-1';
create index quality_checks on akai.checks(artifact_id,label,run_id);
create function akai.delivery_sha(aid uuid) returns text language sql stable set search_path='' as $$
 select result->>'commit' from akai.operations where actor_ref='w3-delivery' and dedup_key=aid::text and state='complete'
$$;
create function akai.quality_ready(pid uuid,aid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from akai.artifacts a join lateral (
 select * from akai.operations where project_id=pid and kind='records-1' and payload->>'artifact'=aid::text order by created_at desc,id desc limit 1
 ) op on true where a.id=aid and a.project_id=pid and a.kind='source-zip' and a.source_bundle->>'manualOnly'='false'
 and akai.docs_ready(pid,a.revision_id) and akai.design_ready(a.revision_id)
 and op.state='complete' and op.payload->>'revision'=a.revision_id::text and op.payload->>'sha256'=a.sha256
 and op.payload->>'commit' is not distinct from akai.delivery_sha(aid)
 and op.created_at>now()-interval '7 days'
 and not exists(select from akai.findings where project_id=pid and severity='critical' and state='open')
 and (select count(distinct c.label) from akai.checks c join akai.runs r on r.id=c.run_id
 where c.artifact_id=aid and c.revision_id=a.revision_id and c.evidence->>'session'=op.id::text
 and c.evidence->>'sha256'=a.sha256 and c.result='passed' and r.state='complete'
 and ((r.workspace=4 and c.label in ('unit','integration','journey')) or
 (r.workspace=5 and c.label in ('permissions','dependencies','privacy','assumptions','fairness'))))=8)
$$;
revoke all on function akai.delivery_sha(uuid),akai.quality_ready(uuid,uuid) from public,anon,authenticated;
create function akai.require_quality() returns trigger language plpgsql set search_path='' as $$
declare aid uuid;
begin
 if tg_table_name='approvals' then
  if new.action<>'publish' or new.state not in ('pending','approved','consumed') then return new; end if;
  aid:=(new.payload->>'artifact')::uuid;
 else
  if new.state not in ('queued','deploying','verifying','verified') then return new; end if;
  aid:=new.artifact_id;
 end if;
 perform 1 from akai.projects where id=new.project_id for update;
 if not akai.quality_ready(new.project_id,aid) or not exists(select from akai.artifacts where id=aid and revision_id=new.revision_id)
 then raise exception 'Current W4 and W5 evidence required'; end if;
 return new;
end $$;
create trigger release_quality before insert or update on akai.releases for each row execute function akai.require_quality();
create trigger approval_quality before insert or update on akai.approvals for each row execute function akai.require_quality();
alter function public.akai_routing(text,text,jsonb) rename to routing_v11;
alter function public.routing_v11(text,text,jsonb) set schema akai;
revoke all on function akai.routing_v11(text,text,jsonb) from public,anon,authenticated;
create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 pid uuid; me akai.accounts; a akai.artifacts; o akai.operations; ro uuid; run uuid; req uuid; prev akai.operations;
 ticket jsonb; outcomes jsonb; w int; k text; res text; tid uuid; rid uuid; eligible boolean; target uuid; scope_ok boolean;
begin
 if cmd not in ('quality','beginQuality','reportQuality','referQuality') then return akai.routing_v11(proof,cmd,args); end if;
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
 and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active' and github_subject=akai.github_id();
 if not found then return '{"error":403}'; end if;
 pid:=(args->>'project')::uuid;
 if coalesce(akai.access_level(pid),'') not in ('owner','editor') then return '{"error":404}'; end if;
 perform 1 from akai.projects where id=pid and state='active' for update;
 if not found then return '{"error":404}'; end if;
 select * into a from akai.artifacts where project_id=pid and id=(args->>'artifact')::uuid and kind='source-zip';
 if not found then return '{"error":404}'; end if;
 rid:=a.revision_id;
 select task_id into tid from akai.revisions where id=rid;
 eligible:=akai.docs_ready(pid,rid) and akai.design_ready(rid) and a.source_bundle->>'manualOnly'='false';
 select * into o from akai.operations where project_id=pid and kind='records-1' and payload->>'artifact'=a.id::text order by created_at desc,id desc limit 1;
 if cmd='quality' then
 return jsonb_build_object('eligible',eligible,'owner',me.role='owner','ready',akai.quality_ready(pid,a.id),
 'session',o.id,'ticket',o.payload-'repair','repair',o.payload->>'repair','state',o.state,'date',o.created_at,
 'fresh',coalesce(o.created_at>now()-interval '7 days' and (o.payload->>'commit' is not distinct from akai.delivery_sha(a.id)),false),
 'results',coalesce(o.result,'{}'),'findings',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'label',f.category,'state',f.state,'assigned',f.owner_id is not null,
 'revision',f.revision_id,'artifact',c.artifact_id,'session',c.evidence->>'session','severity',f.severity))
 from akai.findings f join akai.checks c on c.run_id=f.run_id and c.label=f.category
 where f.project_id=pid and (f.state='open' or c.artifact_id=a.id)),'[]'));
 end if;
 if cmd='referQuality' then
 update akai.findings f set owner_id=me.id where f.id=(args->>'finding')::uuid and f.project_id=pid and f.state='open'
 and exists(select from akai.checks c where c.run_id=f.run_id and c.artifact_id=a.id);
 if not found then return '{"error":409}'; end if;
 return '{"ok":true}';
 end if;
 if not eligible then return '{"error":409}'; end if;
 if cmd='beginQuality' then
 target:=(args->>'repair')::uuid;
 if target is not null and not exists(select from akai.checks c join akai.findings f on f.run_id=c.run_id
 where c.project_id=pid and c.evidence->>'session'=target::text and f.state='open' and f.owner_id is not null
 and c.revision_id<>rid and c.evidence->>'sha256'<>a.sha256) then return '{"error":409}'; end if;
 ticket:=jsonb_build_object('artifact',a.id,'project',pid,'revision',rid,'sha256',a.sha256,'suite','records-1','commit',akai.delivery_sha(a.id),'nonce',gen_random_uuid());
 insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result,task_id)
 values(pid,me.id::text,ticket->>'nonce',a.sha256,'records-1','queued',ticket||jsonb_build_object('repair',target),1,now(),'{}',tid);
 return ticket;
 end if;
 if me.role<>'owner' then return '{"error":403}'; end if;
 if o.id is null or o.state<>'queued' or o.payload-'repair' is distinct from args->'ticket'
 or o.created_at<now()-interval '24 hours' or o.payload->>'commit' is distinct from akai.delivery_sha(a.id)
 then return '{"error":409}'; end if;
 outcomes:=args->'checks';
 for w in 4..5 loop
 insert into akai.operations(project_id,actor_ref,dedup_key,request_hash,kind,state,payload,attempts,due_at,result,task_id)
 values(pid,me.id::text,o.id::text||'-'||w,a.sha256,'review','complete',jsonb_build_object('session',o.id),1,now(),'{}',tid) returning id into ro;
 insert into akai.runs(project_id,task_id,revision_id,workspace,attempt,state,operation_id,details,started_at,ended_at)
 select pid,tid,rid,w,coalesce(max(attempt),0)+1,'complete',ro,jsonb_build_object('session',o.id),now(),now()
 from akai.runs where task_id=tid and workspace=w returning id into run;
 foreach k in array (case when w=4 then array['unit','integration','journey'] else array['permissions','dependencies','privacy','assumptions','fairness'] end) loop
 res:=coalesce(outcomes->>k,'untested');
 select id into strict req from akai.requirements where revision_id=rid and code=case k when 'journey' then 'app_flow'
 when 'assumptions' then 'prd' when 'dependencies' then 'trd' when 'fairness' then 'ui_ux_brief' else 'backend_schema' end;
 insert into akai.checks(project_id,run_id,requirement_id,revision_id,artifact_id,label,result,evidence)
 values(pid,run,req,rid,a.id,k,res,jsonb_build_object('session',o.id,'sha256',a.sha256,'commit',o.payload->'commit','suite','records-1','report',args->>'digest'));
 if res='failed' then
 insert into akai.findings(project_id,run_id,revision_id,severity,category,summary,state)
 values(pid,run,rid,'critical',k,'Required '||k||' check failed. Return to W3.','open');
 end if;
 end loop;
 update akai.runs set state=case when exists(select from akai.checks where run_id=run and result='failed') then 'failed'
 when exists(select from akai.checks where run_id=run and result<>'passed') then 'blocked' else 'complete' end where id=run;
 end loop;
 update akai.operations set result=outcomes,state='complete' where id=o.id;
 if o.payload->>'repair' is not null and (select count(*) from akai.checks where evidence->>'session'=o.id::text and result='passed')=8 then
 update akai.findings f set state='resolved',verified_at=now() from akai.checks c where f.project_id=pid and f.run_id=c.run_id
 and f.category=c.label and c.evidence->>'session'=o.payload->>'repair' and f.state='open' and f.revision_id<>rid;
 end if;
 return '{"ok":true}';
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
