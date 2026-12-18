alter function public.akai_routing(text,text,jsonb) rename to routing_v9;
alter function public.routing_v9(text,text,jsonb) set schema akai;
revoke all on function akai.routing_v9(text,text,jsonb) from public,anon,authenticated;
create function akai.design_ready(rid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from akai.revisions where id=rid and snapshot->'design'->>'status' in ('direct','figma'))
$$;
revoke all on function akai.design_ready(uuid) from public,anon,authenticated;
create or replace function akai.require_documents() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.workspace>1 and not akai.docs_ready(new.project_id,new.revision_id)) or
 (new.workspace>2 and not akai.design_ready(new.revision_id)) then raise exception 'current approved scope required'; end if;
 return new;
end $$;
create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p akai.projects; me akai.accounts; r akai.revisions; d jsonb; s jsonb; result jsonb;
 pid uuid; rid uuid; stage int; action text:=args->>'action';
begin
 if cmd not in ('design','changeDesign','claim') then return akai.routing_v9(proof,cmd,args); end if;
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
  and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 select * into me from akai.accounts where auth_user_id=auth.uid() and state='active' and github_subject=akai.github_id();
 if not found then return '{"error":403}'; end if;
 if cmd='claim' then
 select project_id,(constraints->>'workspace')::int into pid,stage from akai.tasks where id=(args->>'task')::uuid and actor_id=me.id;
 else pid:=(args->>'project')::uuid; end if;
 if coalesce(akai.access_level(pid),'') not in ('owner','editor') then return '{"error":404}'; end if;
 if cmd='changeDesign' then select * into p from akai.projects where id=pid and state='active' for update;
 else select * into p from akai.projects where id=pid and state='active' for share; end if;
 if p.id is null then return '{"error":404}'; end if;
 select * into r from akai.revisions where id=p.current_revision_id;
 if cmd='claim' then
  if stage>2 and akai.docs_ready(pid,r.id) and not akai.design_ready(r.id) then
   result:=akai.routing_v9(proof,cmd,args||'{"candidates":[]}'::jsonb);
   if result?'pause' then
    update akai.tasks set checkpoint=checkpoint||'{"reason":"design_required"}' where id=(args->>'task')::uuid;
    return '{"pause":"design_required"}';
   end if;
   return result;
  end if;
  return akai.routing_v9(proof,cmd,args);
 end if;
 if jsonb_typeof(r.snapshot->'design')='object' then d:=r.snapshot->'design'; end if;
 if cmd='design' then
 return jsonb_build_object('ready',akai.docs_ready(pid,r.id),'base',r.id,'design',d,'canVerify',me.role='owner','name',p.name,'goal',p.goal,
 'history',coalesce((select jsonb_agg(h) from (select id,created_at,snapshot->'design'->>'status' as status
 from akai.revisions where project_id=pid and snapshot->'design'?'status' order by created_at desc limit 20) h),'[]'));
 end if;
 if not akai.docs_ready(pid,r.id) or r.id is distinct from (args->>'base')::uuid then return '{"error":409}'; end if;
 if action='save' then d:=jsonb_build_object('layout',args->'layout','source',r.id,'status','draft');
 elsif d is null then return '{"error":409}';
 elsif action in ('direct','disconnect','figma') then
  if action='figma' and me.role<>'owner' then return '{"error":403}'; end if;
  if action='figma' and not (args?'link' and args?'version') then return '{"error":409}'; end if;
  d:=jsonb_build_object('layout',d->'layout','source',r.id,'status',case when action='disconnect' then 'draft' else action end);
  if action='figma' then d:=d||jsonb_build_object('link',args->'link','version',args->'version','ids',args->'ids'); end if;
 else return '{"error":400}'; end if;
 s:=r.snapshot||jsonb_build_object('design',d,'design_author',me.id,'source','pending');
 insert into akai.revisions(project_id,task_id,parent_id,manifest_hash,snapshot)
 values(pid,r.task_id,r.id,encode(sha256(convert_to(s::text,'UTF8')),'hex'),s) returning id into rid;
 insert into akai.revision_docs(project_id,revision_id,document_id,kind)
 select pid,rid,document_id,kind from akai.revision_docs where revision_id=r.id;
 insert into akai.requirements(project_id,revision_id,code,description,workspace,acceptance,state)
 select pid,rid,code,description,workspace,acceptance,state from akai.requirements where revision_id=r.id;
 update akai.projects set current_revision_id=rid where id=pid;
 return jsonb_build_object('revision',rid);
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
