# AKAI · Phase 13 end-to-end acceptance

**Decision — HOLD Phase 14 launch.** Candidate 813b8c8 was tested locally on 18 December 2026. Local service spend was ₹0. No public deployment, live accounts, paid credits or remote repository writes were used. The final commit adds this guide, offline capture and reporting scripts. The archive includes the cumulative source and Git history.

## What changed

A portfolio brief now generates six portfolio-specific documents, a direct W2 layout and a W3 static site. Edit the headline, project descriptions, profile and titles before approving. Check both viewport sizes. The four-file manual ZIP excludes private review notes. Extract AKAI_Portfolio.zip and open index.html to try the fictional Studio North example. It has no form, backend or tracker.

The owner review in W4/W5 rejects unsupported shared-account scope and a records build for a portfolio goal. The shared-stock draft adds staff roles, concurrency and conflict states to the six documents. These are requirements for a future implementation. The existing Stockroom app persists data in the current browser only. Keyword detection can miss paraphrases, so human review remains necessary. The workspace menu now includes its visible project name in its accessible label.

## Evidence and limits

| Journey | Observed on the candidate | Missing proof |
| --- | --- | --- |
| A · Portfolio | Corrected audience, rejected an incomplete PRD, validated six documents, reviewed direct design and exported with no branch write. Denial kept the site offline. Retrying lost approval and activation replies produced one local publication. | Both GitHub links to an authorised hosted preview and external site verification. |
| B · Inventory | Rejected a locked frame and checked six editable frames through a simulated service. A lost ref response recovered with one local branch commit and one simulated PR. Stock survived reload. A quantity limit failure was corrected and retested. A failed local deployment rolled back to the checked build. | Real editable Figma file and GitHub PR. Invite, cross-project denial and revocation passed separate fixtures. Repeat the entire flow with two independent hosted identities and a saved link. |
| C · Return | After cleanup, the four checked files matched the retained memory and branch digest. Requesting shared stock invalidated the old design and build. A repeated resume sent one provider request. All six drafts changed and zero new releases were created. | Review the drafts, implement shared storage with authenticated staff roles, test concurrent writes and isolation, then verify an approved revision. |

The web and API builds, typecheck, 69 Vitest tests, two fresh PostgreSQL 17 builds and 41 responsive checks passed. The first accessibility scan found a serious label mismatch on five screens. Sixteen final axe scans reported zero violations for the configured WCAG A/AA tags. These cover selected states, exclude embedded frames and include separate captures of the generated sites. Keyboard checks cover selected controls. Complete human keyboard and screen-reader journeys are outstanding.

Read Evidence/Acceptance_matrix.csv for 26 review rows covering W1–W6 and R1–R8. Eight local passes, thirteen partial results and five blockers describe evidence coverage. Rows overlap and are not a percentage of product readiness. Evidence/Acceptance.json summarises the decision. Local_checks.txt contains selected output. The second database build supplies the retained journey receipts. The earlier scan in Accessibility_before.json is a baseline only. URLs inside the example memory files refer to temporary servers which have been removed.

Signed quality receipts bind six runner checks to the ZIP and revision. The two scope decisions use simulated owner input. The historical records-1 suite name also covers the reviewed portfolio template. The included test keys are public verification keys. They establish internal consistency only. GitHub, Figma, OAuth, provider replies and the REST transport used fixtures. PostgreSQL, the built Worker, Git, Chromium and loopback HTTP were exercised locally. There was no live inference or model training.

## Install and verify

Extract the outer ZIP and open AKAI directly. To preserve history, run these commands from its parent instead.

~~~sh
git clone AKAI.bundle AKAI-history
cd AKAI-history
git switch phase-13/acceptance
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
~~~

Use Node 22.12+ and the existing development configuration. For a Phase 12 development database back up first, then apply only supabase/migrations/20261218001600_portfolio.sql. For an empty environment apply all 16 migrations in order. Keep COST_MODE at zero-only. Use npm run dev for development. To revert, restore the matching Phase 12 development snapshot and switch to phase-12/responsive. Do not drop a live database.

To check the included evidence, install the dependencies in runner/requirements.txt in a virtual environment and run the following from the source directory.

~~~sh
python tests/db/gate.py ../Evidence 813b8c8 --report-only
~~~

The command verifies signed payloads and artifact hashes and refreshes the CSV and JSON review timestamps. Use a copy to preserve the original timestamps. Without --report-only the expected HOLD exits with code 2. Missing evidence or a failed assertion is an error. This script cannot authorise a production release.

## Repeat the local experiment

Use a POSIX environment with Git, PostgreSQL 17 binaries in PGBIN, Chromium at CHROMIUM_PATH and Python dependencies from runner/requirements.txt. Run as a non-root user with browser sandbox support. Use disposable fixtures only. The test expects five consumed account requests at the quota checkpoint. Changes to earlier fixture usage require updating that assertion. Run the build before the database tests.

~~~sh
set -e
run=$(mktemp -d)
export EVIDENCE_DIR="$run/Evidence"
mkdir "$EVIDENCE_DIR"
export AKAI_BRIDGE=1 AKAI_QUALITY=1 AKAI_RELEASE=1 AKAI_ACCEPTANCE=1 AKAI_RESPONSIVE=1
npm run typecheck
npm test > "$run/Local_checks.txt" 2>&1
npm run build
npm run test:db >> "$run/Local_checks.txt" 2>&1
python tests/db/browser_smoke.py >> "$run/Local_checks.txt" 2>&1
python tests/db/capture.py
python tests/db/gate.py "$EVIDENCE_DIR" "$(git rev-parse --short HEAD)" --report-only
~~~

## Before launch

1. Confirm an authorised preview, invitation-only access and current hard zero-cost limits. Stop if any dependency requires billing. Verify both GitHub links and actual integration permissions.
2. Rehearse the two-user inventory journey on that preview. Review the six revised drafts and implement the shared backend before rerunning W3–W6.
3. Repeat keyboard, screen-reader, recovery and access checks on the same candidate. Preserve sanitised evidence. Obtain explicit owner approval before public publication.
