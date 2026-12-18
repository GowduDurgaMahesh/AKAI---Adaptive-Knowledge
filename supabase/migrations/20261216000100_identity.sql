-- AKAI / Phase 02 / Identity

create schema akai;
revoke all on schema akai from public, anon, authenticated;
grant usage on schema akai to authenticated;
alter default privileges in schema akai revoke execute on functions from public;

create table akai.accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  auth_user_id uuid not null unique,
  github_subject text not null unique,
  display_name text not null,
  role text not null check(role in ('owner', 'collaborator')),
  state text not null check(state in ('active', 'suspended')),
  theme text not null default 'light' check(theme in ('light', 'dark')),
  can_create boolean not null default false,
  foreign key(auth_user_id) references auth.users(id),
  check (github_subject <> '')
);
alter table akai.accounts enable row level security;
revoke all on akai.accounts from public, anon, authenticated;

create table akai.projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  goal text not null,
  constraints jsonb not null,
  created_by uuid not null,
  mode text not null check(mode in ('manual','automatic')),
  state text not null check(state in ('active', 'archived', 'deleting')),
  current_revision_id uuid,
  updated_at timestamptz not null default now(),
  foreign key(created_by) references akai.accounts(id),
  unique(id,current_revision_id)
);
alter table akai.projects enable row level security;
revoke all on akai.projects from public, anon, authenticated;

create table akai.memberships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  account_id uuid not null,
  role text not null check(role in ('editor', 'viewer')),
  state text not null check(state in ('active', 'revoked')),
  granted_by uuid not null,
  revoked_at timestamptz,
  unique(project_id,id),
  foreign key(account_id) references akai.accounts(id),
  foreign key(granted_by) references akai.accounts(id),
  unique(project_id,account_id)
);
alter table akai.memberships enable row level security;
revoke all on akai.memberships from public, anon, authenticated;

create table akai.invitations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  github_subject text not null,
  digest bytea not null unique,
  role text not null check(role in ('editor', 'viewer')),
  issued_by uuid not null,
  expires_at timestamptz not null,
  state text not null check(state in ('pending', 'accepted', 'declined', 'revoked', 'expired')),
  accepted_by uuid,
  decided_at timestamptz,
  unique(project_id,id),
  foreign key(issued_by) references akai.accounts(id),
  foreign key(accepted_by) references akai.accounts(id),
  check ((state='accepted') = (accepted_by is not null)), check(expires_at > created_at)
);
alter table akai.invitations enable row level security;
revoke all on akai.invitations from public, anon, authenticated;
