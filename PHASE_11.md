# AKAI · Phase 11
## External API and integrations

An invited owner can give an application limited access to a project. One client key belongs to one project and one workspace. Tasks pass through AKAI's shared queue, revision checks, document and design gates, provider selection and quotas. Approval stays with an authorised human owner.

### 1. Install or upgrade

Extract the ZIP. Use the AKAI directory directly, or run these commands from its parent to keep Git history.

~~~sh
git clone AKAI.bundle AKAI-history
cd AKAI-history
git switch phase-11/external
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

Use Node 22.12 or newer. For a Phase 10 development database apply supabase/migrations/20261218001400_external.sql once. For a fresh database apply all 14 migrations in order. Keep disposable test fixtures out of hosted databases. Follow PHASE_03.md and PHASE_04.md for GitHub sign-in, invitation and Worker setup. The local preview alone cannot issue keys.

Keep COST_MODE at zero-only. Generate CLIENT_KEY_PEPPER once with `python -c "import secrets; print(secrets.token_hex(32))"`. Place it in the API Worker secret store or a private local .env. Keep it separate from WORKER_PROOF, KEY_WRAP_SECRET and SITE_PROOF. Never place secrets in VITE variables, command history, screenshots, or Git. Rotating the pepper invalidates existing client and master secrets. Revoke old records and reissue credentials after rotation.

### 2. Grant minimum access

Open Projects → API keys. Select a project, then select workspace 1 for the example. Choose submit, status and resume. Grant knowledge only if the application may read the entire verified project memory. Choose a lifetime request limit of 1–10,000 and expiry of 1–90 days. Optionally require an already connected service.

Select **Create client key**. Copy it into the application's server secret store and close the display. AKAI keeps only an identifying prefix and a keyed digest. If the secret is lost or the creation response fails, refresh the key list, revoke the affected entry and create another. The dashboard shows usage, expiry and last use.

The owner master key is a separate 30-day verification credential. Generation, verification and revocation require a live owner session created within five minutes. Sign out and back in through GitHub if prompted. This credential cannot replace a client key, provider token or human release approval.

### 3. Run the example

Use examples/AKAI_Client.mjs on a trusted Node server. No extra package is needed. Configure the following environment variables in the server process.

| Variable | Value |
|---|---|
| AKAI_ORIGIN | Trusted API origin without a trailing slash. For local development use http://localhost:5173 if Vite reports that port. |
| AKAI_PROJECT | Project UUID displayed in the API keys screen |
| AKAI_CLIENT_KEY | One-time client secret stored privately |
| AKAI_WORKSPACE | Number matching the key, default 1 |
| AKAI_GOAL | For example, “List the screens for a single-user stock tracker.” |
| AKAI_APPROVED_ROUTE | Optional route UUID from AI providers. Supply it only after checking the provider, privacy and zero-cost settings. |
| AKAI_REQUEST_ID | A unique 8–128 character ID for each write. Reuse the ID only for the same request. |

~~~sh
node examples/AKAI_Client.mjs submit
node examples/AKAI_Client.mjs status TASK_UUID
~~~

Replace TASK_UUID with the returned id. Without an approved route the task pauses and sends no prompt to a provider. Route consent is saved at submission. To add a different route, submit a new task with new consent. If an approved route was temporarily unavailable, restore its free capacity, set a new AKAI_REQUEST_ID and run the following.

~~~sh
node examples/AKAI_Client.mjs resume TASK_UUID
node examples/AKAI_Client.mjs status TASK_UUID
node examples/AKAI_Client.mjs knowledge
~~~

Resume first reads the current version and therefore needs both status and resume permissions. The example prints responses to the terminal. Keep output private. Knowledge requires the additional scope and an active, verified release on the current revision with a checked memory document.

### 4. HTTP contract

