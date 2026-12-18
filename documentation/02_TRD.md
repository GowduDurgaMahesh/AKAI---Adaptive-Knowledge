# Technical Requirements Document

AKAI — Adaptive Knowledge AI

Document 02 of 06   /   Draft 1.0   /   16 December 2026

### Architecture decision

Build AKAI as an invitation-only web app. GitHub holds source, review history and the Launch AKAI link. External hosting serves the browser application. A small server API checks permissions and advances each project through six workspaces. No local model, terminal or GPU is required for ordinary use.

### What the first release must prove

A user can describe a product, correct the plan, inspect six documents and follow the same revision through design, coding, testing, review and publication. Every outcome links to evidence. A prepared file or an AI prediction cannot be reported as a successful test.

### Decision status

Chosen for the prototype — a TypeScript web application, Cloudflare Pages and Workers, Supabase Auth and PostgreSQL, and GitHub for source management. These are engineering selections for evaluation. No account or deployment is provisioned by this document.

Conditional — AI model eligibility, editable Figma output, isolated execution and automated publication must pass the checks on page 8. All six workspaces remain mandatory.

### Reading guide

02   Technology and repository   /   03   Services and ₹0 rules

04   Access and credentials   /   05   Workflow and knowledge

06   Design, execution and release   /   07   Interfaces and configuration

08   Verification and blockers   /   09   Official references

## Technology and repository

Use one private repository, AKAI-Adaptive-Knowledge-AI, with npm workspaces and one lockfile. Keep the desktop starter in its original history if imported. Do not migrate its local task database into the web service automatically.

### Proposed compatibility baseline

Build — Node.js 22.12+ within the 22 line and npm 10 for the initial compatibility test. Build the browser bundle with Vite 7. The API targets the Workers runtime. Node is a build tool here.

Browser — React 19, TypeScript 5 in strict mode, React Router 7, Tailwind CSS 4 and accessible native controls. Add TanStack Query 5 for server state. Keep form drafts local to each view. Load editors only when opened.

Server — TypeScript, Hono 4 for HTTP routes, Zod 4 for structured input and model output, Supabase JS 2 and PostgreSQL full-text search. Use SQL migrations and a separate database test fixture.

Quality — Vitest 3 for units, Playwright 1 for browser journeys, axe-core 4 for accessibility checks and Wrangler 4 for Worker builds. These are proposed major lines. Resolve supported patches, check compatibility and commit exact versions before development. Record runtime and dependency changes in review.

### Repository boundaries

apps/web — routes, screens, components, project state and API client.

apps/api — HTTP handlers, session checks, quotas and connector callbacks.

packages/core — coordinator, document validation, approval rules and six workspace handlers. packages/contracts holds shared request and event types.

integrations — providers, GitHub, Figma, OAuth, MCP and local adapters. supabase/migrations holds ordered SQL. tests holds fixtures and end-to-end checks.

documentation — six numbered Markdown files. PROJECT_KNOWLEDGE.md stays at project root. Use kebab-case paths, PascalCase components, camelCase functions and snake_case SQL. Keep secrets and temporary data outside Git.

## Services and ₹0 rules

The limits below are planning inputs from official documentation. Check the actual account before enabling a connector. Unknown billing, a mandatory card, paid overages or expiring trial credit disqualify a required service.

### Hosting and data

Cloudflare Pages [1–2] — connect only the AKAI repository, select main, run the locked web build and publish apps/web/dist. Use the assigned pages.dev URL in the README and website field after verification. Free plan allowance is 500 builds per month. Limit previews and never put secrets in the build.

Cloudflare Workers [3] — serve the API on a separate origin. Free limits include 100,000 requests per day and 10 ms CPU per request. Keep handlers small. Use bounded database operations and return a task ID for deferred work. No generated code runs in the API.

Supabase Free [4] — use one project for AKAI and local fixtures in CI. The free allowance includes a 500 MB database, two active projects and pausing after one week of inactivity. Reserve the second project for the inventory demo if available. Do not assume a database for every generated app.

### AI routing

Try Workers AI with gpt-oss-20b for structured plans [5–6]. Measure quality and usage before adopting it. The account shares 10,000 Neurons per day on Free. This is a compute allowance, not a fixed request count. Preserve Nemotron as a preferred candidate if a suitable zero-cost endpoint is verified.

Gemini Free is an optional second provider for approved public inputs only [7]. Free-tier content may be used for product improvement. Keep private code, personal information and secrets out of this route. Hugging Face provides optional public references. Ollama is an opt-in local connector.

### Stop rule

Before dispatch, check plan, permitted use, privacy, quota and maximum job size. Reserve a conservative allowance per job. Require provider-side no-spend enforcement. If uncertain, disable that path. Offer a free alternative, reduce the task with consent, or checkpoint and pause.

## Access and credentials

