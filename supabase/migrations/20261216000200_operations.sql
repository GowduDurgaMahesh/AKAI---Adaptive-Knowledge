-- AKAI / Phase 02 / Operations

create table akai.secrets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  ciphertext bytea not null,
  nonce bytea not null,
  key_version int not null,
  purpose text not null,
  revoked_at timestamptz,
  unique(key_version,nonce)
);
alter table akai.secrets enable row level security;
revoke all on akai.secrets from public, anon, authenticated;

create table akai.provider_routes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  provider text not null,
  model text not null,
  slot text not null check(slot in ('primary', 'backup', 'gateway', 'workspace')),
  workspace smallint check(workspace between 1 and 6),
  secret_id uuid,
  priority int not null,
  eligibility text not null check(eligibility in ('unknown', 'eligible', 'blocked')),
  privacy_class text not null,
  checked_at timestamptz not null,
  active boolean not null,
  foreign key(secret_id) references akai.secrets(id),
  check ((slot='workspace')=(workspace is not null))
);
alter table akai.provider_routes enable row level security;
revoke all on akai.provider_routes from public, anon, authenticated;

create table akai.connections (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  kind text not null,
  external_id text not null,
  scopes text[] not null,
  secret_id uuid,
  state text not null check(state in ('connected', 'revoked', 'pending', 'failed')),
  verified_at timestamptz,
  unique(project_id,id),
  foreign key(secret_id) references akai.secrets(id),
  unique(project_id,kind,external_id)
);
alter table akai.connections enable row level security;
revoke all on akai.connections from public, anon, authenticated;

create table akai.client_keys (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  prefix text not null unique,
  digest bytea not null unique,
  owner_id uuid not null,
  scopes text[] not null,
  request_limit int not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  unique(project_id,id),
  foreign key(owner_id) references akai.accounts(id),
  check(request_limit>0)
);
alter table akai.client_keys enable row level security;
revoke all on akai.client_keys from public, anon, authenticated;

create table akai.master_keys (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  owner_id uuid not null,
  digest bytea not null unique,
  prefix text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  foreign key(owner_id) references akai.accounts(id)
);
alter table akai.master_keys enable row level security;
revoke all on akai.master_keys from public, anon, authenticated;

create table akai.quota_windows (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  bucket text not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  unit text not null,
  ceiling bigint not null,
  reserved bigint not null,
  used bigint not null,
  unique(bucket,window_start), check(window_end>window_start and reserved>=0 and used>=0 and ceiling>=0 and reserved<=ceiling-used)
);
alter table akai.quota_windows enable row level security;
revoke all on akai.quota_windows from public, anon, authenticated;

create table akai.operations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references akai.projects(id),
  actor_ref text not null,
  dedup_key text not null,
  request_hash text not null,
  kind text not null,
  state text not null check(state in ('queued', 'running', 'blocked', 'failed', 'cancelled', 'complete', 'reconciling')),
  payload jsonb not null,
  attempts int not null,
  due_at timestamptz not null,
  lease_until timestamptz,
  external_id text,
  result jsonb not null,
  unique(project_id,id),
  unique(project_id,actor_ref,dedup_key), check(attempts>=0)
);
alter table akai.operations enable row level security;
revoke all on akai.operations from public, anon, authenticated;

create table akai.creation_receipts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid not null,
  dedup_key text not null,
  request_hash text not null,
  project_id uuid not null,
  foreign key(actor_id) references akai.accounts(id),
  foreign key(project_id) references akai.projects(id),
  unique(actor_id,dedup_key)
);
alter table akai.creation_receipts enable row level security;
revoke all on akai.creation_receipts from public, anon, authenticated;
