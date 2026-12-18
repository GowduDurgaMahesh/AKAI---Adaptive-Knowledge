-- AKAI / Phase 02 / Knowledge

create table akai.document_versions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  kind text not null,
  version int not null default 1 check(version>0),
  body text not null,
  sha256 text not null,
  author_id uuid,
  run_id uuid,
  verified_at timestamptz,
  unique(project_id,id),
  foreign key(author_id) references akai.accounts(id),
  foreign key(project_id,run_id) references akai.runs(project_id,id),
  unique(project_id,kind,version),
  unique(project_id,id,kind), check(kind in ('prd','trd','app_flow','ui_ux_brief','backend_schema','implementation_plan','memory'))
);
alter table akai.document_versions enable row level security;
revoke all on akai.document_versions from public, anon, authenticated;

create table akai.revision_docs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  revision_id uuid not null,
  document_id uuid not null,
  kind text not null,
  unique(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  foreign key(project_id,document_id) references akai.document_versions(project_id,id),
  unique(revision_id,kind),
  check(kind <> 'memory'),
  foreign key(project_id,document_id,kind) references akai.document_versions(project_id,id,kind)
);
alter table akai.revision_docs enable row level security;
revoke all on akai.revision_docs from public, anon, authenticated;

create table akai.requirements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  revision_id uuid not null,
  code text not null,
  description text not null,
  workspace smallint not null check(workspace between 1 and 6),
  acceptance text not null,
  state text not null check(state in ('pending', 'ready', 'stale')),
  unique(project_id,id),
  foreign key(project_id,revision_id) references akai.revisions(project_id,id),
  unique(revision_id,code),
  unique(project_id,id,revision_id)
);
alter table akai.requirements enable row level security;
revoke all on akai.requirements from public, anon, authenticated;

create table akai.topics (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  task_id uuid not null,
  title text not null,
  target_version text,
  state text not null check(state in ('pending', 'verified', 'unresolved', 'conflicting')),
  gap text,
  unique(project_id,id),
  foreign key(project_id,task_id) references akai.tasks(project_id,id)
);
alter table akai.topics enable row level security;
revoke all on akai.topics from public, anon, authenticated;

create table akai.sources (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  origin text not null,
  retrieved_at timestamptz not null,
  source_version text,
  digest text not null,
  state text not null check(state in ('pending', 'verified', 'unverified', 'conflicting', 'expired')),
  expires_at timestamptz,
  unique(project_id,id),
  unique(project_id,origin,digest)
);
alter table akai.sources enable row level security;
revoke all on akai.sources from public, anon, authenticated;

create table akai.passages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  source_id uuid not null,
  topic_id uuid not null,
  ordinal int not null,
  body text not null,
  search_vector tsvector generated always as (to_tsvector('simple'::regconfig,body)) stored not null,
  digest text not null,
  unique(project_id,id),
  foreign key(project_id,source_id) references akai.sources(project_id,id),
  foreign key(project_id,topic_id) references akai.topics(project_id,id),
  unique(source_id,topic_id,ordinal)
);
alter table akai.passages enable row level security;
revoke all on akai.passages from public, anon, authenticated;
