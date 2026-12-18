# AKAI • Phase 05
## Workspace 1 • Coordinator and research

**Live acceptance pending.** The local suite simulates the provider and sign-in. No real account, billing or hosted deployment is validated. Keep FREE_ROUTES empty unless an owner verifies an eligible account with a provider-enforced spending stop. Do not enter credentials in chat or commit them.

## Run from source

Open the extracted AKAI directory for a source snapshot. For history, clone the bundled repository in a separate folder with the commands below. Use Node 22.12 or newer.

~~~powershell
git clone AKAI.bundle AKAI-dev
cd AKAI-dev
git switch phase-05/coordinator
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

Without configuration the web app offers sign-in setup and the original local preview only. AKAI_Preview.html is the Phase 01 sample. It does not simulate a logged-in coordinator.

For a configured environment, follow PHASE_03.md and PHASE_04.md for GitHub OAuth, membership, the Worker verifier, wrapping secret, local environment files and cost controls. Apply migrations 001–008 once in order on a new development database. On Phase 04 apply only supabase/migrations/20261216000800_coordinator.sql with the trusted migration role. Keep the akai schema private. The new migration adds two project columns and puts the original routing routine behind an access and version check. Existing briefs start at version 1. No new paid service or model download is required.

## Walk through an inventory example

1. Sign in as the owner or a project editor. Open a project with the goal “Track inventory for a shop”. In Overview add constraints and confirmed facts. Decide whether stock is shared and record who may edit it.
2. Expand Inventory comparison. Review each dated reference and optionally include it. These are built-in examples. For other domains add up to four public HTTPS addresses, dates checked and short supporting notes. Remove secrets, identifiers and signed parameters. The coordinator does not crawl links or search the web.
3. Save the brief. Reload and confirm the answers. Conflicting edits return 409. Preserve your unsaved changes before reloading a conflict. New versions invalidate the previous draft. An older task cannot be resumed against a newer brief.
4. Chat sends only the saved brief, source notes and current question to explicitly allowed private routes. Previous conversations are excluded. A private route still transmits the prompt externally. Without an eligible route, expect a visible blocker and a disabled send button.
5. Research separates the model's proposal, assumptions, questions, comparisons and roadmap from recorded evidence. A suggested reference means the index exists. A person must still check whether it supports the claim. Only user-entered facts appear as confirmed. The inventory access prompt is a simple English keyword check.
6. Answer consequential questions in Overview and save. Send a fresh request for the corrected version. After a valid response without open questions, Research displays a preliminary PRD outline. It is derived from the current brief and latest analysis. It does not approve a revision, start tools or produce all six documents.
7. Use the task link to inspect the raw result and recovery controls. Invalid JSON, extra fields, missing comparisons and invented source indexes block drafting. A completed transport can still have an invalid analysis. Check status before resubmitting. A timeout with an uncertain outcome needs owner review.

## Interfaces and retention

The project tabs use /projects/{id}?view=Overview, Chat, Research and Tasks. Append &task={uuid} to the Tasks URL for a specific task. The same signed-in session and Worker configuration apply to the following endpoints.

|Method and path under /api/v1|Behavior|
|---|---|
|GET projects/{id}/brief|Shared brief, version, 12 latest personal coordinator turns and conditional outline|
|POST projects/{id}/brief|Save briefVersion and data containing goal, limits, facts, answers and sources. Every source has url, date and claim.|
|POST projects/{id}/chat|Send briefVersion, message and approved route IDs with an Idempotency-Key. Returns a Phase 04 task reference.|
|GET tasks/{id}|Inspect task status and raw output.|

The editable brief is shared with project editors. Task prompts and results remain in the database, including earlier input snapshots. The display limit does not erase records. Final single-document retention and cleanup remain future work. Do not use sensitive material in this prototype.

## Verify without paid services

After building, configure disposable PostgreSQL 17 as described in supabase/README.md. Never run the fixtures on a hosted project. In PowerShell run the following.

~~~powershell
$env:AKAI_BRIDGE="1"
npm run test:db
python tests/db/browser_smoke.py
~~~

The browser check uses Python Playwright with Chromium installed, or CHROMIUM_PATH pointing to a compatible executable. The database bridge uses the compiled Worker and PostgreSQL. HTTP identity and vendor responses are simulated. Local_checks.txt records the packaged run.

## Remaining acceptance check

Use a verified free route and a non-sensitive inventory brief. Confirm one actual provider task returns a valid comparison, update a material answer, reload, and verify a new result uses the correction. Record only the model, date, task identifier and outcome. A payment requirement, missing spending stop or malformed response leaves acceptance pending. Phase 06 covers the six versioned documents and knowledge import.
