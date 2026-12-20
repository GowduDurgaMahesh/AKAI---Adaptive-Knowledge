-- One current handover per private project. Direct table access stays closed.
create table akai.project_memory (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references akai.accounts(id) on delete cascade,
 project_id uuid references akai.projects(id) on delete cascade,
 title text not null check (length(title) between 1 and 80 and title !~ '[[:cntrl:]]'),
 revision integer not null default 1 check (revision > 0),
 document text not null check (octet_length(document) between 1 and 1048576),
 updated_at timestamptz not null default now(),
 unique(project_id)
);
create unique index memory_owner_name on akai.project_memory(account_id, lower(title));
alter table akai.project_memory enable row level security;
revoke all on akai.project_memory from public, anon, authenticated;

-- The privileged lookup is private. No caller-supplied account, role or session.
create function akai.memory_command(cmd text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid;
 mid uuid;
 pid uuid;
 oldrow akai.project_memory;
 label text;
 doc text;
 output jsonb;
begin
 if auth.uid() is null then return '{"status":"denied"}'; end if;
 select id into actor from akai.accounts where auth_user_id=auth.uid()
   and github_subject=akai.github_id() and state='active' and (role='owner' or can_create);
 if actor is null then return '{"status":"denied"}'; end if;
 if cmd='list' then
   select jsonb_build_object('status','ok','items',coalesce(jsonb_agg(
     jsonb_build_object('id',m.id,'title',m.title,'revision',m.revision,'updated',m.updated_at,'project',m.project_id)
     order by m.updated_at desc),'[]'::jsonb)) into output
   from akai.project_memory m where m.account_id=actor and (m.project_id is null or exists(
      select from akai.projects p where p.id=m.project_id and p.state='active' and akai.access_level(p.id) in ('owner','editor')));
   return output || jsonb_build_object('projects',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by p.name)
     from akai.projects p where p.created_by=actor and p.state='active' and akai.access_level(p.id) in ('owner','editor')
     and not exists(select from akai.project_memory m where m.project_id=p.id)),'[]'::jsonb));
 end if;
 if cmd is null or cmd not in ('create','read','check','update','delete') then return '{"status":"invalid"}'; end if;
 if cmd in ('create','update') then
   doc:=args->>'document';
   if doc is null or octet_length(doc)>1048576 or not
    (starts_with(doc,E'AKAI · Project handover\n\n') or starts_with(doc,E'AKAI · Private project v2\nAKAI · Project handover\n\n'))
    then return '{"status":"invalid"}'; end if;
   -- Serialize quota checks even across tabs.
   perform pg_advisory_xact_lock(260017,1);
 end if;
 if cmd='create' then
   label:=btrim(args->>'title');
   if label is null or length(label) not between 1 and 80 or label ~ '[[:cntrl:]]' then return '{"status":"invalid"}'; end if;
   pid:=(args->>'project')::uuid;
   if pid is not null and not exists(select from akai.projects p where p.id=pid and p.created_by=actor
     and p.state='active' and akai.access_level(p.id) in ('owner','editor')) then return '{"status":"missing"}'; end if;
   if (select count(*) from akai.project_memory where account_id=actor)>=10 then return '{"status":"limit"}'; end if;
 else
   mid:=(args->>'id')::uuid;
   select m.* into oldrow from akai.project_memory m where m.id=mid and m.account_id=actor and
     (m.project_id is null or exists(select from akai.projects p where p.id=m.project_id and p.state='active'
       and akai.access_level(p.id) in ('owner','editor'))) for update;
   if not found then return '{"status":"missing"}'; end if;
   if cmd='check' then return jsonb_build_object('status','ok','revision',oldrow.revision); end if;
   if cmd='read' then return jsonb_build_object('status','ok','id',mid,'title',oldrow.title,
     'revision',oldrow.revision,'document',oldrow.document); end if;
   if oldrow.revision is distinct from (args->>'revision')::integer then return '{"status":"conflict"}'; end if;
   if cmd='delete' then
     delete from akai.project_memory where id=mid and account_id=actor;
     return '{"status":"ok"}';
   end if;
 end if;
 if (select coalesce(sum(octet_length(document)),0) from akai.project_memory where id is distinct from mid)
    +octet_length(doc)>33554432 then return '{"status":"limit"}'; end if;
 if cmd='create' then
   insert into akai.project_memory(account_id,project_id,title,document) values(actor,pid,label,doc) returning * into oldrow;
 else
   update akai.project_memory set document=doc, revision=revision+1, updated_at=clock_timestamp()
    where id=mid and account_id=actor returning * into oldrow;
 end if;
 return jsonb_build_object('status','ok','id',oldrow.id,'title',oldrow.title,'revision',oldrow.revision);
exception when unique_violation then return '{"status":"duplicate"}';
 when invalid_text_representation or numeric_value_out_of_range then return '{"status":"invalid"}';
end $$;
revoke all on function akai.memory_command(text,jsonb) from public,anon,authenticated;
grant execute on function akai.memory_command(text,jsonb) to authenticated;
create function public.akai_memory(cmd text,args jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
 select akai.memory_command(cmd,args)
$$;
revoke all on function public.akai_memory(text,jsonb) from public,anon,authenticated;
grant execute on function public.akai_memory(text,jsonb) to authenticated;
