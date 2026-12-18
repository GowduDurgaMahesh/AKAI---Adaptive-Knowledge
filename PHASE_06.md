# AKAI • Phase 06
## Documents and knowledge

The ZIP includes the complete AKAI source, a Git bundle, local test evidence and six example files in Inventory_example. The example uses a fictional shop and simulated research. Open its Markdown files directly without installing anything. AKAI_Preview.html is the original Phase 01 demo.

### Run the source

Use Node 22.12 or later. In the extracted AKAI folder run the following. To keep local Git history instead, first run `git clone AKAI.bundle AKAI-dev` from the parent directory, enter AKAI-dev and switch to phase-06/documents.

~~~sh
npm ci --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run dev
~~~

An unconfigured installation shows setup and a limited preview. For signed-in development follow PHASE_03.md through PHASE_05.md. In a new disposable development database apply migrations 001 through 009 in filename order. For an existing Phase 05 development database apply only supabase/migrations/20261218000900_documents.sql under the trusted migration role. Keep the akai schema private. Deploy matching Worker and web versions together. There are no additional credentials or paid dependencies. Keep FREE_ROUTES empty if a free account with a hard spending stop is unavailable.

### From research to design

1. An owner or editor opens a project. Complete a W1 comparison with no open material questions. A successful first chat attempts to create the six drafts together. For resumed tasks or a changed brief, use Generate six drafts on Documents. Previous versions remain available. Insufficient research leaves generation blocked.
2. Read the files in order. The generator uses the saved brief, feasibility assessment and roadmap in a structured web application template. Stack, screens, data model and design are proposals. Replace assumptions and adapt the generic record model for each product. No second inference request is made for drafting.
3. Select a document to edit or download its Markdown. Keep each required heading on its own line starting with two hash signs and a space. Each section needs a unique heading and at least eight meaningful characters. TODO, TBD and FIXME markers block validation. Explain inapplicable decisions. Save before leaving the tab. Save creates a project revision, and identical content reuses its earlier file version.
4. Compare a saved file with another revision from the latest 60. Check scope, costs, access, dependencies and the acceptance checks across the entire set. Validation checks structure and open disputes. A person must judge semantic consistency. Validate reviewed set records one decision for all six files.
5. Changes to a document, brief or disputed decision invalidate readiness. The conservative gate blocks all W2–W6 dispatch until the set is reviewed. Old task revisions remain pinned. Start a fresh downstream task after the revision changes. A previously dispatched external request cannot be recalled.

### Knowledge workflow

Once a set exists, open Knowledge and choose Import a source. Select the decision, choose a UTF-8 .md or .txt file or paste text, identify its origin and version, then review before import. Maximum 24,000 UTF-16 units. Do not include secrets. URLs are provenance labels only. No remote fetching, PDF extraction, tool execution or automatic sharing with a model occurs.

AKAI keeps a project-scoped digest, import date, source version and decision link. Whitespace-equivalent imports reuse the first record. Search matches terms in individual passages of up to 900 Unicode code points. Clear filters to browse in pages of 50. An import stays unverified.

Flag conflict records a reason and reopens review for the project. Discuss the decision in Chat, update the affected documents, record a resolution and validate again. A resolution does not certify the source. Disputes are user-reported. Automated contradiction detection and final single-document cleanup remain future work.

### API

Use the Phase 04 signed-in bearer session under /api/v1/projects/{project}. GET documents returns the latest snapshot. GET documents?revision={uuid} reads a saved one. POST documents takes the latest base revision UUID (null on first generation) and action generate, edit or validate. Edit adds zero-based index and body. Reload after a 409 and reconcile unsaved changes.

GET knowledge?q=stock&offset=0 returns matching passages. POST knowledge takes base and action. Import uses action import with origin, version, index and text. Actions dispute and resolve require source UUID and reason. Only project owners and editors can use these endpoints.

### Verification boundary

After npm run build, follow supabase/README.md to configure disposable PostgreSQL 17. Set AKAI_BRIDGE=1 and run npm run test:db. For the mobile check run python tests/db/browser_smoke.py with Python Playwright and Chromium available. Set CHROMIUM_PATH if needed. Fixtures belong only in disposable tests.

Local checks use real PostgreSQL and the compiled Worker with simulated identity and model transport. The mobile check uses mocked services. No live AI, hosted database, GitHub push or deployment was performed. W1 live acceptance is still pending. Before moving a real project into design, verify an eligible zero-cost provider response and validate that project's documents.
