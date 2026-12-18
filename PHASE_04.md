# AKAI • Phase 04
## Provider routing and task recovery

The default configuration makes no AI calls. This release covers task dispatch and monitoring. Research, code execution and deployment remain separate milestones. Automatic mode records intent. It grants no permission to run code.

## Run the local checks for ₹0

Extract the ZIP and open the AKAI folder. To use Git history instead, clone AKAI.bundle into a new folder and switch to phase-04/routing. Use Node 22.12 or newer.

~~~sh
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

Without accounts, the browser offers the setup screen and Phase 01 preview. To exercise routing without AI keys, follow supabase/README.md to configure a disposable PostgreSQL 17 installation. After building, run the following in PowerShell.

~~~powershell
$env:AKAI_BRIDGE="1"
npm run test:db
~~~

The bridge runs the compiled Worker with real migrations, simulated identity, a local SQL transport and a fake AI response. The optional Python Playwright check in tests/db/browser_smoke.py uses mocked services. Never install database fixtures in a real project.

## Configure an invited development environment

1. Complete PHASE_03.md for GitHub sign-in and owner setup. Apply migrations 001 through 007 once in filename order. An existing Phase 03 database needs only 20261216000700_routing.sql. Keep the akai schema private.
2. In apps/web/.env.local set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Leave VITE_API_BASE_URL empty for local use. For separate hosting use the Worker origin without a trailing slash.
3. For local development put server settings in the repository root .env.local. Use the matching SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, ALLOWED_ORIGIN=http://localhost:5173 (adjust to the actual browser origin), COST_MODE=zero-only and FREE_ROUTES=[]. In hosting use Worker bindings and secret storage. Never expose keys through VITE_ variables, version control or request logs.
4. Run the following command twice in a private terminal. Save one value as WORKER_PROOF and the other as KEY_WRAP_SECRET. Preserve the wrapping secret securely. Changing it without re-encryption makes existing credentials unreadable.

~~~sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
~~~

5. From the root, compute the verifier from the literal proof string. Use only the resulting digest in the SQL below under the trusted database owner role.

~~~sh
node --env-file=.env.local -e "console.log(require('node:crypto').createHash('sha256').update(process.env.WORKER_PROOF).digest('hex'))"
~~~

~~~sql
select akai.install_worker_verifier('<replace with the 64 lowercase hex digest>');
~~~

6. Restart Vite. Sign in as owner and open /settings/providers. Keep the allowlist empty until account terms, privacy and billing controls are verified. A project editor can submit a W1 task with no available route and check the paused status. W2–W6 require all six documents on the current revision.

## Decide whether a provider qualifies

The server trusts the operator's assessment. It cannot inspect a vendor billing account or guarantee future prices. Never add a payment method or enable paid overages for AKAI. If free usage, a provider-enforced spending stop or privacy terms cannot be verified, keep the route disabled. Recheck before replacing any credential. Use only dedicated accounts. Other apps consuming the same quota are invisible to AKAI.

FREE_ROUTES is a JSON array. Each entry requires provider (groq, nvidia or openrouter), exact model ID, free and hardStop both true, privacy (private or public), expires (UTC ISO timestamp) and limit (integer daily request ceiling from 1 to 1000). OpenRouter requires a model ending in :free. This deliberately expired example cannot enable a route.

~~~json
[{"provider":"groq","model":"example-only","free":true,"hardStop":true,"privacy":"private","expires":"2000-01-01T00:00:00.000Z","limit":1}]
~~~

The owner registers the matching route and key. AKAI encrypts the credential with AES-256-GCM. A private label still permits sending the submitted goal to the approved external service. Avoid sensitive prompts. Task records include the goal and result. Long-term consolidation and cleanup are pending.

Select only acceptable destinations per task. AKAI checks the workspace override, primary, gateway and backup in order before sending. An unapproved destination cannot receive the goal. A dispatched request never switches providers automatically. Daily UTC reservations count attempts conservatively, including provider errors. A lower vendor limit can still cause a rejection.

## Task API and recovery

Use a signed-in Supabase bearer token under /api/v1. Send JSON and an Idempotency-Key of 8–128 letters, digits, underscores, colons or hyphens for submission and resume. Reuse the same key and payload on transport retries. Use a fresh key for each new command.

|Request|Purpose|
|---|---|
|GET providers?project=UUID|List available route metadata for a project.|
|POST providers or providers/disable|Owner registers a route or disables it by route UUID.|
|POST projects/UUID/tasks|Supply goal, workspace 1–6, privacy, approved route UUID array and optional mode.|
|GET projects/UUID/tasks or tasks/UUID|Read the list or current state, operation and checkpoint. A 202 response alone does not indicate completion.|
|POST tasks/UUID/recover|Supply operation UUID to pause an abandoned queued job with zero attempts.|
|POST tasks/UUID/resume|Supply the latest version after fixing a known pause.|
|POST tasks/UUID/resolve|Owner supplies operation UUID and review evidence to close an uncertain attempt as cancelled.|

On 409 refresh status and check for changed inputs. On 429 inspect the saved task and wait for capacity. After a timeout or lost response, check status before doing anything else. An expired running lease or ambiguous outcome requires reconciliation. Check the vendor activity record, record the result without secrets and close the operation only after review. Leave unresolved cases paused. Closing charges the local reservation and never replays the request.

## Release boundary

No GitHub remote, hosted OAuth session, live billing limit, live inference or deployment was verified. Before Phase 05 live testing, confirm an eligible route at zero cost. Continue with simulated responses if none qualifies.
