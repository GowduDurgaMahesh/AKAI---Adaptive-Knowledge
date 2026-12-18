# AKAI · Phase 14 — Studio launch and recovery

**HOLD · 18 December 2026.** The local launch rehearsal used candidate 4dcb678. There is no live AKAI URL, production release, approved destination, production backup or known-good production version. No GitHub link was changed. Local service spend was ₹0. The previous review remains open with 13 partial and five blocked rows. Recheck all mandatory evidence against the final candidate.

## What changed

- The supplied Worker configuration starts paused in default, preview and production environments. Configured deployments require AKAI_STAGE, AKAI_ACCESS set to enabled, an exact HTTPS ALLOWED_ORIGIN, AKAI_REVISION set to a full 40-character commit hash and COST_MODE set to zero-only. The local harness remains compatible when all three AKAI variables are absent. Keep the supplied stage binding on hosted deployments. The revision header reports operator configuration. Compare it with provider receipts and the deployed bytes before trusting it.
- A paused Worker returns HTTP 503 with Retry-After and no-store. The optional maintenance page in ops/maintenance has no backend dependency. The studio uses direct database RPCs too. A Worker pause alone cannot stop those calls.
- ops/pause.sql and ops/resume.sql are incident procedures for the exact 16-migration schema. They are outside the migration directory. The pause restricts project reads on 15 tables and removes four studio entry points. The separate generated-site grant stays intact. Previously downloaded data, privileged connections and requests already in flight require separate handling.
- The archive contains a local Git bundle, source, report, selected logs and sanitised evidence. The evidence directory includes earlier project release fixtures. Local_release.json describes Stockroom. Launch_record.json describes AKAI itself. The URLs in the sample project memories have expired.

## Reproduce the exercise

Run on a disposable POSIX test machine as a non-root user. Use Git, Node 22.12+, Python with runner/requirements.txt, tar, sandbox-capable Chromium and PostgreSQL 17. Set PGBIN to its binary directory and CHROMIUM_PATH to the Chromium executable. Keep real credentials and .env files outside the test tree. The source snapshot alone lacks the history needed for the fallback comparison.

~~~sh
set -e
git clone AKAI.bundle studio
cd studio
git switch phase-14/launch-recovery
npm ci --no-audit --no-fund
npm run typecheck
run=$(mktemp -d)
export EVIDENCE_DIR="$run/Evidence"
mkdir "$EVIDENCE_DIR"
cp ../Evidence/Phase13.json "$EVIDENCE_DIR/"
npm test > "$run/Local_checks.txt" 2>&1
npm run build
export AKAI_BRIDGE=1 AKAI_QUALITY=1 AKAI_RELEASE=1 AKAI_ACCEPTANCE=1
export AKAI_RESPONSIVE=1 AKAI_RESTORE=1 AKAI_INCIDENT=1
npm run test:db >> "$run/Local_checks.txt" 2>&1
python tests/db/browser_smoke.py >> "$run/Local_checks.txt" 2>&1
python tests/db/capture.py
python ops/rehearse.py
python ops/record.py "$EVIDENCE_DIR" --report-only
~~~

The final packaging commit adds reporting and instructions and suppresses raw test database logs. To repeat the exact application revision, copy ops/record.py outside the checkout before switching to 4dcb678 and invoke that copy. The report checks the expected local baseline and always records HOLD. Without --report-only it exits with code 2. It has no publishing capability. The evidence hashes aid comparison and do not prove who created the files.

## Launch checklist

1. Resolve Phase 13. Implement and validate authenticated shared stock, stale-write handling and staff isolation. Rehearse real Figma editing, GitHub branch recovery, provider routing, human keyboard and screen-reader journeys. Obtain approval naming the commit, repository, studio hostname, Worker endpoint, database and rollback owner.
2. Confirm current free capacity and enforceable spending stops for all dependencies. Stop if any overage could bill or if proof is missing. Keep preview, production, generated-site and signing credentials separate. Protect and restore a private export in an isolated target. Check Auth, storage objects, row policies, memory hashes and secret recovery separately.
3. Configure the approved Supabase environment with trusted owner, private bucket and exact web callback ending in /auth/callback. Review applied migrations before applying missing ones in order. Test two identities and an uninvited denial. Verify session revocation, direct reads, storage and cross-project access.
4. Build the web client with VITE_API_BASE_URL, VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Store private values only on the relevant service. Review .env.example and the provider configuration. Bind the reviewed free route. Keep preview and production distinct. Verify origin, health, revision, sign-in, task creation and quota pause with fictional data. Health alone does not verify the provider or database.
5. After explicit approval promote the reviewed web and API pair. Check SPA fallback, sign-in, memory readback, denial and quota use. Only then set the repository About website and README launch link. Test both on desktop and phone. Save deployment IDs, UTC times, digests, first-run errors, usage, rollback target and the owner's decision.

## Incident procedure

| Situation | Action and verification |
| --- | --- |
| First launch fails | Route all web paths to maintenance, disable studio Worker access and verify HTTP 503. With database-owner approval, compare actual grants with the scripts and run the pause transaction. Verify empty project and document reads and refused RPCs from separate sessions. If the transaction fails, roll it back and restrict upstream access. |
| Known compatible release exists | Restore the matched web and API pair from the verified release record. Confirm schema compatibility, memory digest, project isolation and task status. The local Phase 13 baseline is only an exercise fixture. |
| Schema or data failure | Keep dependent operations paused. Rehearse a corrective migration or restore to an isolated database. Compare data and permissions. Require approval before any production replacement. A web rollback leaves database changes intact. |
| Publication response lost | Mark the operation unverified. Look up its original operation ID, provider status, revision and content digest. Record the matched receipt or escalate unresolved state. Never automatically republish. |
| Recovery approved | Verify that the four previous grants match ops/resume.sql. Restore them only after approval. Recheck role isolation, remove maintenance routing, monitor errors and quota use, and retain sanitised receipts. |

The encrypted cold-copy test uses a temporary local PostgreSQL cluster and an ephemeral key. It deletes the test material at the end. It cannot restore a managed Supabase project or prove that hosted object storage is backed up.
