# Implementation Plan

AKAI • Adaptive Knowledge AI   /   Draft 1.0   /   16 December 2026

Build an invitation-only web application that carries a project from an idea to a verified release. The first milestone is a private, resumable project with six consistent documents. The first release requires all six operating workspaces and ₹0 mandatory service spend.

### Delivery sequence

01. **Foundation • phases 1–3** — Build the web and API shell, migrate the 28 tables, then prove owner and collaborator isolation. Pages 2–3.

02. **Coordinator • phases 4–6** — Implement durable tasks, provider controls, research, six documents and temporary knowledge. Page 4.

03. **Production workflow • phases 7–10** — Connect design, file delivery, isolated checks, privacy review, approval and publishing. Page 5.

04. **User journeys • phases 11–13** — Connect external clients, finish responsive states and run the two reference projects plus a follow-up change. Pages 6–7.

05. **Release • phase 14** — Deploy AKAI itself, verify the GitHub links and rehearse recovery. Page 8. The consistency review is on page 9.

### How to use this plan

The implementer records each exit check with its revision, evidence, date and cost. Mark work planned, running, blocked, failed or passed. A missing test stays untested. A mock demonstrates interface behaviour only. It cannot establish that an external integration works.

Proceed independently through reversible tasks. Obtain a human decision before sensitive or destructive actions. Independent work may continue when a dependency is blocked. Never mark the dependent feature complete.

## Phase 1 • Repository and feasibility

Entry • Use the six drafts as the starting requirements. Review the dependency decisions on page 9 before choosing services. Keep the existing desktop starter recoverable.

### Establish the build

1. Inspect AKAI-Adaptive-Knowledge-AI before writing. If absent, initialise a private GitHub repository. Preserve prior work on its current branch. Build on a new branch. Put all six numbered Markdown files under documentation/.

2. Create npm workspaces for apps/web, apps/api, packages/contracts and packages/core. Add integrations, supabase/migrations and tests as their first real files are created. Follow the TRD compatibility baseline. Pin working patches in one lockfile.

3. Add a value-free .env.example using Document 02. Separate preview and production settings. Keep private values outside Vite, repository files, logs and test reports. Build a React route shell, a Worker health response and a typed error contract.

4. Define root scripts for npm run typecheck, npm test and npm run build. Run them after npm ci on a clean checkout. Keep preview publication manual until release controls exist.

### Prove the risky dependencies early

|Proof|Evidence before relying on it|
| --- | --- |
|Hosting and AI|Check the actual account, intended use, free limits, privacy terms and enforced spending stop. Record CPU time and model usage on a sample request.|
|Figma|From the browser, verify the proposed plugin or permitted alternative can create an editable frame and text and return a usable file link at ₹0.|
|Execution|Run a harmless fixture in a disposable restricted environment. Verify isolation, time and resource limits, cleanup and no access to application secrets.|

Exit • Save the clean build report and a pass or blocker for each service. Reject expiring credits, mandatory cards, unknown costs and automatic paid fallback. Continue with independent modules only where a proof remains open.

## Phases 2–3 • Database and access

### Phase 2   Rebuild the data model

Entry • Phase 1 build and a disposable PostgreSQL test environment. Use the exact fields and constraints in Document 05. Apply grants and row-level security alongside table creation.

|Migration|Create in listed order|
| --- | --- |
|001 • Identity|accounts, projects, memberships, invitations. Leave the current revision pointer nullable and defer its foreign key.|
|002 • Operations|secrets, provider_routes, connections, client_keys, master_keys, quota_windows, operations, creation_receipts.|
|003 • Workflow|tasks, messages, revisions, runs, artifacts. Add the composite current revision reference after revisions exists.|
|004 • Knowledge|document_versions, revision_docs, requirements, topics, sources, passages. Add full-text search and scoped retrieval indexes.|
|005 • Release|checks, findings, approvals, releases, audit_events. Add private object rules, transaction helpers and the remaining indexes.|

Exit • Rebuild twice from empty fixtures. Confirm 28 application tables, no cross-project parent references and no unrestricted reads. Roll back a failed migration on disposable data. Never reset a live database for this check.

### Phase 3   Sign-in and invitations

Entry • Phase 2 passed. Configure GitHub OAuth with Supabase Auth and an exact preview callback. Bind the initial owner through trusted setup. Implement /login, /invite/:token, /invite/accept, /access and /projects. Protect every API and file read separately.

Create two projects and separate test identities. Match the verified provider subject, lock and consume invitations once, and assign project membership in the same transaction. Add project creation, revocation, sign-out and safe return paths.

Exit • The intended user enters only the assigned project. Wrong identity, duplicate acceptance, expired invitation, revoked session and saved file link all fail safely. A double submission creates one project.

## Phases 4–6 • Coordination and knowledge

### Phase 4   Durable work and cost controls

