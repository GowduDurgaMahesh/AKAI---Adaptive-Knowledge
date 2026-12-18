-- AKAI / Phase 02 / Release

create table akai.checks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  run_id uuid not null,
  requirement_id uuid not null,
  revision_id uuid not null,
  artifact_id uuid,
  label text not null,
  result text not null check(result in ('passed', 'failed', 'blocked', 'untested')),
  duration_ms int,
  evidence jsonb not null,
  unique(project_id,id),
  foreign key(project_id,run_id) references akai.runs(project_id,id),
  foreign key(project_id,requirement_id) references akai.requirements(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  foreign key(project_id,artifact_id) references akai.artifacts(project_id,id),
  check(duration_ms>=0),
  foreign key(project_id,run_id,revision_id) references akai.runs(project_id,id,revision_id),
  foreign key(project_id,requirement_id,revision_id) references akai.requirements(project_id,id,revision_id),
  foreign key(project_id,artifact_id,revision_id) references akai.artifacts(project_id,id,revision_id)
);
alter table akai.checks enable row level security;
revoke all on akai.checks from public, anon, authenticated;

create table akai.findings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  run_id uuid not null,
  revision_id uuid not null,
  severity text not null check(severity in ('low', 'medium', 'high', 'critical')),
  category text not null,
  summary text not null,
  owner_id uuid,
  state text not null check(state in ('open', 'resolved', 'dismissed')),
  verified_at timestamptz,
  unique(project_id,id),
  foreign key(project_id,run_id) references akai.runs(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  foreign key(owner_id) references akai.accounts(id),
  foreign key(project_id,run_id,revision_id) references akai.runs(project_id,id,revision_id)
);
alter table akai.findings enable row level security;
revoke all on akai.findings from public, anon, authenticated;

create table akai.approvals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  task_id uuid not null,
  revision_id uuid,
  action text not null,
  payload jsonb not null,
  action_hash text not null,
  state text not null check(state in ('pending', 'approved', 'denied', 'expired', 'consumed')),
  expires_at timestamptz not null,
  decided_by uuid,
  decided_at timestamptz,
  reason text,
  consumed_at timestamptz,
  unique(project_id,id),
  foreign key(project_id,task_id) references akai.tasks(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  foreign key(decided_by) references akai.accounts(id),
  unique(project_id,id,revision_id), check (action <> 'publish' or revision_id is not null), check (state not in ('approved','denied','consumed') or (decided_by is not null and decided_at is not null)), check ((state='consumed')=(consumed_at is not null))
);
alter table akai.approvals enable row level security;
revoke all on akai.approvals from public, anon, authenticated;

create table akai.releases (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  artifact_id uuid not null,
  revision_id uuid not null,
  approval_id uuid not null unique,
  target text not null,
  visibility text not null check(visibility in ('private', 'public')),
  operation_id uuid not null unique,
  provider_ref text,
  prior_id uuid,
  state text not null check(state in ('queued', 'deploying', 'verifying', 'verified', 'failed', 'rolled_back', 'blocked')),
  verified_at timestamptz,
  evidence jsonb not null,
  unique(project_id,id),
  foreign key(project_id,artifact_id) references akai.artifacts(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  foreign key(project_id,approval_id) references akai.approvals(project_id,id),
  foreign key(project_id,operation_id) references akai.operations(project_id,id),
  foreign key(project_id,prior_id) references akai.releases(project_id,id),
  check(state <> 'verified' or verified_at is not null),
  foreign key(project_id,artifact_id,revision_id) references akai.artifacts(project_id,id,revision_id),
  foreign key(project_id,approval_id,revision_id) references akai.approvals(project_id,id,revision_id)
);
alter table akai.releases enable row level security;
revoke all on akai.releases from public, anon, authenticated;

create table akai.audit_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  actor_kind text not null,
  actor_ref text not null,
  action text not null,
  entity_kind text not null,
  entity_id uuid not null,
  outcome text not null,
  request_id uuid not null,
  detail jsonb not null,
  unique(project_id,id)
);
alter table akai.audit_events enable row level security;
revoke all on akai.audit_events from public, anon, authenticated;

-- Query paths, ownership and route invariants.
create unique index one_owner on akai.accounts(role) where role='owner' and state='active';
create unique index one_master on akai.master_keys(owner_id) where revoked_at is null;
create unique index one_global_route on akai.provider_routes(slot) where active and slot in ('gateway','primary');
create unique index workspace_route on akai.provider_routes(workspace) where active and slot='workspace';
create index assigned_projects on akai.memberships(account_id,project_id) where state='active';
create index latest_project on akai.projects(updated_at desc);
create index pending_invites on akai.invitations(project_id,expires_at) where state='pending';
create index latest_task on akai.tasks(project_id,updated_at desc);
create index task_messages on akai.messages(task_id,created_at);
create index task_runs on akai.runs(task_id,state);
create index revision_outputs on akai.artifacts(revision_id,kind);
create index doc_history on akai.document_versions(project_id,kind,version desc);
create index source_digest on akai.sources(project_id,digest);
create index passage_search on akai.passages using gin(search_vector);
create index check_history on akai.checks(revision_id,requirement_id,created_at desc);
create index unresolved on akai.findings(revision_id,severity) where state='open';
create index pending_decisions on akai.approvals(project_id,expires_at) where state='pending';
create index release_history on akai.releases(project_id,created_at desc);
create index activity on akai.audit_events(project_id,created_at desc);
create index due_jobs on akai.operations(state,due_at);
create index live_keys on akai.client_keys(project_id) where revoked_at is null;
create index active_connections on akai.connections(project_id,kind) where state='connected';

