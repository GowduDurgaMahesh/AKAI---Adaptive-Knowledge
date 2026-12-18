# Backend Schema & Authentication

AKAI • Adaptive Knowledge AI   /   Draft 1.0   /   16 December 2026

AKAI uses one Supabase PostgreSQL database for the platform. Every project has an explicit membership boundary. Generated applications keep their own business data outside AKAI’s platform tables. For example, AKAI records an inventory test result, while the inventory app stores the stock count.

### Architecture at a glance

01. **Sign in** — Supabase Auth verifies the GitHub account. AKAI separately checks the invitation, account status and project membership.

02. **Authorise** — A Cloudflare Worker validates each command. PostgreSQL policies and scoped transactions enforce the same project boundary.

03. **Coordinate** — One task owns multiple workspace runs. Each run identifies a revision and produces evidence, a decision request or a blocker.

04. **Publish** — A release refers to a tested artifact and one matching human approval. Only live verification can mark it verified.

05. **Remember** — Six development specifications and one project memory survive cleanup. Temporary passages expire after the handoff is verified.

### How to use this document

Pages 2–6 define the proposed data dictionary. Page 7 defines permissions. Pages 8–10 cover storage, credentials, APIs and background work. Page 11 gives migration checks and references.

This specification follows Documents 01–04. It describes the intended system before implementation. No production schema, credentials, deployment or test results are included.

## Identity and project boundaries

### Dictionary conventions for pages 2–6

Every table includes id uuid primary key and created_at timestamptz default now(). P adds project_id uuid referencing projects.id. G means global. Unless marked ?, fields are required. Time means timestamptz. Ref(name) means a uuid foreign key to that table. A suffix [] means an array. U means unique. Use text with CHECK constraints for closed status sets.

For every P table add U(project_id, id). Between P tables use a composite foreign key (project_id, parent_id) to (project_id, id). This rejects cross-project links even when the supplied parent ID exists. Bind (projects.id, current_revision_id) to revisions(project_id, id) after creating revisions. Restrict deletion by default.

|Table|Additional fields and constraints|
| --- | --- |
|G • accounts|auth_user_id Ref(auth.users) U, github_subject text U, display_name text, role text, state text, theme text, can_create boolean. Roles owner or collaborator. Theme defaults to light.|
|G • projects|name text, goal text, constraints jsonb, created_by Ref(accounts), mode text, state text, current_revision_id Ref(revisions)?, updated_at time. Mode manual or automatic. Each project’s id defines its boundary.|
|P • memberships|account_id Ref(accounts), role text, state text, granted_by Ref(accounts), revoked_at time?. U(project_id, account_id). Editor or viewer, active or revoked.|
|P • invitations|github_subject text, digest bytea U, role text, issued_by Ref(accounts), expires_at time, state text, accepted_by Ref(accounts)?, decided_at time?.|

### Invariants

Only trusted setup assigns the first owner. Enforce at most one active owner with a partial unique index. Prevent removal of the last owner except through a controlled transfer. A creator with can_create gets editor membership in the project creation transaction.

Index active memberships by (account_id, project_id), projects by updated_at and pending invitations by (project_id, expires_at). Never use an email, username or editable profile field as the identity key.

## Coordinator and six workspaces

Workspaces are six fixed capabilities. Each run references one workspace number, so a new project needs no empty workspace rows. W1 coordinates, W2 designs, W3 develops, W4 tests, W5 reviews security and W6 deploys.

|Table|Additional fields and constraints|
| --- | --- |
|P • tasks|goal text, constraints jsonb, parent_id Ref(tasks)?, mode text, actor_id Ref(accounts)?, client_id Ref(client_keys)?, state text, stage text, checkpoint jsonb, version int, updated_at time. Exactly one actor. Version increments on writes.|
|P • messages|task_id Ref(tasks), sender text, author_id Ref(accounts)?, body text, kind text. Identify user, assistant or system messages and distinguish assumptions, questions and corrections.|
|P • revisions|task_id Ref(tasks), parent_id Ref(revisions)?, manifest_hash text, git_sha text?, snapshot jsonb. U(project_id, manifest_hash). Snapshot binds brief, six document hashes, design and source identity.|
|P • runs|task_id Ref(tasks), revision_id Ref(revisions)?, workspace smallint, attempt int, state text, operation_id Ref(operations) U, started_at time?, ended_at time?, details jsonb. U(task_id, workspace, attempt).|
|P • artifacts|run_id Ref(runs), revision_id Ref(revisions), kind text, object_path text?, external_ref text?, sha256 text, verified_at time?. Require an object or allowed external reference.|

### State and retrieval

