-- Keep a single editable project brief. Existing tasks retain their original input.
alter table akai.projects add column intake jsonb not null default '{"limits":"","facts":"","answers":"","sources":[]}',
 add column intake_version integer not null default 1;
create index task_intake on akai.tasks(project_id,actor_id,created_at desc) where constraints ? 'briefVersion';
alter function public.akai_routing(text,text,jsonb) set schema akai;
revoke all on function akai.akai_routing(text,text,jsonb) from authenticated,anon,public;
create function public.akai_routing(proof text,cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me akai.accounts; p akai.projects; pid uuid; v int; history jsonb;
begin
 if not exists(select from akai.secrets where purpose='worker-verifier' and revoked_at is null
   and ciphertext=sha256(convert_to(proof,'UTF8'))) then return '{"error":403}'; end if;
 if cmd in ('brief','editBrief') or (cmd='submit' and args ? 'briefVersion') or cmd in ('claim','resume') then
  select * into me from akai.accounts where auth_user_id=auth.uid() and state='active' and github_subject=akai.github_id();
  if not found then return '{"error":403}'; end if;
  if cmd in ('claim','resume') then
   select project_id,(constraints->>'briefVersion')::int into pid,v from akai.tasks
    where id=(args->>'task')::uuid and actor_id=me.id;
   if v is null then return akai.akai_routing(proof,cmd,args); end if;
  else
   pid:=(args->>'project')::uuid;
   v:=(args->>'briefVersion')::int;
  end if;
  if coalesce(akai.access_level(pid),'') not in ('owner','editor') then return '{"error":404}'; end if;
  if cmd='editBrief' then
   select * into p from akai.projects where id=pid and state='active' for update;
  else
   select * into p from akai.projects where id=pid and state='active' for share;
  end if;
  if p.id is null then return '{"error":404}'; end if;
  if cmd<>'brief' and v is distinct from p.intake_version then return '{"error":409}'; end if;
  if cmd='editBrief' then
   update akai.projects set goal=args->'data'->>'goal', intake=(args->'data')-'goal',
    intake_version=intake_version+1,updated_at=now() where id=pid returning * into p;
  elsif cmd<>'brief' then return akai.akai_routing(proof,cmd,args);
  end if;
  select coalesce(jsonb_agg(x order by x.created_at desc),'[]') into history from (
   select t.id,t.state,t.created_at,t.constraints->>'message' as message,t.constraints->'briefVersion' as version,
    t.checkpoint->>'reason' as reason,
    (select result->>'output' from akai.operations where task_id=t.id and state='complete' order by created_at desc limit 1) as output
   from akai.tasks t where t.project_id=pid and t.actor_id=me.id and t.constraints ? 'briefVersion'
   order by t.created_at desc limit 12) x;
  return jsonb_build_object('version',p.intake_version,'data',p.intake||jsonb_build_object('goal',p.goal),'history',history);
 end if;
 return akai.akai_routing(proof,cmd,args);
end $$;
revoke all on function public.akai_routing(text,text,jsonb) from public,anon;
grant execute on function public.akai_routing(text,text,jsonb) to authenticated;
