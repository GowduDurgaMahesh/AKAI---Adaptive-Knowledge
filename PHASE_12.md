# AKAI · Phase 12
## Responsive studio and recovery

The studio now adapts navigation to the available width, remembers the most recent authorised project for each account and protects unsaved brief and document edits in the current tab. Open AKAI_Phase12_Review.pdf for screenshots. The Evidence directory contains the full-size captures and machine-readable checks.

### Install or upgrade

Extract the archive. Open the AKAI directory directly or use the following commands in its parent directory to keep the Git history.

~~~sh
git clone AKAI.bundle AKAI-history
cd AKAI-history
git switch phase-12/responsive
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

Use Node 22.12+ and the existing Phase 11 configuration. On a Phase 11 development database, apply only supabase/migrations/20261218001500_activity.sql. For a new development database, apply migrations 001–015 in order. Follow PHASE_03.md for invited GitHub authentication and PHASE_04.md for Worker configuration. Without credentials the preview is limited. The automated browser fixture supplies sample records without requiring an external account. Never install the fixture on a hosted database.

No new provider, paid dependency, GPU or hosting service is required. The release does not publish a public site. Keep COST_MODE set to zero-only and leave unverified providers disabled.

### Find your work

| Width | Navigation |
|---|---|
| 320–767 px | Projects, Work, Approvals and More stay at the bottom. The project menu opens the remaining views. |
| 768–1,199 px | A collapsible menu opens over a single pane. Escape and Back dismiss it. |
| 1,200 px and above | A 232 px sidebar provides global and project links. Scroll the sidebar for settings. |

Work returns to the last accessible project and view in this browser. If the project is unavailable, use Projects to choose another. Light is the default. Theme, project identifier and workspace name are stored locally per account. Clearing site data resets those preferences. They do not sync between devices.

Activity shows up to 100 recent records for a selected project. Filter by actor category, UTC date or result. The URL preserves the filters. Back restores the selection. Owners see project tasks, publication approvals and releases. Editors see their own tasks. The query omits prompt bodies, model output, provider secrets and decision reasons. It shows the latest state of each record. Use the original workspace for authoritative details. A linked decision outside the most recent 30 may require a separate review.

### Recover safely

- **Brief or document edits.** Navigate away and return within the same tab to recover unsaved text. Closing or reloading the tab clears drafts. A browser warning is requested when drafts exist. Sign-out, account changes and confirmed loss of access clear the relevant drafts.
- **Connection lost.** Keep the tab open. Check the last confirmed state when connectivity returns. Uncertain writes are never automatically replayed. After provider interruption, check Tasks before attempting another submission.
- **Conflicting saves.** Compare the latest saved content with your local text. Reapply the draft only if it is still correct. Review and save separately. Reapplying does not merge changes automatically.
- **Quota exhausted.** Refresh status before retrying. Wait for free capacity or explicitly choose an eligible free provider for a new task. No automatic paid fallback is enabled.
- **Compare builds.** In Code select a build and file. With two or more builds, choose a second build under Compare file with. The panes stack on phones. Back restores the previous file selection.
- **Keyboard.** Use Tab for navigation, Enter to open a menu and Escape to close it. Closing a menu never approves a release. Task details and source details use the same dialog pattern.

### Local verification

The application revision tested is ebb2f5e. The final package also includes the reviewed guide and an updated screenshot assertion. Local_checks.txt records the results. The browser fixture uses mock authentication, provider replies and sample projects. The database harness uses PostgreSQL 17 and the built Worker.

| Test | Coverage |
|---|---|
| 66 unit and contract checks | Includes private draft isolation, clearing on access loss, exit warnings and internal return paths. |
| Two fresh database builds | All 15 migrations, permissions, client access, redacted activity, release and recovery. |
| 40 responsive cases | Activity, brief, file comparison and approval at 320, 390, 768, 1,024 and 1,440 CSS px in light and dark. |
| One additional zoom equivalent | Activity at 720 × 480 CSS pixels with 2× density, equivalent in layout to 200% at 1,440 × 960. |
| Browser journeys | Invitations, revocation, filters, task detail, quota, failed saves, offline state, revision conflict, Back, Escape and preference restoration. |

The layout checks measure page overflow and heights of visible links, buttons, text inputs, selects and summaries. They exclude checkbox and radio controls. They do not constitute full accessibility certification. Screen reader output, physical mobile keyboards, native browser zoom controls and live provider accounts remain unverified.

To repeat the checks, first build the app. Follow PHASE_09.md for the trusted Python environment and Chromium. Set PGBIN to the PostgreSQL binary folder and CHROMIUM_PATH to the compatible Chromium executable. From the source root in a POSIX shell run the following.

~~~sh
mkdir -p ../Evidence-test
export EVIDENCE_DIR="$PWD/../Evidence-test"
AKAI_BRIDGE=1 AKAI_QUALITY=1 AKAI_RELEASE=1 npm run test:db
AKAI_RESPONSIVE=1 python tests/db/browser_smoke.py
~~~

The browser smoke test uses an isolated local fixture. It must never receive real credentials or private project content. Phase 13 is end-to-end acceptance across the owner's and collaborator's workflows.