Entry • Phase 3 identity checks pass. Implement /api/v1 task submission, status and resume with a shared command validator. Persist task, checkpoint and operation together. Prevent duplicate writes and reconcile uncertain external results before retrying.

Add the provider registry, encrypted credentials and quota reservations. Resolve one active workspace override first, then eligible global routes. Check project privacy, account limits and ₹0 enforcement before every dispatch. Use a test adapter to force timeout and quota failures.

Exit • Identical retries return one task. Changed payloads return 409. Concurrent requests cannot overspend. Exhaustion returns 429 or a visible pause. A private request cannot silently change providers.

### Phase 5   W1 coordinator and research

Entry • Phase 4 contracts and an eligible AI route for live validation. Wire Projects, Overview, Chat, Research and Task details to saved records. Collect the goal and constraints. Separate confirmed facts, assumptions, evidence and material questions.

Compare available alternatives, record dated sources and explain feasibility. Validate structured model responses before use. Give users a correction path. Start drafting when material questions are resolved.

Exit • A corrected inventory brief survives refresh. Unsupported claims stay labelled. Invalid output cannot start a tool. A missing AI service shows a blocker. Require a real provider response before passing W1.

### Phase 6   Documents and knowledge

Entry • Phase 5 task and research records. Generate the PRD, TRD, App Flow, UI/UX Brief, Backend Schema and Implementation Plan in order. Record versions, acceptance checks and dependencies. Add source import, provenance, deduplication, search and conflict review.

Exit • Remove a required section and confirm affected work stops through both web and API. Restore it and confirm work resumes. Compare two revisions. Search returns only authorised passages. A disputed claim reopens the affected decision.

## Phases 7–10 • Design through release

### Phase 7   W2 design

Entry • A validated six-document snapshot. Build screen selection, responsive preview and direct implementation. Connect Figma through scoped authorisation, preview requested access and verify the returned design. Retain revision IDs and annotations.

Exit • Show linked screens on phone and desktop. Independently verify editable Figma text, a frame and the return link. If unavailable, keep the Figma requirement blocked. A screenshot cannot pass it.

### Phase 8   W3 development

Entry • Approved-scope design revision and a verified GitHub integration for automatic mode. Deliver complete files with paths and basic check results in manual mode. In automatic mode, select the repository, compare the base and create a working branch and pull request.

Exit • Manual delivery makes no repository write. Automatic edits produce a reviewable diff. A changed base stops conflicting writes. Repeating a request does not create another commit. Store the exact artifact hash.

### Phase 9   W4 testing and W5 security

Entry • Phase 8 artifact and a proven isolated execution route. Run unit, integration and journey checks. Store redacted results against the exact revision. Review permissions, dependencies, privacy, unsupported assumptions and fairness cases. Return failures to W3.

Exit • Demonstrate one failing check, a linked correction and a passing rerun on the new revision. A critical unresolved finding or missing mandatory result blocks publication. Keep unreviewed code outside the application API and ordinary repository CI.

### Phase 10   W6 deployment of generated projects

Entry • Current evidence from W4 and W5. Implement the owner approval inbox and single-use decision endpoint first. Preview artifact, target, visibility, rollback plan and cost. Require an authorised human decision tied to those values. Queue publication once, reconcile provider results and verify the live journey.

Exit • Denial causes no publication. A changed target expires approval. Verify a successful release and a controlled rollback. Save and read back PROJECT_KNOWLEDGE.md before clearing temporary knowledge.

## Phases 11–12 • Connect every surface

### Phase 11   External API and integrations

Entry • The internal workflow and permission checks are shared across W1–W6. Use the same coordinator for internet clients. Never duplicate workflow rules in an API-only implementation.

1. Add owner-only issuance, scope, expiry, usage and revocation controls under /settings/keys. Reveal the client key once. Require fresh owner authentication for master administration. Keep raw provider credentials out of responses.

2. Expose project-scoped task submission, status, knowledge and resume. A client can see that approval is pending. Only an authorised human session can decide. Check the project, action, budget and revision on every request.

3. Complete /settings/integrations with connection instructions, consent, test and disconnect for GitHub, Figma, REST, OAuth, MCP and optional local tools. Return to the initiating workspace. Test a revoked connection during a queued task.

Exit • A scoped external app submits one task, polls and resumes it. Cross-project, expired and revoked requests fail. Neither an external key nor a model can approve publication. Normal browser use needs no local connector.

### Phase 12   Responsive finish and recovery

Entry • Working routes and real task states. Use the light navy-and-teal default and optional dark mode. Restore each account’s theme and current project. Exercise sidebar, bottom navigation, file comparisons, drawers, activity, membership and approval views.

Test 320, 390, 768, 1,024 and 1,440 px plus 200% zoom. Verify 44 px touch targets, readable focus, status labels, reduced motion, keyboard order, screen reader announcements and both themes. Include loading, empty, unavailable, stale and quota states.

Exit • Run the route checklist from Document 03. Back restores context, Escape never approves, failed saves retain input and revocation removes private content. Attach phone and desktop evidence to the tested revision.

