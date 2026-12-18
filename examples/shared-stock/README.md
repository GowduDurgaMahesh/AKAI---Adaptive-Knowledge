# Shared stock preview

This optional studio panel tests the shared inventory requirement in journey C. It uses the signed-in AKAI account and project membership. It does not change generated static Stockroom archives or make them eligible for deployment.

## Review scope

- **Requirements** · Two staff members can view the same stock. Concurrent saves based on one version must cause exactly one change. The second writer must review the updated quantity.
- **Technology** · React calls a PostgreSQL function through the existing Supabase client. The server derives identity and access from the session. Direct table access is denied. There are no new runtime dependencies.
- **Flow** · Open the assigned project, expand Shared stock preview and select Reload stock. Enter an item code and quantity. Select Edit to change an item. Reload after a conflict. After an unknown result use Retry same save without leaving the page.
- **Interaction** · Viewers have no form. Editors and the owner can create and update. A network failure hides stale items. Confirmation, unavailable and paused states are announced through a status region.
- **Schema** · enabled selects the test projects. items holds up to 100 codes per project with quantities from 0 to 99,999. receipts records the actor, operation ID, code, amount and saved version. An exact retry returns the original version. Reusing the ID for a different payload is refused. Writes serialize per project.
- **Release conditions** · Use fictional data. Before wider use, set receipt retention and rate limits, verify live identities, budgets, storage, revocation and backup coverage, and repeat the tests on a hosted preview. The local restore rehearsal for the base studio does not verify the optional stock schema.

## Local verification

Use the repository root. Install the npm dependencies, point PGBIN at a local PostgreSQL 17 binary directory and use a new absolute EVIDENCE_DIR. Run as an unprivileged user.

~~~sh
export AKAI_STOCK=1 AKAI_INCIDENT=1
export EVIDENCE_DIR="$(mktemp -d)"
npm run test:db
~~~

The disposable database suite applies the optional SQL itself. A real pair of database connections races an owner and an editor. Additional checks cover a viewer, another project, invalid input, a repeated operation, an ended session and an incident pause.

For the separate simulated browser journey, install runner/requirements.txt and set CHROMIUM_PATH to a Chromium executable. Run only with the supplied fictional identities and local endpoints.

~~~sh
AKAI_STOCK=1 AKAI_ACCEPTANCE=1 AKAI_RESPONSIVE=1 python tests/db/browser_smoke.py
~~~

## Opt-in setup for an isolated preview

After reviewing the studio's 16 migrations, apply preview.sql once to a dedicated test database with those migrations installed. Use the database owner to enable one fictional project. Replace the placeholder with its actual studio project ID.

~~~sql
insert into stock_preview.enabled(project) values ('<studio-project-uuid>'::uuid);
~~~

Set VITE_SHARED_STOCK_PROJECT_ID to that same project UUID in the web build. The UUID only controls panel visibility. Database permissions apply independently. Use an invitation-only owner, editor and viewer. Never use an unrelated application database.

To hide the panel remove the web setting and rebuild. To suspend stock access independently, the database owner can revoke the authenticated role's execute grant on public.akai_stock(uuid,text,integer,integer,uuid). Hiding the panel alone does not disable the function. Keep the preview disabled in production.

The retry ID lasts only while this panel is mounted. After navigation, reload and check the current quantity before resubmitting. There is no background sync, offline mutation queue, automated reconciliation across reloads or real-time subscription.