A task starts queued. Allowed states include running, waiting_input, waiting_approval, paused, blocked, failed, cancelled and complete. Resume rechecks the principal, revision, remaining budget and job status. Intake can run without a revision. W2–W6 require a validated one.

Index tasks by (project_id, updated_at), messages by (task_id, created_at), runs by (task_id, state) and artifacts by (revision_id, kind). Validate that run, task and artifact refer to the same revision chain. A changed artifact gets a new revision.

## Documents and acquired knowledge

### One record per saved version

|Table|Additional fields and constraints|
| --- | --- |
|P • document_versions|kind text, version int, body text, sha256 text, author_id Ref(accounts)?, run_id Ref(runs)?, verified_at time?. U(project_id, kind, version). Keep immutable content.|
|P • revision_docs|revision_id Ref(revisions), document_id Ref(document_versions), kind text. U(revision_id, kind). Require the referenced kind to match.|
|P • requirements|revision_id Ref(revisions), code text, description text, workspace smallint, acceptance text, state text. U(revision_id, code). Workspace between 1 and 6.|
|P • topics|task_id Ref(tasks), title text, target_version text?, state text, gap text?. Show unresolved, conflicting and verified evidence separately.|
|P • sources|origin text, retrieved_at time, source_version text?, digest text, state text, expires_at time?. U(project_id, origin, digest). Preserve separate origins for matching copies.|
|P • passages|source_id Ref(sources), topic_id Ref(topics), ordinal int, body text, search_vector tsvector, digest text. U(source_id, topic_id, ordinal).|

### Readiness and search

Require exactly one PRD, TRD, App Flow, UI/UX Brief, Backend Schema and Implementation Plan per ready revision. Verify document hashes, consistency and assigned acceptance checks in one transaction. Reject stale saves with 409. Memory is a separate seventh kind with one latest verified version per project.

Use a descending index on (project_id, kind, version), an index on sources(project_id, digest) and a GIN index on passages.search_vector. Generate the vector from body. Filter by authorised project and topic before returning ranked excerpts. Deduplicate equal passages in results while retaining citations.

## Evidence, decisions and releases

|Table|Additional fields and constraints|
| --- | --- |
|P • checks|run_id Ref(runs), requirement_id Ref(requirements), revision_id Ref(revisions), artifact_id Ref(artifacts)?, label text, result text, duration_ms int?, evidence jsonb. Require matching revision and a nonnegative duration.|
|P • findings|run_id Ref(runs), revision_id Ref(revisions), severity text, category text, summary text, owner_id Ref(accounts)?, state text, verified_at time?. Include privacy and fairness reviews.|
|P • approvals|task_id Ref(tasks), revision_id Ref(revisions)?, action text, payload jsonb, action_hash text, state text, expires_at time, decided_by Ref(accounts)?, decided_at time?, reason text?, consumed_at time?.|
|P • releases|artifact_id Ref(artifacts), revision_id Ref(revisions), approval_id Ref(approvals) U, target text, visibility text, operation_id Ref(operations) U, provider_ref text?, prior_id Ref(releases)?, state text, verified_at time?, evidence jsonb.|
|P • audit_events|actor_kind text, actor_ref text, action text, entity_kind text, entity_id uuid, outcome text, request_id uuid, detail jsonb. Append only. Record redacted metadata, never credentials.|

### Publication transaction

Lock the decision and current project revision. Require fresh approval from the owner, the exact artifact hash, destination, visibility, rollback plan and verified ₹0 cost. Check each required result on this revision and reject unresolved critical findings. Mark the decision consumed, create one queued release and enqueue one operation atomically.

A failed check remains failed in history. A new run supersedes it for the current revision. Report passed, failed, blocked and untested separately. Staleness follows revision changes.

Index checks by (revision_id, requirement_id, created_at), open findings by severity and revision, pending approvals by expiry, releases by project and date, and audit events by (project_id, created_at).

## Keys, integrations and job control

### Private operational tables

|Table|Additional fields and constraints|
| --- | --- |
|G • secrets|ciphertext bytea, nonce bytea, key_version int, purpose text, revoked_at time?. Unique nonce per encryption key. Only restricted server routines may use these records.|
|G • provider_routes|provider text, model text, slot text, workspace smallint?, secret_id Ref(secrets)?, priority int, eligibility text, privacy_class text, checked_at time, active boolean. Slots gateway, primary, backup or workspace.|
|P • connections|kind text, external_id text, scopes text[], secret_id Ref(secrets)?, state text, verified_at time?. U(project_id, kind, external_id). Include GitHub, Figma, OAuth, MCP and local tools.|
|P • client_keys|prefix text U, digest bytea U, owner_id Ref(accounts), scopes text[], request_limit int, expires_at time, revoked_at time?, last_used_at time?.|
|G • master_keys|owner_id Ref(accounts), digest bytea U, prefix text U, expires_at time, revoked_at time?. At most one active key for the owner. No provider access by possession alone.|
|G • quota_windows|bucket text, window_start time, window_end time, unit text, ceiling bigint, reserved bigint, used bigint. U(bucket, window_start). All counts nonnegative.|
|P • operations|actor_ref text, dedup_key text, request_hash text, kind text, state text, payload jsonb, attempts int, due_at time, lease_until time?, external_id text?, result jsonb. U(project_id, actor_ref, dedup_key).|