## Phase 13 • End-to-end acceptance

Entry • Phases 1–12 have real evidence for all mandatory dependencies. Use isolated test accounts, an authorised preview environment and the same release candidate for all checks. Every result below is pending.

### Three connected journeys

|Journey|Required proof|
| --- | --- |
|A • Portfolio|Open both GitHub launch links in a preview context. Create a portfolio, correct an assumption, validate six documents and use direct design. Download manual files with no repository writes. Check navigation and mobile layout. Deny publication, then approve a new request and verify the site.|
|B • Inventory|Accept an invitation. Use editable Figma design and automatic branch edits. Add an item, refresh and verify persistence. Confirm separate project access is denied. Exercise a failed check, fix and retest. Publish the reviewed artifact. Revoke the collaborator and reopen a saved link.|
|C • Return visit|After verified cleanup, compare the inventory repository with memory. Request shared stock. Reopen dependent permissions, screens and tests. Force quota exhaustion, reconnect and resume once. Verify the new revision and absence of duplicate publication.|

### Evidence to retain

For each must-have record requirement ID, project, responsible workspace, revision, command or user action, expected outcome, observed result, evidence link, timestamp and spend. Record blockers honestly. Use a sanitised report with no private test data or credentials.

Run Vitest for unit checks, database fixtures for isolation, Playwright for browser paths and axe-core plus manual keyboard and screen-reader checks. Test dropped responses during approvals, file writes and publishing.

Exit • Both reference projects have evidence from W1–W6, every mandatory check passes on the current revision, no critical finding remains and all mandatory service charges total ₹0. Journey C passes after cleanup. Any missing mandatory proof holds the release.

## Phase 14 • Launch AKAI and recover

This phase deploys AKAI itself. Phase 10 builds the feature that releases a user’s project. Keep the two sets of credentials, permissions and deployment records separate.

### Before publication

Entry • Phase 13 report, reviewed commit and explicit owner approval of the production destination. Recheck spending stops, free capacity, recovery access and credential separation. Record the last known good version and verify a restorable data export with private handling.

1. Configure the production Supabase project, private storage rules, trusted owner and exact OAuth redirects. Apply reviewed migrations in order. Test access with separate identities. Halt on any failed integrity or permission check.

2. Deploy the Worker with restricted origins and server secrets. Bind the approved AI route. Check health, sign-in, access denial, task creation and quota pause against the production configuration without sending private sample data.

3. Publish the reviewed web build to the external host. Keep production promotion separate from preview builds. Confirm sign-in, project isolation and the critical browser journey on the deployed revision. Update both GitHub launch links after verification.

### Recovery runbook

|Failure|Response|
| --- | --- |
|Web or API regression|Pause new writes if needed. Restore the previous compatible web and API pair under the approved plan. For a first launch with no prior version, disable access and retain evidence.|
|Database mismatch|Stop dependent operations. Review compatibility and choose an authorised corrective migration or verified restore. Never infer data recovery from a frontend rollback.|
|Unknown release outcome|Look up the operation ID and provider result. Keep the release unverified until reconciled. Never issue an automatic duplicate publication.|

Exit • Verify both GitHub links on phone and desktop, owner and invited access, an uninvited denial, live revision and rollback readiness. Save the release record, verify project memory and review first-run errors and quota use.

## Cross-document review

The five earlier drafts agree on browser access, invitation-only membership, six workspaces, six development documents and zero mandatory spending. The following implementation decisions resolve ordering and ownership gaps. Carry them into the corresponding drafts during revision review.

### Decisions before coding

|Dependency|Proposed resolution|
| --- | --- |
|Design before code|Document 05 binds revisions to design and source identity. Start with a validated specification revision carrying explicit pending design and source states. W2 creates a design revision. W3 creates an artifact revision. Only the latter can support release evidence.|
|Database ordering|Create operations before runs. Create projects before revisions and add the current revision foreign key afterward. Preserve composite project references. Test rebuilds before adding production data.|
|Manual mode and Git|Store document history in PostgreSQL and offer export. An owner can separately authorise Git synchronisation. Manual file delivery never writes to a repository.|
|Production access|Test both link placements in a private preview repository. The public website address still requires sign-in and project access. Publish the stable GitHub links only after verifying the live release.|

### Requirement coverage

R1–R2 • Access and project control → phases 2, 3, 12–14. R3 • Knowledge → phases 5, 6, 10 and 13. R4–R6 • Credentials, external clients and integrations → phases 4, 7, 8 and 11. R7 • Ethical review → phases 5, 9 and 13. R8 • Recovery → phases 4, 10, 13 and 14.

### Open release conditions

No live account eligibility, Figma write path, isolated runner, cloud model performance or hosted rollback has been proven by this planning review. Record each result before claiming release readiness. If ₹0 is impossible for a required capability, present the gap and alternatives for an owner decision.
