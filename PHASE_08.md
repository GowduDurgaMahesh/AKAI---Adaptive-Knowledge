# AKAI • Phase 08
## Workspace 3 — Source files and repository delivery

**Try the result first.** Extract AKAI_Stockroom_Source.zip into its own folder. In that folder run the command below and visit http://127.0.0.1:8080 in a browser with local storage enabled. Stop the server with Ctrl+C. No provider account or package install is needed for the sample.

~~~sh
python -m http.server 8080 --bind 127.0.0.1
~~~

Choose Add record, enter a name and quantity, then refresh. Edit a record and verify the total changes. The sample uses browser storage scoped to the origin and design revision. It has no multi-user authorization, synchronization or backup. Use fictional data. The HTML from Phase 07 is a separate preview that resets on reload.

## Run the full AKAI source

Use the AKAI folder from the cumulative ZIP or clone AKAI.bundle into a new directory and switch to phase-08/development. Run these commands in the repository root using Node 22.12+ and Git.

~~~sh
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

For invited access follow PHASE_03.md through PHASE_07.md. Install migrations 001 through 011 once in order for a new development database. For an existing Phase 07 development instance apply only supabase/migrations/20261218001100_development.sql. Keep the akai schema private. Test fixtures belong in disposable local databases only. Without configuration the app displays the setup screen. Keep FREE_ROUTES and GITHUB_TARGETS empty unless zero-cost eligibility is verified.

## Manual delivery

1. Validate all six documents and approve the current design. Open Code and choose Build source. This writes an artifact record to the project database without contacting GitHub.
2. The source generator implements the saved three-screen W2 layout as a local records app. It does not infer arbitrary software from the six documents or reverse engineer Figma edits. Review the generated files against the PRD. Shared stock or private accounts still require a backend.
3. Optional AI file support uses one completed Development task from the same project and revision. Ask for a JSON object with path and content. For example, use {"path":"extras/summary.py","content":"print('example')"} with no Markdown fences. Enter its task ID before building. Supported extensions are js, ts, py, css and txt. The extra file is untrusted, manual-only and excluded from app imports. Treat generated content as unreviewed even when basic checks pass.
4. Browse paths, copy or download any complete file, or download the ZIP. Basic checks cover filenames, nonempty content, references and the presence of responsive and storage logic. They do not certify correct or safe behavior.
5. The API records the SHA-256 of the actual ZIP bytes. The browser reconstructs the archive and checks that digest before download. Selecting a prior build allows inspection. Copy test reference captures its project, revision, artifact, digest and any recorded commit for Phase 09. The UI lists the latest 20 builds.

## Optional GitHub App

Automatic mode is off by default. It requires the AKAI owner and an authorized GitHub App installation. Do not enable paid services. Use only a dedicated private, non-fork repository with an existing default branch and no .github directory, CI or external automation. Confirm the owner accepts the destination. The software checks repository identity, visibility, default branch and root entries. It cannot discover every external integration or verify account billing.

Configure the App for selected repositories. Request Contents and Pull requests read/write, with repository metadata access. No workflow management or merge permission is used by AKAI. Put GITHUB_APP_ID and the RSA private key in GITHUB_APP_PRIVATE_KEY as a server-only PKCS#8 PEM. If required, convert the private key locally with openssl pkcs8 -topk8 -nocrypt -in app.pem -out app-pkcs8.pem and restrict access. Never commit a key or use a VITE_ prefix. Each allowed private repository needs a separate entry in the server GITHUB_TARGETS JSON array. The following is a format example with fictional values.

~~~json
[{"project":"e88cf3fa-2dce-4af5-a674-e83ace7e6f68","repo":"example/stockroom","installation":"12345","id":123456,"free":true,"isolated":true}]
~~~

The project field is the AKAI project UUID. The numeric id is the GitHub repository ID. The installation is a string. Set both flags only after checking isolation and no-spend conditions. Remove the entry to disable future requests. Revoke access at GitHub to disconnect.

Choose Automatic, select an allowlisted repository and compare its default branch. Review each added file and base SHA before confirming. The app creates an additive snapshot in a digest-named directory on a new branch. It never force pushes, overwrites existing paths, merges or deploys. Automatic delivery of a bundle with an AI extra is blocked.

A changed base or conflicting branch stops delivery. GitHub and PostgreSQL cannot participate in one transaction. If a response is lost, inspect the repository before retrying. A branch or PR may already exist. A two-minute lease serializes writes. Retry the same target and original base only after the lease expires. AKAI verifies previous branch content and reuses a matching open pull request. A changed target, changed base after reservation, modified branch or closed PR requires owner reconciliation. No automatic deletion or reset is attempted.

## API and checks

GET /api/v1/projects/{project}/code lists authorized builds and available targets. POST to the same endpoint with the current base design UUID and action build, preview or apply. Build optionally takes a W3 task UUID. Preview requires artifact UUID and repo. Apply additionally requires the previewed Git commit in expected and confirm set to true.

Run the PostgreSQL checks from supabase/README.md after building with AKAI_BRIDGE=1. Use Python Playwright and Chromium for tests/db/browser_smoke.py. Set CHROMIUM_PATH if needed. To reproduce the sample, set OUT8 to an empty output directory and run npm test. Run tests/db/source_smoke.py with the resulting AKAI_Stockroom_Source.zip path as its argument. This check is for the known fixture only.

The bundled Stockroom.diff was generated in a disposable local Git repository. GitHub HTTP responses, invited identity and AI were simulated. No hosted AKAI instance, live provider, GitHub App installation or remote pull request was verified. Phase 09 testing of arbitrary code still requires a proven isolated environment.