### Scope and indexes

For this draft, a workspace override is global to one of six workspace types and owner-managed. Enforce one active override per workspace and one active primary and gateway. Recheck project privacy before routing. Index due jobs by (state, due_at), live client keys by project and active connections by project and kind.

## Authentication and row-level security

### Sign-in and invitation acceptance

Configure the GitHub OAuth callback through Supabase Auth [1]. Link accounts to auth.users.id [2] and the verified GitHub provider subject. A login without an active account or invitation opens Access. Never bind privileges merely because an identity authenticated.

On acceptance, lock the invitation by its keyed digest. Check pending status, intended subject, expiry and current account state. Create or reuse the account, grant the membership and mark accepted in one transaction. Reject a second claim. Declining or revoking invalidates the token. Remove tokens from URLs and logs.

### Effective permissions

|Principal|Allowed access|
| --- | --- |
|Anonymous or inactive|No project reads, writes, files or administrative data. An invitation can only initiate verification before sign-in.|
|Active owner|Manage invitations, memberships, provider settings and releases. Require fresh authentication for sensitive operations. No raw secret reads through application screens.|
|Assigned editor|Read assigned project views and files. Submit tasks, corrections and reversible edits through validated commands. No key issuance, destructive writes or production approval.|
|Assigned viewer|Read approved project summaries and shared evidence only. No mutations, credentials or raw private logs. This role is optional in the PRD.|
|Scoped client|Access one project and explicitly granted actions within quota. No invitation, approval, user administration or key management.|

### Database enforcement

Enable RLS on exposed tables [3]. Restrict schema grants [4]. Default to denial. For reads require an active owner or active project membership with the appropriate role. For allowed mutations enforce both existing-row and resulting-row eligibility. Never trust a submitted project ID, role or account ID alone.

For UPDATE apply USING to old rows and WITH CHECK to new rows. Block changing project_id. Keep membership checks in narrowly scoped, non-recursive database helpers. Deny direct writes to decisions, credentials, evidence and membership. Service credentials bypass RLS [5]. Keep them out of normal user paths and apply explicit scope checks in privileged operations.

## Storage, privacy and cost controls

### Private object layout

Use private storage with storage.objects policies [6]. Resolve every opaque object ID against its project and the current reader’s rights. No public bucket or permanent download links. Serve private files through an authenticated read path that rechecks membership. Revocation cannot recall a file already downloaded.

|Object path within a project|Lifecycle|
| --- | --- |
|inputs/{sourceId}|Temporary approved import. Validate type and size before processing. Remove raw data after verified consolidation and expiry.|
|artifacts/{artifactId}|Immutable build, design or manual file bundle. Verify the content digest before use. Retain released versions needed for rollback.|
|evidence/{runId}/{fileId}|Sanitised test and review evidence. Limit access to authorised readers. Preserve evidence required to support release claims.|

Each path begins with projects/{projectId}/. Keep object names opaque. The project source repository holds code and version history. Manual delivery never writes to GitHub. Save document versions in PostgreSQL and export them on request.

### Secrets and usage

Generate high-entropy client, master and invitation tokens. Display generated credentials once. Store purpose-separated keyed digests with the pepper outside PostgreSQL. Encrypt recoverable provider and integration credentials using authenticated encryption with a versioned wrapping key outside the database. Rotate keys and mask all logs.

Reserve capacity atomically across the provider account and client buckets. Reserve once per operation. Record bucket IDs and reservation amounts in the operation payload. Reconcile each operation once. Unknown outcomes retain their reservation until resolved. Block dispatch if eligibility, privacy, current allowance or a provider-side hard stop cannot be verified.

### Cleanup safeguard

Check the latest saved PROJECT_KNOWLEDGE.md by reading it back and comparing its hash. Retain unsaved material if verification fails. Clear eligible temporary passages and raw objects only. Preserve source metadata, specifications, source files, verified history and rollback artifacts.

## HTTP commands and recovery

All paths use /api/v1. Validate inputs and caller scope before fetching or changing records. Reject reused write keys with a different request body. Return the original result for an identical retry after authorisation is rechecked.

