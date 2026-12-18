# AKAI Phase 02 • Database verification

The five ordered SQL migrations are under migrations/. Use a new disposable Supabase development project for eventual hosted verification. Do not run these files on an existing production instance. No hosted changes were made.

## Reproduce the local checks

Install Node and PostgreSQL 17 binaries. Run as a regular user from the repository root. No running database, API credentials or external account are needed. On Windows use WSL with PostgreSQL binaries inside Linux. The scripts were verified on Linux with Node 24 and PostgreSQL 17.12.

~~~sh
npm ci --no-audit --no-fund
# If initdb and pg_ctl are not on PATH, point PGBIN at the local PostgreSQL bin folder.
export PGBIN=/usr/lib/postgresql/17/bin
npm run test:db
npm run typecheck
npm test
npm run build
~~~

The harness creates its own temporary cluster with a random password on IPv4 loopback, builds two fresh databases, stops the server and removes only its temporary directory. It does not use DATABASE_URL. tests/db/fixture.sql defines test doubles for Supabase-managed schemas. Never apply that file to Supabase.

## Migration map

1. Identity • accounts, projects, collaborators and single-use invitation records.
2. Operations • routing, credential metadata, quotas, receipts and jobs.
3. Workflow • tasks, messages, revisions, runs and artifacts. Add the deferred project-to-revision reference here.
4. Knowledge • versioned documents, requirements, topics, sources and searchable passages.
5. Release • checks, findings, approvals, releases, audit, supporting indexes, policies and transaction helpers.

The application schema is akai. Keep it outside the exposed Data API schemas. The authenticated role gets scoped SQL reads only. A viewer gets project summary columns only. The owner and assigned editors can read project work records. Credential tables and direct browser writes remain closed. Storage objects in akai-private are blocked for direct anonymous and authenticated access. A future server route must verify membership and object ownership on every read. Do not enable public bucket access.

The create_project helper accepts an internal actor ID from a trusted caller only. The caller must derive it from the authenticated session. reserve_units covers a single window. Atomic reservations across multiple windows, idempotent reconciliation and provider-side billing checks belong to Phase 04. The six-document trigger checks file kinds and presence only. Semantic readiness, evidence validation, invitation consumption, encrypted credential handling and release dispatch are later application work. No raw secrets should be inserted.

## What was verified locally

- Both builds compare actual RLS-enabled tables to all 28 names in Document 05. A deliberate error after migration 005 rolls back its release table and bucket before a clean reapplication.
- A second owner, removal of the active owner, duplicate creation with changed content, an audit deletion and an invalid cross-project message and revision pointer are refused.
- A repeated identical creation returns the original ID. Task writes increment the version. Anonymous reads and direct client writes are refused. An editor sees only assigned work and loses access on revocation. Viewer access excludes task details.
- A permissive test policy on another bucket does not open private objects. Two concurrent reservations for one remaining unit produce one success.
- Missing specifications prevent W2. Six linked kinds permit a design run and edits to saved content are refused.

## Remaining integration checks

Verify actual Auth identity mapping and invite acceptance, JWT role behaviour, Data API grants, Storage policies and file routes in a disposable hosted environment before enabling production. No live provider, GitHub repository, OAuth client, hosted database or storage integration was provisioned. Phase 01 cloud feasibility conditions remain open. Retain the reviewed desktop starter separately.