Use the base path `/api/v1/external/{projectUUID}`. Send the client key as a Bearer token in the Authorization header from a trusted backend. Writes require JSON and an Idempotency-Key header. Never put a secret into a URL.

| Method and suffix | Scope | Result |
|---|---|---|
| POST /tasks | submit | Task ID, operation and status URL |
| GET /tasks/{id} | status | Own task state, version, checkpoint, output and applicable approval status |
| POST /tasks/{id}/resume | resume | A queued retry for the supplied current version |
| GET /knowledge | knowledge | Verified memory body, version and SHA-256 for the current release |

Example submission with external provider dispatch disabled

~~~json
{"goal":"Plan the stock tracker","mode":"manual","workspace":1,"privacy":"private","approved":[]}
~~~

A resume body contains the version from the latest status response, for example `{"version":3}`. A 202 acknowledges a saved operation. Check status for the outcome. A repeated identical write avoids a duplicate task but still consumes request allowance. Polling consumes allowance too. A 429 with an ID means the task was saved and paused. A 429 without an ID means the client limit was reached. Check credentials for 401, scope for 403, resource availability for 404 and revision or request conflicts for 409. Workspace 6 can see the latest publication decision for the current revision. Client routes offer no decision command.

### 5. Connect services

Open Integrations from the project workspace. The owner reviews the destination and permissions, checks consent and selects **Connect and test**. Only a successful probe records the connection. Use **Return to workspace** to resume work. Existing GitHub and Figma configurations need this consent before use.

| Service | Setup and tested operation |
|---|---|
| GitHub | Follow PHASE_08.md. The Worker requests read access and checks the identity of each configured private repository. Code delivery retains its own confirmation. |
| Figma | Follow PHASE_07.md. Read the configured file root, then use Design for node verification. |
| REST | GET an operator-approved HTTPS JSON endpoint. |
| OAuth | Supply a preauthorised read token for an HTTPS account endpoint. Authorisation and token renewal happen at the provider. |
| MCP | Send an initialize request to a JSON-capable endpoint. This phase does not execute tools or process streaming replies. |
| Local | Optional authenticated HTTPS relay returning {"ok":true}. No local shell or relay is installed by AKAI. |

For the last four services set the API-only INTEGRATION_TARGETS secret to a JSON array. Register one entry per project and kind. Use rest, oauth, mcp or local. A token is optional for REST. Replace placeholders with trusted operator-controlled endpoints, UTC expiry and limited credentials. Omit any service without a verified free option.

~~~json
[{"project":"<project UUID>","kind":"rest","url":"https://service.example.invalid/health","zero":true,"expires":"<UTC expiry ending in Z>"}]
~~~

A linked client key requires a connected record with matching configuration. Tests are point-in-time checks. They do not continuously monitor provider availability. Disconnect displays the number of unfinished tasks, revokes linked keys and cancels queued or paused work. Already dispatched requests cannot be recalled. Review uncertain outcomes before retrying. Reconnecting never restores a revoked client key. Revoke the upstream credential separately when needed.

### 6. Verify the package

See Local_checks.txt and Evidence/Client_journey.json in the outer ZIP. Tests use a built Worker, disposable PostgreSQL databases, Chromium, simulated accounts and mock external services. No live provider account or public host was used. The example release uses a temporary loopback address that expires after testing.

For a full run use the Python and Chromium setup from PHASE_09.md, PostgreSQL 17 binaries in PGBIN and a compatible Chromium executable in CHROMIUM_PATH. In a POSIX shell from the built source directory run the following.

~~~sh
mkdir -p ../Evidence-test
AKAI_BRIDGE=1 AKAI_QUALITY=1 AKAI_RELEASE=1 EVIDENCE_DIR=../Evidence-test npm run test:db
python tests/db/browser_smoke.py
~~~

Local testing incurred ₹0. Live provider eligibility and spending limits require separate verification. Leave paid or uncertain targets disabled. Phase 12 covers responsive layout, accessibility and recovery.
