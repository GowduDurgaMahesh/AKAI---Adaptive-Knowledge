# AKAI • Phase 07
## Workspace 2 — Design studio

Explore **AKAI_Stockroom.html** directly in a browser. Click a product, edit its quantity, save and go back to see the new total. Switch themes and resize the window. No login, network request or payment is needed for this sample. It uses invented data and resets on reload.

The editable design file is private to the original test workspace. Use a disposable file you control for integration testing.

### Run AKAI

Open the AKAI source directory. To retain Git history instead, clone AKAI.bundle into a new directory, enter it and run git switch phase-07/design. Use Node 22.12 or later.

~~~sh
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

Without configuration the original setup screen opens. Follow PHASE_03.md through PHASE_06.md to configure invited access and the Worker. Apply migrations 001 through 010 once in order for a new development database. A Phase 06 development database needs only supabase/migrations/20261218001000_design.sql. Never apply test fixtures to a hosted database. Deploy matching API and web builds. No new paid service is needed. Leave FREE_ROUTES empty unless an eligible no-spend account has been verified.

### Direct handoff

1. Open a project with a validated six-document revision. Select Design. The layout starts from the saved goal and project label. The initial scope is a three-screen list, details and edit flow for inventory or general project records. Adjust labels and the accent. The studio does not infer arbitrary screens from prose.
2. Optional AI suggestions use the Design task route. Copy the suggested prompt, add a non-sensitive goal, choose an eligible private provider in Tasks, submit and return with the task ID. Only a valid JSON response from a completed W2 task on this project revision can update the preview. Review the result before saving.
3. Choose a starting screen and viewport. Inspect normal, loading, empty and failure states. The desktop canvas scrolls horizontally on narrow devices. Check keyboard focus, back navigation and dark mode. Annotations attach to the selected starting screen. Preview navigation is independent of that selection.
4. Save a draft before leaving. Review all three screens. Choose direct approval only if the project permits that route. The browser export contains sample behavior and no annotations. It does not connect to the project database.
5. The saved revision inherits all six documents and their checks. Its parent records the previous revision. A new draft blocks W3–W6 again. Approval satisfies the design prerequisite only. Existing tasks stay pinned to their revision. Code production is a later phase.

### Optional editable Figma handoff

The supplied renderer creates new layers. It does not overwrite existing frames. Use an authorized empty design page. Do not pay for a plan, plugin or API. If access is unavailable leave verification blocked.

1. Save the draft. Download layout.json in Editable Figma design. Check that sharing the project label, screen captions, layout choice, accent and revision ID is permitted. Notes and source content are excluded.
2. The development plugin is in integrations/figma. Use a Figma development plugin ID you control. Copy manifest.example.json to manifest.json and substitute that ID. Import the manifest in a supported Figma development environment. The plugin needs current-page editing access and declares no network destinations. It is not published. Direct HTML remains the browser-only path.
3. Run the plugin in your intended file. Paste the JSON, review the destination and create the frames. Copy the six returned IDs in order, then copy the first desktop frame link. Keep the frame names unchanged. If an import stops, inspect the page for partial output before retrying.
4. For optional server verification the owner configures FIGMA_PROJECT_ID (AKAI project UUID), FIGMA_FILE_KEY (dedicated design file) and FIGMA_READ_TOKEN (server secret with only file_content:read). The Worker pins one project and file per environment. Keep the token out of VITE_ variables, chat, source control and the plugin. The custom integration uses a scoped token. It has no OAuth setup wizard.
5. Enter the link and IDs. Consent authorizes a read of the six nodes and approval if the check succeeds. The Worker checks the pinned host and file, first node, revision names, widths, unlocked visible text and file version. A screenshot cannot pass. Review the visual result and navigation separately. Unlinking reopens the gate. To disconnect completely, revoke the token and remove all three server settings. Historical revision references remain.

### Checks and limits

Run npm run build, set AKAI_BRIDGE=1 and run npm run test:db with PostgreSQL 17 configured as in supabase/README.md. Run python tests/db/browser_smoke.py with Playwright Chromium. Set CHROMIUM_PATH if needed.

The sample frames were created with the renderer through the connected Figma session, then read back independently. The AKAI token-based verification path used simulated Figma responses. The plugin installation dialog, hosted sign-in, real AI inference, GitHub push and deployment were not tested live. Sample output is separate from any production project revision.