-- No raw account grants. Resolve the current user internally with a fixed search path.
create function akai.access_level(p uuid) returns text language sql stable
security definer set search_path = '' as $$
 select case when a.role='owner' then 'owner' else m.role end
 from akai.accounts a left join akai.memberships m
 on m.account_id=a.id and m.project_id=p and m.state='active' and m.revoked_at is null
 where a.auth_user_id=auth.uid() and a.state='active'
$$;
revoke all on function akai.access_level(uuid) from public,anon;
grant execute on function akai.access_level(uuid) to authenticated;
grant select(id,name,state,updated_at) on akai.projects to authenticated;
create policy assigned on akai.projects for select to authenticated
 using (akai.access_level(id) in ('owner','editor','viewer'));

do $$
declare t text;
begin
 foreach t in array array['tasks','messages','revisions','runs','artifacts','document_versions',
 'revision_docs','requirements','topics','sources','passages','checks','findings','releases']
 loop
  execute format('grant select on akai.%I to authenticated',t);
  execute format('create policy editors on akai.%I for select to authenticated
    using (akai.access_level(project_id) in (''owner'',''editor''))',t);
 end loop;
end $$;

-- Block direct Storage API access to this bucket even if another permissive policy exists.
-- A future authenticated server route must recheck membership per file.
insert into storage.buckets(id,name,public) values ('akai-private','akai-private',false);
create policy akai_private_only on storage.objects as restrictive for all to anon, authenticated
 using (bucket_id <> 'akai-private') with check (bucket_id <> 'akai-private');

create function akai.guard_record() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='audit_events' then raise exception 'audit history is append only'; end if;
 if tg_table_name='accounts' then
  if old.role='owner' and old.state='active' and
    (tg_op='DELETE' or new.role<>'owner' or new.state<>'active' or
     new.auth_user_id<>old.auth_user_id or new.github_subject<>old.github_subject)
  then raise exception 'active owner cannot be removed'; end if;
  if tg_op='DELETE' then return old; end if;
 elsif tg_table_name='document_versions' then
  if (to_jsonb(old)-'verified_at') is distinct from (to_jsonb(new)-'verified_at')
   then raise exception 'create a new document version'; end if;
 else
  new.updated_at=clock_timestamp();
  if tg_table_name='tasks' then new.version=old.version+1; end if;
 end if;
 return new;
end $$;
create trigger preserve_owner before update or delete on akai.accounts for each row execute function akai.guard_record();
create trigger version_task before update on akai.tasks for each row execute function akai.guard_record();
create trigger touch_project before update on akai.projects for each row execute function akai.guard_record();
create trigger immutable_document before update on akai.document_versions for each row execute function akai.guard_record();
create trigger immutable_log before update or delete on akai.audit_events for each row execute function akai.guard_record();

-- Trusted command only. The caller must provide a verified human identity.
create function akai.create_project(actor uuid, key_text text, title text, brief text,
 rules jsonb, delivery text) returns uuid language plpgsql set search_path='' as $$
declare receipt akai.creation_receipts; pid uuid;
 fingerprint text := encode(sha256(convert_to(jsonb_build_array(title,brief,rules,delivery)::text,'UTF8')),'hex');
begin
 if key_text is null or btrim(key_text)='' then raise exception 'missing request key'; end if;
 perform 1 from akai.accounts where id=actor and state='active' and (role='owner' or can_create) for update;
 if not found then raise exception 'project creation denied'; end if;
 select * into receipt from akai.creation_receipts where actor_id=actor and dedup_key=key_text;
 if found then
  if receipt.request_hash<>fingerprint then raise exception 'conflicting request'; end if;
  if not exists(select from akai.accounts where id=actor and role='owner') and
     not exists(select from akai.memberships where account_id=actor and project_id=receipt.project_id and state='active' and revoked_at is null)
  then raise exception 'membership revoked'; end if;
  return receipt.project_id;
 end if;
 insert into akai.projects(name,goal,constraints,created_by,mode,state)
 values(title,brief,rules,actor,delivery,'active') returning id into pid;
 insert into akai.memberships(project_id,account_id,role,state,granted_by) values(pid,actor,'editor','active',actor);
 insert into akai.creation_receipts(project_id,actor_id,dedup_key,request_hash) values(pid,actor,key_text,fingerprint);
 insert into akai.audit_events(project_id,actor_kind,actor_ref,action,entity_kind,entity_id,outcome,request_id,detail)
 values(pid,'human',actor::text,'create','project',pid,'success',gen_random_uuid(),'{}');
 return pid;
end $$;
revoke all on function akai.create_project(uuid,text,text,text,jsonb,text) from public,anon,authenticated;

create function akai.reserve_units(window_id uuid, units bigint) returns boolean
language plpgsql set search_path='' as $$
begin
 update akai.quota_windows set reserved=reserved+units
 where id=window_id and units>0 and now()>=window_start and now()<window_end
 and units<=ceiling-used-reserved;
 return found;
end $$;
revoke all on function akai.reserve_units(uuid,bigint) from public,anon,authenticated;

-- A revision cannot enter design or later stages with missing specifications.
-- Semantic consistency is checked by the coordinator in Phase 06.
create function akai.require_documents() returns trigger language plpgsql set search_path='' as $$
begin
 if new.workspace > 1 and
   (select count(*) from akai.revision_docs where project_id=new.project_id and revision_id=new.revision_id) <> 6
 then raise exception 'six project specifications required'; end if;
 return new;
end $$;
create trigger require_specs before insert or update of revision_id,workspace,project_id on akai.runs
 for each row execute function akai.require_documents();