### Invitation and sign-in

Configure Supabase GitHub OAuth [8] with the exact callback URL. Allow only the deployed return route. The owner creates a single-use invitation tied to the intended verified GitHub identity and an expiry. Deliver the link privately. Never put an invitation in the public README.

Authenticate first, then check active membership. An authenticated visitor without an invitation sees no project data. Match immutable account IDs. Reject mismatches, expired invitations and reuse. A trusted setup step binds the initial owner ID. The first visitor cannot claim ownership.

### Permissions and storage

Owner — invites, revocation, project assignments, key administration and sensitive approvals. Collaborator — assigned projects and allowed actions only. A read-only role is optional. Recheck current membership on every operation, including previously issued links and API calls.

Use PostgreSQL row-level security for project records and private storage policies for files. All project records carry project_id. Check membership at the server and database. Keep administrative credentials out of normal user queries. Document 05 will define exact keys, indexes and policies.

### Four credential boundaries

1. Global provider settings support a multi-model gateway plus a primary provider and eligible backups. Gateway and provider access each require their own verified terms.

2. Allow one active credential per workspace. Use it first. If missing, use the permitted global route. A rejected privacy or billing check cannot be bypassed by fallback.

3. The AKAI master credential belongs to owner administration only. Require a fresh owner session for destructive changes. It cannot reveal provider secrets or approve its own work.

4. Generate separate random internet-client keys. Display once, store a keyed digest, limit by project, action, lifetime and quota, and check revocation on each request. Provider keys require reversible encryption with the wrapping key outside the database.

## Coordinator and knowledge

### One enforceable workflow

Intake → research → clarification → documents → readiness check → acquisition → design → development → testing → privacy review → approved release → consolidation.

The browser, external API and all integrations submit commands to the same coordinator. A model proposes a structured action. The server validates it against role, project state, cost and approval requirements. The model has no direct permission to write or publish.

### Six files before implementation

Create 01_PRD.md, 02_TRD.md, 03_APP_FLOW.md, 04_UI_UX_BRIEF.md, 05_BACKEND_SCHEMA.md and 06_IMPLEMENTATION_PLAN.md in that order. Store a revision and content hash for each. Document 02 of every generated project contains its consolidated tools and connection inventory.

Map each must-have to an acceptance check and a workspace. Missing sections, contradictions or unowned requirements block the affected implementation. Changes reopen dependent documents and invalidate stale checks. Routine edits continue without a separate approval for every document.

### Acquisition and memory

Plan topics and source versions. Start with approved official sources, selected GitHub files and user uploads. Apply download size and type limits. Treat fetched content as untrusted evidence. Store origin, date, version, content hash and linked topic. Mark missing or contradictory evidence visibly.

Deduplicate by hash. Retrieve only a few relevant passages using PostgreSQL text search, filtered by project. Summaries link to sources. This is retrieval and feedback, with no model retraining.

After completion, update PROJECT_KNOWLEDGE.md with decisions, fixes, versions, tests, limitations, live revision and follow-up steps. Verify it by reading the saved revision before removing temporary material. Retain the six specifications and source history. Disclose provider retention separately.

### Recovery

Persist each transition and a unique operation ID. On restart reconcile GitHub and hosting results before repeating writes. Expired approvals and quota pauses resume from the last verified step.

## Design, execution and release

### W1 and W2   /   Plan and design

W1 owns the workflow on page 5. W2 produces accessible layouts with linked navigation, mobile screens and loading, empty and error states. In direct mode produce inspectable views. In Figma mode export a validated layout description to an authorised plugin that builds editable frames and components [9].

The user opens the plugin in an editable file. Verify a frame, editable text and a working return link. Browser availability, plan permissions and plugin distribution must be demonstrated. An image export alone fails this requirement.

### W3 and W4   /   Code and tests

Manual mode returns complete files, paths, checks and instructions without repository writes. Automatic mode uses a GitHub App installed on selected repositories [10]. Request limited installation tokens, create a working branch and open a pull request with a diff. Never alter protected workflows automatically.

Use standard GitHub-hosted Linux Actions only for authorised repository CI [11]. Check the actual included compute and storage before dispatch. Exclude larger runners. Use an account with no payment method or verified hard stops. Do not treat Actions as a general code execution service.

For a restricted first test, run reviewed static browser fixtures on a disposable isolated origin without credentials or access to AKAI data. Unreviewed arbitrary builds require a separately proven disposable sandbox with CPU, memory, time, file and network limits. Until then mark those runs blocked. Record command, revision, result and sanitised evidence.

### W5 and W6   /   Review and publish

Check access boundaries, dependencies, secret handling, sensitive data and fairness cases. Reopen failed tasks and rerun affected tests. Unresolved critical issues block release.

