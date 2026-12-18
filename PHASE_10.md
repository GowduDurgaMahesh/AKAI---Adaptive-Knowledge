# AKAI · Phase 10
## Workspace 6 — Release, recovery and project memory

This phase publishes the reviewed, single-user Stockroom template to a separately configured static site. The local example uses a disposable loopback server. Its address stops working when the test ends. AKAI itself remains invite-only. Hosting AKAI and adding its live link to GitHub belong to Phase 12.

### Open the source

Extract the archive. Use the AKAI directory directly, or preserve Git history by running the following commands from the extracted parent directory.

~~~sh
git clone AKAI.bundle AKAI-history
cd AKAI-history
git switch phase-10/deployment
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

Use Node 22.12+ and the existing Phase 03–09 setup for invitations, the API Worker and quality signing. Apply supabase/migrations/20261218001300_release.sql once on a Phase 09 development database. For a fresh database, apply all 13 migrations in order. Use disposable databases for the automated tests.

### Configure one destination

Leave RELEASE_SETTINGS empty to disable new publication. No cloud account or payment is needed for the local test. For an external site, first verify that the hosting and database accounts cannot incur usage charges. Leave deployment disabled if that cannot be established. The operator declares zero cost. AKAI does not read invoices, enforce provider quotas or guarantee future free hosting.

1. Build the separate site Worker using apps/api/site.wrangler.jsonc and apps/api/site-dist/site.js. Reserve a dedicated HTTPS origin with no shared authentication cookies, other projects or previous service workers. The API and site must use different origins.
2. Generate SITE_PROOF with `python -c "import secrets; print(secrets.token_hex(32))"`. Store it as a server secret in the API and site Workers only. Never reuse the API worker proof, wrapping key or viewer password. Keep secrets out of Git, VITE variables and project memory.
3. On the site set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, COST_MODE=zero-only, SITE_ORIGIN and SITE_VISIBILITY. For private access generate a second independent secret for SITE_PASSWORD. The site uses the username viewer and a shared password. Anyone with it can view that generated site. AKAI's own GitHub invitations remain separate.
4. On the API keep the Phase 09 QUALITY_PUBLIC_KEY and set RELEASE_SETTINGS to a JSON string matching the site. Replace the project UUID, origin and UTC expiry. The expiry must be over an hour away. Use private unless public access is explicitly intended.

~~~json
{
  "project": "<project UUID>",
  "origin": "https://project.example.invalid",
  "visibility": "private",
  "zero": true,
  "isolated": true,
  "expires": "<YYYY-MM-DDTHH:MM:SSZ>"
}
~~~

The origin has no path or trailing slash. Changing settings can invalidate pending approvals. Expired settings prevent new releases. To retire a verified site, roll it back or disable the dedicated Worker. The site reads the active release from the database on each request and checks the source ZIP digest. It serves only the reviewed HTML, stylesheet and JavaScript.

### Release a build

1. Finish the six project documents, design and code. Complete all eight current checks in Tests and Security using PHASE_09.md. Keep the matching source ZIP.
2. Open Deploy. Compare the destination, visibility and SHA-256. Temporary passage cleanup is optional and initially off. Select **Request approval**.
3. In Approvals review the requester, destination, ₹0 cost, rollback, exact artifact, revision, commit or manual ZIP, test session and cleanup count. The owner can deny with a reason or approve once. Replaying approval returns the same queued release. The original 30-minute deadline covers activation too.
4. In Deploy select **Activate release** only when ready to expose the site. It becomes reachable immediately. A 15-minute window begins. Download live-ticket.json and confirm the exact destination independently. For private sites supply AKAI_VIEW_PASSWORD to the trusted runner only. Use a fresh output filename.

~~~sh
python runner/live.py live-ticket.json source.zip https://project.example.invalid ../private.signing-key live-report.json
~~~

5. Upload live-report.json using **Verify report**. The trusted operator runs this command outside AKAI with the Phase 09 private signing key. The browser checks asset bytes, release identity and adding, editing and reloading a sample at 390 px. A signed failure restores the prior verified release or takes a first release offline. A missing valid report causes the same fallback after the deadline. Refresh Deploy to see which release is active.
6. Open Memory. Check the readback time and download PROJECT_KNOWLEDGE.md. If readback failed, retry in Deploy. The single logical document has immutable version history and records the last verified release, document fingerprints and references. It excludes raw passages. Check Deploy for any later rollback.
7. Only after verified readback, choose **Clear approved passages** and confirm the count if cleanup was requested. A changed passage set blocks deletion. Source metadata, six design and planning documents, release records and audit history remain. Cleanup does not erase copies held outside AKAI.

### Recovery and local evidence

**Roll back** switches the active static release or takes the site offline. It cannot reverse changes in browser storage. Review the restored release ID and repeat the live journey. The test repeats one reviewed ZIP under separate IDs. It deliberately corrupts the JavaScript response during one attempt and checks that the earlier release is served again.

The Evidence folder contains a disposable Stockroom example. Local_release.json records release IDs, signed outcomes and the memory digest. Compare the SHA-256 of the exact checked ZIP and the unedited PROJECT_KNOWLEDGE.md with artifact and memory in that file. Runner_public_key.txt belongs only to the fixture. No private signing key is included.

To reproduce on a trusted test machine, set up runner/requirements.txt and Chromium as in PHASE_09.md. Set PGBIN to the PostgreSQL 17 binary directory and CHROMIUM_PATH to a compatible sandbox-capable Chromium executable. From the built repository use a POSIX shell.

~~~sh
mkdir -p ../Evidence-test
AKAI_BRIDGE=1 AKAI_QUALITY=1 AKAI_RELEASE=1 EVIDENCE_DIR=../Evidence-test npm run test:db
python tests/db/browser_smoke.py
~~~

The database harness uses two temporary PostgreSQL databases, simulated identities and a local HTTP origin. Browser navigation uses mock services. Neither test publishes to GitHub or an external account. Phase 11 covers external API credentials and integrations.
