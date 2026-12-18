-- AKAI / Phase 02 / Workflow

create table akai.tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  goal text not null,
  constraints jsonb not null,
  parent_id uuid,
  mode text not null check(mode in ('manual','automatic')),
  actor_id uuid,
  client_id uuid,
  state text not null check(state in ('queued', 'running', 'waiting_input', 'waiting_approval', 'paused', 'blocked', 'failed', 'cancelled', 'complete')),
  stage text not null,
  checkpoint jsonb not null,
  version int not null default 1 check(version>0),
  updated_at timestamptz not null default now(),
  unique(project_id,id),
  foreign key(project_id,parent_id) references akai.tasks(project_id,id),
  foreign key(actor_id) references akai.accounts(id),
  foreign key(project_id,client_id) references akai.client_keys(project_id,id),
  check(num_nonnulls(actor_id,client_id)=1)
);
alter table akai.tasks enable row level security;
revoke all on akai.tasks from public, anon, authenticated;

create table akai.messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  task_id uuid not null,
  sender text not null check(sender in ('user', 'assistant', 'system')),
  author_id uuid,
  body text not null,
  kind text not null,
  unique(project_id,id),
  foreign key(project_id,task_id) references akai.tasks(project_id,id),
  foreign key(author_id) references akai.accounts(id)
);
alter table akai.messages enable row level security;
revoke all on akai.messages from public, anon, authenticated;

create table akai.revisions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  task_id uuid not null,
  parent_id uuid,
  manifest_hash text not null,
  git_sha text,
  snapshot jsonb not null,
  unique(project_id,id),
  foreign key(project_id,task_id) references akai.tasks(project_id,id),
  foreign key(project_id,parent_id) references akai.revisions(project_id,id),
  unique(project_id,manifest_hash),
  unique(project_id,id,task_id)
);
alter table akai.revisions enable row level security;
revoke all on akai.revisions from public, anon, authenticated;

create table akai.runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  task_id uuid not null,
  revision_id uuid,
  workspace smallint not null check(workspace between 1 and 6),
  attempt int not null,
  state text not null check(state in ('queued', 'running', 'blocked', 'failed', 'cancelled', 'complete')),
  operation_id uuid not null unique,
  started_at timestamptz,
  ended_at timestamptz,
  details jsonb not null,
  unique(project_id,id),
  foreign key(project_id,task_id) references akai.tasks(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  foreign key(project_id,operation_id) references akai.operations(project_id,id),
  unique(task_id,workspace,attempt),
  check(workspace=1 or revision_id is not null), check(attempt>0), unique(project_id,id,revision_id),
  foreign key(project_id,revision_id,task_id) references akai.revisions(project_id,id,task_id)
);
alter table akai.runs enable row level security;
revoke all on akai.runs from public, anon, authenticated;

create table akai.artifacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  run_id uuid not null,
  revision_id uuid not null,
  kind text not null,
  object_path text,
  external_ref text,
  sha256 text not null,
  verified_at timestamptz,
  unique(project_id,id),
  foreign key(project_id,run_id) references akai.runs(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  check(num_nonnulls(object_path,external_ref)>=1), unique(project_id,id,revision_id),
  foreign key(project_id,run_id,revision_id) references akai.runs(project_id,id,revision_id)
);
alter table akai.artifacts enable row level security;
revoke all on akai.artifacts from public, anon, authenticated;

alter table akai.projects add foreign key(id,current_revision_id) references akai.revisions(project_id,id);