Bind approval to commit, artifact hash, destination, visibility and rollback action. Publish only the approved artifact through a separate authorised release step. Verify live version and critical journey. If unhealthy, stop promotion and restore the prior verified artifact under the approved rollback plan. Treat database rollback separately.

## Interfaces and configuration

### API contract

Serve JSON over HTTPS under /api/v1. Validate every request. Require a session or scoped client key. Use opaque IDs and a request ID for support. Never return raw provider errors or secrets. Examples below describe the intended contract.

POST /projects creates an authorised project. POST /projects/{id}/tasks accepts goal, mode and constraints. Require an Idempotency-Key for writes. Return 202 with task ID, state and status URL for queued work.

GET /tasks/{id} returns stage, progress, gaps, evidence and next action. GET /projects/{id}/knowledge returns permitted records. POST /tasks/{id}/resume rechecks permissions, revision and budget.

POST /approvals/{id}/decision accepts approve or deny against a specific revision. Require an authorised human session. Key administration and invitation routes are owner-only. Reject stale actions with 409 and exhausted quotas with 429 plus retry guidance.

### Integration setup

For GitHub, install the App only on selected repositories and verify callback signatures. For remote MCP tools, register permitted operations, review data sharing and test disconnect. An optional local adapter must initiate its connection and be revocable. Keep all three behind the same approval checks.

### Environment names only

Browser — VITE_API_BASE_URL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY. Treat all VITE variables as public.

Worker settings — ALLOWED_ORIGIN, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, GITHUB_APP_ID, AI_MODEL_ID, COST_MODE. Permit only zero-cost mode. Bind Workers AI as AI.

Worker secrets — GITHUB_APP_PRIVATE_KEY, GITHUB_WEBHOOK_SECRET, KEY_WRAP_SECRET, CLIENT_KEY_PEPPER. Store optional provider secrets encrypted. Store GitHub OAuth credentials in Supabase Auth settings.

Use separate preview and production settings. Keep .env.example value-free. Keep deployment credentials in protected release settings. Never send them to model providers or test jobs.

## Verification and blockers

These are proposed acceptance tests. None has been run against a deployed AKAI system. Record results, cost evidence, revision and date for each before accepting the first release.

### Proofs required before committing to the stack

01   Free account check — confirm no mandatory card, expiring credit, paid fallback or silent overage for every required service. Verify permission for the intended use. If a service fails, evaluate a replacement and document the remaining gap.

02   AI and runtime — compare representative plans, missing data and invalid model responses. Confirm the chosen model works at ₹0, measure Worker CPU time and simulate quota exhaustion. Ensure a private task never silently switches to a public-data route.

03   Design and execution — demonstrate editable Figma output and a working browser-only path. Demonstrate isolated builds with resource limits and no secrets. If either cannot be verified at ₹0, the full release remains blocked.

04   Recovery and release — prove that a lost connection does not duplicate a commit or deployment. Check rollback on a disposable target and confirm the restored revision. Verify both GitHub links on phone and laptop.

### Two end-to-end reference projects

Portfolio website — direct design, manual delivery, navigation and responsive checks. Confirm manual mode never writes to GitHub. Publish after separate approval and verify the live site.

Inventory application — editable Figma design, automatic branch edits and authenticated storage. Add stock, reload, verify persistence, check that another project cannot read it, revoke a collaborator and test a follow-up change after cleanup.

### Release decision

Require six consistent documents per project, evidence from all six workspaces, successful required checks on the current revision, no unresolved critical issue and ₹0 in mandatory charges. Record blocked, failed, untested and passed as distinct states. No exception silently reduces the PRD scope.

Next document — 03_APP_FLOW.md maps entry, invitations, workspace transitions, approval dialogs and recovery paths.

## Official references

Service documentation reviewed on 16 December 2026. Select any title below to open the official reference. Verify quotas and model availability again before activation.

[1. Cloudflare Pages • GitHub integration](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)

[2. Cloudflare Pages • Build limits](https://developers.cloudflare.com/pages/platform/limits/)

[3. Cloudflare Workers • Runtime limits](https://developers.cloudflare.com/workers/platform/limits/)

[4. Supabase • Plans and project limits](https://supabase.com/pricing)

[5. Workers AI • Daily allowance and pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

[6. Workers AI • Model catalog](https://developers.cloudflare.com/workers-ai/models/)

[7. Gemini API • Pricing and data use](https://ai.google.dev/gemini-api/docs/pricing)

[8. Figma • Plugin API and editable nodes](https://developers.figma.com/docs/plugins/api/figma/)

[9. GitHub Apps • Installation tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app)

[10. GitHub Actions • Billing and usage](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

[11. Supabase Auth • GitHub sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)

### Scope of verification

The sources document platform features and plan conditions. They do not certify AKAI’s account eligibility, runtime performance, integration permissions or total operating cost. Proposed library versions require a clean installation and compatibility test.
