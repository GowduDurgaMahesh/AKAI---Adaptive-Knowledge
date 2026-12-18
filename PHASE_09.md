# AKAI • Phase 09
## Workspace 4 testing and Workspace 5 security

**Result.** The earlier Stockroom form limited quantities to 99,999, but its storage reader accepted 100,000. The corrected generator applies the upper bound on reload. A browser encountering invalid stored records now shows a warning, disables saving and leaves the stored value alone.

The original Phase 08 sample failed the boundary check. A disposable project then reproduced the fault with a reconstructed older template, recorded a critical finding and assigned it to development. A new design revision and source ZIP passed the same test. The linked test database example uses simulated owner decisions. No deployment or live approval was performed.

### Inspect the example

In the ZIP, Evidence/Quality_evidence.json maps both session IDs, revisions, artifact IDs, SHA-256 values and eight results. The after record links to the failed session. Before.signed.json and After.signed.json cover only the six runner checks and ticket. The two owner decisions are separate. The included public key is a test key, unsuitable for production trust.

Extract Evidence/AKAI_Checked_Stockroom.zip into its own folder and serve the folder with `python -m http.server 8080 --bind 127.0.0.1`. Open http://127.0.0.1:8080 and use invented data. The application remains a single-browser prototype with no team synchronization. Stockroom_before.zip is a regression fixture only.

From the extracted AKAI source folder, after installing the Python dependencies, verify the included receipts without executing either app.

~~~sh
python runner/quality.py verify ../Evidence/Runner_public_key.txt ../Evidence/Before.signed.json ../Evidence/Stockroom_before.zip
python runner/quality.py verify ../Evidence/Runner_public_key.txt ../Evidence/After.signed.json ../Evidence/AKAI_Checked_Stockroom.zip
~~~

### What each check establishes

|Workspace|Check|Evidence and limits|
|---|---|---|
|4|Unit|Inject 100,000 into an isolated browser's local records and check the storage warning.|
|4|Integration|Create and edit a record. Reload and verify the new total.|
|4|Journey|Use Enter on a row, navigate to edit and back on a 360 px viewport, and check width.|
|5|Dependencies|Check the four-file archive and reviewed executable template fingerprints. This does not query a vulnerability database.|
|5|Privacy|Check that a fresh browser context cannot see the prior context's sample and that no outside web requests occur.|
|5|Fairness|Compare quantity retention and horizontal fit for Latin, Telugu, Arabic and English examples. Broader fairness remains untested.|
|5|Permissions|Owner reviews single-device access and whether the data is safe for that model.|
|5|Assumptions|Owner checks the PRD, storage, privacy and zero-cost constraints. Certain shared or sensitive use keywords also trigger failure. Human review remains required.|

### Install and run

Use Node 22.12+, Git and the extracted AKAI directory. To keep history, clone AKAI.bundle instead and switch to phase-09/quality. Run npm ci --no-audit --no-fund, npm run typecheck, npm test, npm run build and npm run dev. For the invited application follow PHASE_03.md through PHASE_08.md. Use migrations 001–012 in order on a new development database or only 20261218001200_quality.sql for Phase 08. Keep fixtures off hosted databases.

The web app issues a ticket and verifies results. A separate trusted operator runs the restricted Python checker. No hosted runner or paid service has been enabled. On a dedicated test machine use a fresh Python virtual environment and run the following from AKAI.

~~~sh
python -m pip install -r runner/requirements.txt
python -m playwright install chromium
python runner/quality.py keygen ../private.signing-key
~~~

Use a protected location outside shared folders or version control for the signing key. Only the printed public value goes into QUALITY_PUBLIC_KEY on the Worker. Never upload or share the private key. The checker requests Chromium sandboxing. If sandboxing is unavailable, leave the result blocked. CHROMIUM_PATH may point to an installed compatible browser.

1. Select Code, build the approved four-file starter, download the checked ZIP and open Tests. Choose Start checks. A new ticket immediately supersedes earlier evidence for that artifact.
2. Download ticket.json. Run `python runner/quality.py ticket.json source.zip ../private.signing-key report.json`, replacing source.zip with the same downloaded ZIP. Use a new output filename for every report.
3. Within 24 hours the owner opens Security for that build, reviews the actual permissions and product assumptions, then uploads the signed JSON. An unknown decision stays blocked. Reports contain fixed status codes rather than browser logs, credentials or user text.
4. Inspect failed checks and select Assign to me and return to W3. Correct the implementation or brief, save a new revision, reapprove the design and rebuild. Select the earlier session in Tests for the recheck. A linked passing run on a different revision and hash resolves that session's findings. Other open critical findings still block publication.
5. A release needs eight current passes, no open critical findings, matching revision, artifact, recorded commit and approved documents. Starting another run, changing the recorded commit or exceeding seven days from ticket issuance invalidates readiness. Owner approval and publishing belong to Phase 10.

### Limits and repeatability

The runner accepts only the reviewed records templates. It rejects unknown executable bytes, extra files, unexpected layout data and oversized archives before launching Chromium. It serves fixture responses in memory on an offline, disposable origin, uses separate contexts and a 45-second child timeout, and reads the key for signing after the child finishes. It does not provide general OS isolation or CPU and memory quotas. Never use it for arbitrary builds. The application API and ordinary repository CI do not execute unreviewed code.

For local integration checks follow supabase/README.md for PostgreSQL 17, build first and set AKAI_BRIDGE=1 and AKAI_QUALITY=1. Run npm test and npm run test:db. Optionally set EVIDENCE_DIR to an empty directory for fresh examples. The two database builds use disposable keys and fixture identities. Run python tests/db/browser_smoke.py for the mocked web flow. The signed browser runs use actual Chromium. Hosted authentication, live AI providers, GitHub and deployment remain unverified.