|Endpoint or group|Behaviour|
| --- | --- |
|POST /projects|Check owner or can_create. Create project and membership together. Use the global creation receipt described below.|
|POST /projects/{id}/tasks|Validate goal, constraints and mode. Persist the task and queued operation. Return 202, task ID and status URL.|
|GET /tasks/{id}|Return stage, active run, blockers and permitted evidence. Never expose another project’s existence.|
|GET /projects/{id}/knowledge|Search approved topics and source metadata. Paginate results within the authorised project.|
|POST /tasks/{id}/resume|Verify actor, membership, revision, quota and previous operation status before resuming the saved checkpoint.|
|POST /approvals/{id}/decision|Owner session only. Bind decision to unchanged action and expiry. Deny leaves work intact. A stale approval returns 409.|
|POST /invitations and /keys|Owner administration. Scope to an assigned project. Use explicit revoke commands. Never replay a secret in a retry response.|

### Creation and retries

G • creation_receipts adds actor_id Ref(accounts), dedup_key text, request_hash text and project_id Ref(projects). U(actor_id, dedup_key). Apply the common ID and creation timestamp. Commit with project creation so a dropped response never duplicates a project.

Use 401 for absent authentication, 403 for forbidden actions, 404 for unavailable project resources, 409 for stale writes and 429 for exhausted allowances. Include a safe request ID and a recovery action. Delete or revoke access before clearing protected UI state.

## Events, integrity and recovery

### Database and external events

|Event|Required transaction or follow-up|
| --- | --- |
|Document saved|Compare expected version, append the new content and record affected requirements. Mark dependent work stale and expire obsolete pending approvals. Leave historical evidence intact.|
|Task queued|Commit task and operation together. A bounded worker claims a lease and rechecks scope. Perform external work after commit. Save the provider reference and final status.|
|Provider callback|Validate origin and signature against the configured connection. Deduplicate by provider, connection and delivery ID using operations. Ignore stale updates and never infer a successful test from a generic callback.|
|Workspace result|Attach verified evidence to the correct artifact and revision. A failed test creates a linked correction task. Recheck readiness before progressing.|
|Membership revoked|Invalidate membership immediately, deny future reads and cancel or suspend pending actions for that principal. Recheck already dispatched operations. Do not claim an external change was undone.|
|Release returned|Record provider reference. Verify deployed revision and core journey. Mark verified only on success. Run the approved rollback or request a fresh decision. Handle database recovery separately.|

### Constraints that span tables

Use foreign keys for membership and ownership. The server derives actor identity. Build actor_ref from the principal type and immutable ID. Authorise global provider routes separately from project-scoped connections. For cross-table rules, lock the relevant project, revision or quota rows in a consistent order inside the command transaction. Use triggers for timestamps and append-only audit recording. Never call an external service from a trigger.

When a lease expires, reconcile by stable operation ID before retrying a write. If the provider cannot establish the outcome, mark the task blocked for review. A scheduled or request-driven worker may resume eligible items within verified free compute limits. No always-on execution is assumed.

Project deletion is a separate owner-approved operation. Freeze writes, list retained data and external effects, then remove eligible objects and rows in dependency order. Report failures and external retention separately.

## Migration and acceptance checklist

### Proposed migration order

01   Private schemas, restricted grants, accounts and projects. Bootstrap the owner through trusted setup. Apply deny-by-default policies in each migration before exposing records.

02   Membership, invitations, credentials, routing and quotas. Then add tasks, messages, revisions, runs, artifacts, documentation and knowledge.

03   Checks, findings, decisions, releases, audit, operations and creation receipts. Add composite foreign keys, indexes, private storage policies and scoped commands. Verify a clean rebuild on disposable fixtures.

### Release tests • results pending

|Scenario|Required evidence|
| --- | --- |
|Identity and isolation|Wrong recipient, expired invite and repeated acceptance fail. An editor cannot access another project’s rows or files. Revocation blocks a previously valid session.|
|Document and task control|Missing document prevents affected work. Conflicting saves return 409. A fabricated result cannot advance the release.|
|Approval and recovery|A changed target invalidates approval. Two simultaneous decisions cannot publish twice. A lost response does not duplicate a task or release.|
|Privacy and cost|Secrets never appear in exports. Expired keys fail. Concurrent requests cannot exceed quota. Failed memory verification preserves temporary data.|

### Official Supabase references

- [1. GitHub OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)
- [2. User management](https://supabase.com/docs/guides/auth/managing-user-data)
- [3. Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [4. Securing the Data API](https://supabase.com/docs/guides/api/securing-your-api)
- [5. API keys and elevated access](https://supabase.com/docs/guides/api/api-keys)
- [6. Private storage access](https://supabase.com/docs/guides/storage/security/access-control)