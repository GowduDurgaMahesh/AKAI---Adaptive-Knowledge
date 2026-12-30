# Invite-only coordinator preview

[Phase 45 acceptance audit and BookNest walkthrough](../documentation/PHASE_45_ACCEPTANCE.md) · [Open the invite-only preview](https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/)

This standalone GitHub Pages preview uses the registered GitHub OAuth callback and the AKAI Supabase project. Private saves use a separate handover table linked to Studio accounts. Deploy index.html, check.js, designer.js, builder.js, privacy.js, delivery.js, testing.js, workflow.js, repair.js, runtime.js, runtime.html, runner.js, memory.js, coordination.js, recovery.js, integrations.js, akai-status.mjs and acorn.min.js with a .nojekyll marker on gh-pages. The previous sign-in-only revision is 7129304d06141d3c73099ece8a92cc39ec59e4ac.

Deploy supabase/functions/coordinator as coordinator. The function uses application-level authentication. It forwards the caller's JWT with the publishable API key to the existing akai_access session RPC before any OpenRouter request. This checks the live Supabase session, GitHub subject and active invitation. Gateway legacy JWT verification is off for asymmetric signing compatibility. Never use service role here.

Set OPENROUTER_API_KEY only through the Supabase project Edge Function Secrets panel. GitHub Actions secrets are separate. Keep the account unfunded. The preview only sends explicitly confirmed public descriptions and a fixed instruction. The provider may log inputs. Never submit confidential information. The credential filter is only a precaution. The answer is plain text, never executed. Explicit private saves exclude conversations. It shares the provider's free quota and has no individual user quotas.

Run node preview/test.mjs and node preview/interface-test.mjs from the repo root with Node 24. Both use simulated services. A live sign-in does not send a model request. Sign out to close the session. For rollback restore the previous page and disable the function separately.

## Interactive coordinator

The Chat, Roadmap and Documents views share a public brief and temporary reference notes. Every request shows the exact user content and the number of complete prior exchanges included (at most four within 8,000 characters). Instructions for the selected mode are added server-side. Unsent messages, document edits, checklist status and earlier roadmap output are excluded. Copy important decisions into the brief. Reference notes are supplied by the user and never fetched from links.

Drafting uses one model call. All six sections must pass structural validation before replacing the existing set. Review factual accuracy manually. Download produces a single plain-text file containing the current documents and manual checklist. No automatic upload, saved chat or background job. Forget notes clears chat too. Existing generated documents may contain material derived from the notes. Clear project to remove all drafts from the tab. External provider logs are outside this control.

The previous roadmap-only Pages commit is 9c4e72f8e10e5a28f6213f0bd336da985e85cdec. The new backend still accepts its plan requests. Deploy backend first. Test with node preview/test.mjs and node preview/interface-test.mjs from the repository root.

## Phase 16 · Task knowledge and handover import

Choose Knowledge → Match my task to rank the ten supported guides in the browser. The matching rule scores phrases in the brief and current message. Select up to three sources. The authenticated research request contains only catalog IDs. The coordinator fetches fixed HTTPS documentation pages without user headers, project text, redirects or model calls. The catalog is in supabase/functions/coordinator/references.ts and must be deployed alongside handler.ts and index.ts.

A live phrase match allows AKAI to show a prewritten summary and a link. A phrase match alone cannot establish correctness or freshness of an entire guide. Check the linked source. No remote HTML enters the model context. Check the box on each relevant result and review the outgoing text before consenting to a model call. Unselected references stay out of the request. A failed generation retains the references until expiry or manual clearing.

Research results expire after 15 minutes and are checked again on send. A successful model request clears the results and manual notes. Clear sources removes only lookup results. Forget notes and chat clears both and the conversation. Responses, exported drafts and provider logs may still contain derived information. Clearing a tab cannot remove those external copies.

Import a handover accepts the plain UTF-8 text exported by Phase 15 or later with six ordered sections and six checklist items. The 512 KiB limit is enforced on import and export. The file is parsed locally. Only confirmed imports replace work in progress. The imported content never populates the public brief or AI context. Type a separate public brief if more work is needed.

Run node preview/research-test.mjs, node preview/test.mjs and node preview/interface-test.mjs. Supply a previous handover as an optional file argument to the interface test. The previous Pages commit is ab5291095296e9e71dc81486c237a3bb4d803fbc.

## Phase 17 · Design workspace

The Design view can start with a local sample without a model request. AI generation sends the same explicitly reviewed public context as Chat, excluding unsent messages, private handovers, design edits and review notes. If you have documents, compare App Flow and UI/UX Design Brief inside the local editor. Changing the public brief, editing documents, or modifying a design invalidates local approval.

The backend accepts a constrained JSON screen description and returns only recognized fields. Supported layouts are list, detail, form and success. The renderer constructs text nodes and fixed controls. Its buttons navigate by screen index. No generated script, HTML, URL, credential collection or project deployment is supported. Sample inputs are temporary. Wide mode fills the available preview column. The phone frame is capped at 354 CSS pixels.

Review the prototype in normal mode, including every screen. Each screen needs a distinct title and a button destination. Every screen must be reachable from the first. Approval reveals a read-only JSON implementation specification for the current revision. This is a local review signal. It cannot authorize production builds or releases. Checklist marks are independent.

An AKAI text handover can contain six documents, a design, or both. The optional design section includes local review notes and the linked screen definitions. Check contents before sharing. On import approval is reset. Open files from earlier phases are supported. The handover is the only project memory. Source downloads are separate.

Deploy design.ts and coding.ts alongside handler.ts, references.ts and index.ts. Publish all preview assets listed above together on gh-pages. The previous Pages commit was 10feeeeffd28237f84468ff5198ce07e477297a4. Run the test commands above before updating the preview. Include --allowImportingTsExtensions when type checking the Edge Function without emitting.

## Phase 18 · Coding workspace

Approve the current design and open Code. Manual mode generates one selected file. Automatic mode fills missing files and preserves nonempty drafts. Both work in the browser without a model call. Edits stay in the tab. A changed design requires renewed approval and a confirmed rebuild. Save old edits individually as text before rebuilding. Download the ZIP or a private Delivery handover before closing, signing out or importing another project.

The four files form a static HTML, CSS and JavaScript prototype. The list → detail → success → list checkout pattern uses demo copy IDs in browser storage, with an in-memory fallback. It provides no shared inventory, production database or access control.

Optional AI requests propose one replacement for style.css, app.js or rules.js from a standalone public instruction. Each requires separate consent. No source or design is attached. The server checks invitation, free quota, zero pricing, reported cost and basic response format. Review proposed files as untrusted text. Format checks cannot guarantee safe or correct behavior. AKAI never runs or deploys this source.

Run node preview/builder-test.mjs, node preview/interface-test.mjs, node preview/test.mjs and node preview/research-test.mjs from the repository root. The builder test accepts an optional fictional three-screen checkout handover path. It exercises the local template using a simulated DOM and checks archive integrity without executing any model proposal.

## Phase 19 · Local testing

Open Testing after approving a design. Run checks to find missing files, broken page wiring, unreachable screens, mismatched design data, CSS delimiter issues and JavaScript parse errors. Open a finding to select the relevant line in Code. Fix it and rerun to compare totals. Source edits expire the previous report. Changing the design clears the run history. Download report saves a local text summary without source, chat, filenames outside the fixed template or design contents.

The template has 22 baseline checks. Missing files and syntax errors skip dependent checks. JavaScript is parsed as ECMAScript 2023 classic scripts. The decision table matches simple boolean guards on action and active with literal allowed and message fields. It compares the six combinations against AKAI defaults. Unsupported logic requires manual review. Page and CSS checks use template patterns and cannot establish full standards compliance. No scripts, markup or styles from the project are executed or injected. Testing does not certify runtime behavior, business logic, accessibility or security.

Run node preview/testing-test.mjs and node preview/interface-test.mjs. To check the sample archive, pass the fictional design handover followed by the trusted Phase 18 ZIP as arguments to testing-test.mjs. The browser reads only the current editor drafts. The parser is a local minified distribution of Acorn 8.19.0 from Node.js 24.24.0 with its MIT notice included. Phase 19 requires no backend deployment or additional service.

## Phase 20 · Security and privacy

Approve a design, generate the four files and open Security. Run local review reads only the four fixed filenames in the editor. It checks common credential and email formats, template policy changes, form fields, resource references, storage, device permissions, console logging and selected JavaScript APIs. It uses the existing local parser. No project code runs and no source is sent to a service. A reference does not establish that data was transmitted. Unavailable files or parse failures result in incomplete coverage.

Reports show the first line per category in each file and fixed guidance. They exclude snippets, personal details, matched values and project names. Open the source locally to inspect the finding. Any edit invalidates the report. This lightweight review can miss unsupported patterns and cannot certify runtime protections, backend access or compliance.

The checkout template supports device storage for demo copy IDs or memory only until reload. The switch is available only for the unedited generated app.js. It regenerates that template, refreshes the review and invalidates earlier testing results. Save a fresh ZIP to keep the change. Existing device data is never deleted. Re-enabling device storage can make previous loan records visible again. Other templates omit this storage adapter entirely.

Run node preview/privacy-test.mjs, node preview/builder-test.mjs and node preview/interface-test.mjs alongside the existing suites. The privacy test can also take a fictional checkout handover and trusted Phase 18 ZIP as positional arguments. Only the Pages files need publishing.

## Phase 21 · Delivery

Open Delivery after approving the design and generating your source. Check release reruns the static and privacy checks against the current four files. Fix failed checks, incomplete coverage and action items. Inspect the remaining review items. A change to source or design, a pending file proposal or a new release check clears the packaging confirmation. Checklist boxes do not grant approval. Code still allows separate draft downloads.

The site ZIP contains index.html, style.css, app.js, rules.js and a blank .nojekyll at the root. Review every file before sharing. Anything embedded in the site, including screen content, can be public. No hosting account is provisioned and no site is published. The manual guide targets a separate public GitHub Pages repository. See [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

The private project is an unencrypted local text file. It carries the existing handover (up to 512 KiB) plus the four source files (up to 100,000 characters each), with a 3 MiB total limit. It includes the design and its notes, checklist and any six drafted documents. Keep it out of public repositories. It excludes chat, pending proposals, reference selections, approval and test results. Import through the existing handover picker, approve the screens again and rerun checks. Imported source remains untrusted text. Design and Documents still export the old format without code.

Run node preview/interface-test.mjs for invalidation, archive separation, malformed imports, fresh approval and source recovery. You can also supply a standard six-document fixture followed by a private three-screen memory-only checkout fixture. No new backend service or credentials are needed.

## Phase 22 · Project workflow

Start workflow from a public description. The coordinator requests a roadmap, six documents and a screen design in sequence. Every request has a fresh consent and shows its entire user payload. Each uses only the current public description. Previous outputs, chat, research, private documents, source edits and review notes are excluded. Compare drafts locally and put public corrections in the brief. Pause for manual AI actions. A failed request stays at that step and never retries automatically. The local sample remains available when free access fails.

With an existing design, Start local workflow skips all model requests. After screen approval, the workflow fills only missing files and runs the existing static, privacy and delivery checks. Pending proposals or outdated source require manual resolution. Edits reset results. Review warnings and decide whether to download. No code runs, package downloads, remote publishing or checklist approvals happen automatically. Progress indicators describe the current tab. The private project handover restores the source and design with fresh approval required. It does not store the workflow session.

Use node preview/interface-test.mjs to exercise the workflow with simulated requests. Optional arguments are a legacy six-document handover and the Phase 21 three-screen checkout project. Deploy the updated preview assets together. No backend or account changes are needed.

## Phase 23 · Review and repair

Open Code → Check requirements, or use Review and repair in Code from Delivery. Review compares specific English patterns for screen count, library checkout, offline behavior, memory-only state and document filenames. Private documents stay local. When a public brief is absent, the storage and offline checks can use the six local drafts. The review can miss issues and flag unused references. A matched storage or network API that conflicts with an explicit requirement blocks the delivery check. Inspect the code and adjust the requirement or source.

Select a file to preview the generator template. For an unchanged checkout template with a memory-only conflict, use Preview memory-only fix. For JS and CSS, Draft instruction from public brief prepares a complete replacement request using the public description and fixed advice. Review or edit the instruction before sending. If the brief does not fit, the draft contains only advice. No project code, prior conversation, handover text, generated design or diagnostic excerpts are attached. The backend and the single-request free-only consent control are unchanged.

Each proposal runs against a temporary copy of the four files. The comparison shows the changed line range and static findings. An identical proposal, new blocking finding or unresolved blocking finding in the target file disables Apply. Review custom rules and behavior separately. Applying or undoing reruns static tests, privacy and delivery locally. Undo is limited to the last proposal until another source edit or design change. The Code ZIP remains a draft export. Nothing here executes or publishes a generated project.

Run node preview/repair-test.mjs and node preview/interface-test.mjs. To additionally verify a restored project, pass the legacy handover and the Phase 22 private BookNest file to the interface test. These tests use simulated model responses.

## Phase 24 · Local flow tests

After design approval and file preparation, choose Testing → Run flow test. This separate, opt-in check runs the trusted template in a temporary allow-scripts iframe with an opaque origin. It exercises the first list item, synthetic form inputs, Back, primary actions and screen coverage. Standard loan flows also check checkout, return and availability. The frame receives placeholder screen data and six allow/deny values derived from simple rules through a dedicated message channel. It never receives project files, chat, credentials or labels. The frame loads fixed local scripts only. Storage is simulated in memory. Stopping, timing out or changing the revision invalidates the run.

Custom app.js and HTML are skipped. CSS, message wording, persistence and arbitrary JavaScript are outside coverage. Review in Code opens the existing repair checks. Rerun after applying changes. Flow results are separate from static delivery checks and do not certify release readiness.

Run node preview/runtime-test.mjs from the repository root, optionally supplying a fictional library private handover as the first argument.

## Phase 25 · Review and retest

In Testing, run a flow. A blocked supported transition offers Preview rule change. Check whether the restriction is intentional. The proposed rules.js adds explicit exceptions for the affected action and loan state. If the standard library also blocks another valid loan transition, the preview names both changes. The previous rules stay in place for all other cases. Review the complete proposal and static comparison. Discard it to keep the current file or confirm Apply proposal for a single local replacement. Each approved flow repair reruns static checks, privacy, delivery checks and one isolated flow test. A further failure needs a separate decision. Undo last proposal in Code restores the previous file until another edit. Rerun the flow after undo.

This feature uses no AI or remote repair endpoint. It does not diagnose arbitrary JavaScript, change intentional policies without approval or certify a full application. Unsupported templates, timeouts and screen structure problems require manual review. Run node preview/runtime-test.mjs and node preview/interface-test.mjs with the existing optional fictional fixtures to verify behavior.

## Proposed path to a first software release

The original implementation plan ends at Phase 14. Phases 15–25 extended the hosted preview. These six proposed milestones consolidate outstanding acceptance work. Their numbers are estimates, with each exit dependent on successful verification at zero mandatory cost.

| Phase | Scope | Evidence required |
| --- | --- | --- |
| 26 | Connect the preview and Studio project lifecycle | An invited owner resumes a private revision from the single handover. A second account cannot access it. Revocation and cleanup work. |
| 27 | Coordinator, knowledge and credentials | Verify source provenance, expiry, document version gates, workspace keys, quota stops and private data boundaries across actual requests. |
| 28 | Design, code and external integrations | Verify editable Figma output, reviewed GitHub changes, scoped external API access and supported OAuth, MCP and local tools. Document unavailable free capabilities. |
| 29 | Broader execution and security | Verify isolated tests beyond the template, resource limits, permissions, multi-user inventory, concurrent writes and revision-bound findings. |
| 30 | Approved delivery and recovery | Verify an authorised generated site, rejected and stale approvals, rollback, handover readback and temporary data cleanup. |
| 31 | Acceptance and launch | Repeat portfolio, inventory and return journeys on phone and desktop. Verify accessibility, invitations, denial, both GitHub links, backup recovery and a zero-cost production release. |

A missing proof stays open. A mandatory feature without a sustainable free route blocks that scope until the owner chooses an alternative. Expansion beyond software development is separate.

## Phase 26 · Private projects

Apply supabase/migrations/20261220001700_project_memory.sql before deploying the page. This migration adds one private table and an authenticated RPC using the existing live GitHub identity and account. No new provider or service key is required. The table denies direct access by design. Only the account that saved a document can read it through the restricted function. The private schema must remain outside exposed schemas.

After sign-in, **Recent projects** on the left lists available saves. Select a title to open its handover in chat. On phones, use the top-left menu for projects and **Workspace** on the right for tools. **New chat** resets messages, the public brief, notes and temporary sources in place while keeping project documents. Use **Private projects** on the right to save. Create a named standalone save or link a new save to an available Studio project you created. Only active owners and accounts with project creation permission can use cloud memory. Linked projects also require current owner or editor access. Linking does not sync the Studio revision history. No collaborator sharing. Each save stores one current handover, capped at 1 MiB, 10 per account and 32 MiB of total document content. These are application limits, not provider quota guarantees. Retain local exports for independent recovery.

Explicit saves include six documents if present, checklist, design without screen notes and complete source when present. Start with a design or six documents. Incomplete file sets and pending changes must be resolved. The public brief, conversation, research buffers and approvals are excluded. Documents can still contain derived information. Never save credentials. Pattern detection is incomplete. This is access-controlled database storage. Database administrators and provider backups are outside the application privacy boundary.

Opening a saved project resets approvals. Updates and deletion compare the loaded revision atomically. Preserve unsaved edits locally before reopening a newer copy. Clear this tab and sign-out do not delete saved handovers. Delete cloud copy removes the active saved row and retains the working tab. The app checks permissions on every request and rechecks active memory on focus and every minute in a visible tab. Network loss delays revocation detection. Previously exported copies cannot be recalled.

Run node preview/interface-test.mjs with optional standard and BookNest private handovers to exercise the simulated lifecycle. For live verification use only a fresh fictional project. Confirm a second account cannot read or write, a stale update fails, a reopened copy needs approval and cleanup removes only the test project.

## Phase 27 · Coordinator and workspace credentials

Deploy the coordinator before the browser update. The server selects a route from the action. Chat, plan and documents use AKAI_W1_OPENROUTER_KEY, design uses AKAI_W2_OPENROUTER_KEY and code uses AKAI_W3_OPENROUTER_KEY when configured in Edge Function secrets. An absent override selects OPENROUTER_API_KEY. Never put a key in the page or the repository. A present but invalid key fails closed. There is no retry with another credential. Workspaces 4–6 remain local. A dedicated credential does not guarantee a separate allowance. No external client keys are issued here.

Workspace keys and quota shows routing metadata after invitation checks. Check free quota sends only a scope to the coordinator and no prompt to the provider. A positive count is a point-in-time reading. Every generation independently requires a free account, remaining daily requests, a fixed free model, zero price ceilings, no fallback and a response reporting zero cost. If any proof is missing, the action stops.

Knowledge links to the fixed public guides selected for the last successful manual request. The receipt records inclusion, not accuracy. Cached guide notes expire at 15 minutes or on successful generation, project changes or manual clearing. Earlier outputs may contain derived information. Receipts and approvals are tab-only. No chat or private draft is attached to the guided brief.

When six documents are present, review each in Documents before design generation or approval. Editing a draft reopens it and later drafts. Changing the brief, regenerating documents or restoring a handover requires a fresh review. Local design-only examples still work. Review state is a UI workflow check, not a server authorization boundary. The tab revision counter is separate from cloud save revisions.

## Phase 28 · Integrations

Open Integrations after signing in. Verify GitHub session checks the current invitation and GitHub-linked AKAI session. It does not request a repository token. Prepare a comparison for two existing branches, then review on GitHub. Changes and pull requests require separate manual actions there. Download approved screens creates a local SVG layout for import into Figma. It omits review notes, source and project documents. Imported SVG is a visual handoff without prototype wiring or guaranteed editable text.

Save or open a private project, issue a status key and copy it within 60 seconds. Keep it in a local secret manager. Never paste it in a prompt, URL, source or command argument. Replacing a key invalidates the previous one. Each key has 20 checks and lasts at most an hour, tied to one revision. Revoke before signing out if no longer needed. A newer save or deletion invalidates access. If issuance times out, reopen the latest save and revoke.

For Node 20+ supply AKAI_REVISION_KEY through the process environment. Run node akai-status.mjs for a single REST check or configure a local MCP host to launch node with the absolute script path and --mcp as separate arguments. The stdio server supports protocol 2025-06-18 and one tool, akai_revision_status, with empty arguments. Allow tool calls only from trusted clients. Each check sends the key to the fixed project RPC over HTTPS. The embedded publishable identifier does not grant project access. The RPC returns status, revision and remaining checks or a denial. No provider key, service role or signed-in session is needed.

Apply the revision_status migration after project_memory. The grant table deliberately denies direct reads and writes. Run node preview/integration-test.mjs from the repository root for mocked client tests.

## Phase 29 · Release checks

Delivery → Check release → Test current files opens the isolated runner. Return to Delivery after a pass and review warnings before consenting to the site ZIP. Changes to requirements invalidate the static review. Design or file changes, failed or interrupted tests and retests cancel prior flow approval. Code still offers an unchecked source archive. The two downloads serve different purposes.

The local runner checks every list choice, restored form fields, navigation and fresh-session state. For library templates it also exercises simultaneous loans, a second writer changing the stock before checkout and return, and storage denial using synthetic in-memory records. The simulation cannot verify database transactions or live multi-user permissions. Unsupported HTML and app scripts stay blocked. The runner uses at most eight screens with four items each, 100,000 characters per file and an eight-second timeout. The security scan also flags AKAI revision keys.

Run node preview/runtime-test.mjs, node preview/interface-test.mjs and node preview/privacy-test.mjs from the repository root. The release gate is local guidance for the template flow. It cannot certify arbitrary programs or enforce how somebody uses exported source.

## Phase 30 · Release verification and local rollback

1. In Delivery, run the release and isolated flow checks. Review warnings and confirm the site ZIP. Download the private handover too. Keep these two files together for each release.
2. Select both downloads in Verify or restore a release. AKAI reads the private TXT with the existing handover parser and reproduces the deterministic ZIP from its four files plus .nojekyll. It compares every byte locally. A source ZIP, repacked ZIP or mismatched version fails. The checker never extracts uploaded archives. Equality does not establish authorship, safety or the authenticity of notes.
3. The manual deployment checklist appears only for the current packaged release with the same handover and source. Verify the destination and cost before publishing. Keep the TXT out of public directories. AKAI never pushes a site or contacts a hosting provider from these controls.
4. To recover a previous project, select the older matching pair and confirm Restore backup in this tab. This clears unsaved work, chat and approval state, disconnects any current cloud save and returns to design review. It leaves saved records and hosted files unchanged. Clear selection discards the pair. For a private TXT without a ZIP, use Import a handover.
5. For a hosted rollback, revert the release commit separately on the publishing branch, wait for the deployment and verify the live pages. Previously published content can remain in history or caches.

Run node preview/recovery-test.mjs to serve fictional versions on loopback and verify A → B → A. Run node preview/interface-test.mjs for file matching, review expiry, cancelled recovery, stale reads and confirmed local restoration. Neither test updates an external host.

## Phase 31 · Acceptance and launch assessment

[Open the invite-only preview](https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/) · [GitHub repository](https://github.com/GowduDurgaMahesh/AKAI---Adaptive-Knowledge)

In Testing, expand Phone and desktop sample checks and run the six journeys. Two isolated frames exercise fictional projects with the standard teal template stylesheet at 360 and 1280 CSS pixels. The portfolio checks project selection, Back and contact navigation. The inventory form checks entries, confirmation and Back. BookNest checks borrowing, availability of a second copy and return. Checks include headings, focus, labels, keyboard eligibility, control dimensions and page width. They cannot establish full accessibility compliance, physical device support, multi-user stock correctness or approval for another project.

Publish compatibility.html, compatibility.js, scenarios.js and sample.css alongside the other preview assets. Run node preview/acceptance-test.mjs from the repository root to check the fixed stylesheet, assets and check lifecycle. Use the live browser to verify the actual layouts. Each frame receives only its width. The parent discards the temporary frame after completion, cancellation or timeout.

Keep the preview invitation-only. An unrestricted production launch still needs evidence for real device accessibility, live shared-stock permissions and concurrency, external integrations and authorised hosted rollback. The public demo checks do not run arbitrary source or issue deployment approvals.

### Decision on 20 December 2026

Continue the invite-only preview. Hold general production launch.

- The main repository links to the running preview. The invited GitHub session opened the workspace. A read-only database check denied the missing-identity session and private project list. Anonymous callers lacked key issuance permission. All 30 expected AKAI tables matched the live row-security inventory. These checks cover selected access paths only.
- The live browser passed all six sample journeys at 360 and 1280 CSS pixels. Keyboard skip navigation reached the menu. No frame remained after the run. These were browser viewports, not physical phones. Full assistive technology testing remains open.
- All 89 repository tests and 11 preview scripts passed. The fictional BookNest fixture passed 41 local checks. Type checking and the build passed. The local recovery rehearsal served versions A, B and A again. No customer project was published and no hosted rollback was attempted.
- The disposable database harness now expects the two later migrations and tables. The inventory check passed against the live catalog without reading user records. The full disposable PostgreSQL build, concurrent writes and cold restore need a machine with PostgreSQL server binaries.
- No inference request or payment was required for this assessment. Current model availability and future free quotas were not certified. Verify a consented free request and failure handling before extending access.

Remaining acceptance work includes physical device and assistive technology review, full database isolation and recovery tests, actual editable design and code-review handoffs, live scoped client verification, and an authorised isolated site deployment with rollback. Maintain the invite restriction until these checks are resolved for the intended release scope.

## Phase 33 · Model prices, keys and quota

Open the panel and select a workspace. The check sends its scope only. The coordinator verifies invitation and OpenRouter account allowance, then reads the public model catalog without credentials or project content. Only explicit free text variants with zero prompt and completion prices and no other advertised nonzero or malformed price enter the list. The [OpenRouter free variant contract](https://openrouter.ai/docs/guides/routing/model-variants/free) covers the optional request unit when omitted. Explicit charges are rejected. The approved model also requires matching zero-price endpoint records. Metadata expires after 15 seconds or earlier based on upstream age. The displayed snapshot never authorizes inference.

All five inference actions check again, reserve one slot and send only to the approved Nemotron model with zero price ceilings and fallback disabled. Catalog listings do not certify uptime, future pricing, training costs or access for other services. The server assumes the existing free-only account configuration. No automatic model selection.

Apply 20261220001900_price_guard.sql before deploying the coordinator. The service role alone operates a single conservative UTC daily pool across workspace keys. Concurrent calls can be refused even if several slots remain. A reserved request consumes a local slot even on failure. The provider balance shown can exceed the local balance. A missing or nonzero reported cost or unknown outcome blocks further sends, including across restarts. Review provider activity, cost, key and outstanding requests before an authorised administrator clears a hold. Never blindly retry or automatically clear an uncertain reservation.

Run node preview/pricing-test.mjs, node preview/test.mjs and node preview/interface-test.mjs from the repository root. These use synthetic inputs and no inference credits. The disposable PostgreSQL harness requires local server binaries.

## Phase 34 · Workspace model recommendations

Check prices to compare up to six direct free text variants, including the default when listed. The catalog shortlist prefers long context for planning, structured output for design and stop-sequence support for coding, then token limits. Each shortlisted variant requires endpoint price checks. Ranking awards four points for workspace fit, two for at least 99% reported uptime over 30 minutes across endpoints and one for max_tokens support. Prefer Nemotron in ties. These are capability signals, not accuracy scores. The comparison is limited to OpenRouter and the current preview’s text tasks.

Choose a model per workspace in the open tab. A change clears consent. The coordinator checks the chosen ID again at dispatch and never substitutes another model. The legacy request format still means Nemotron. No user content is sent to compare models. A stale timestamp or transient network error may trigger one public metadata revalidation. Failed checks explain the stage and block dispatch. Price freshness remains limited to 15 seconds. No inference retry.

### 20 December 2026 · One fictional reservation check

Given one BookNest copy and two concurrent requests, require at most one confirmation, zero remaining stock after success and a database safeguard. Nemotron incorrectly confirmed two. Gemma 26B was rate limited. Liquid returned an unconfirmed outcome and is excluded pending review. No retries. Apply a half-point planning penalty for that failed case and a quarter-point availability penalty for the rate limit to break otherwise equivalent scores. Revisit those small penalties with new evidence. No broad accuracy inference is justified. The default remains unchanged until a user selects a model. Metadata reports verified zero usage only when all four daily and cumulative key and BYOK usage values are explicitly zero.

## Phase 35 · Local task planning

Open Roadmap and use Build tasks from brief. The planner splits up to 30 requirements by lines, sentence breaks, semicolons and “then”. Use stable IDs such as R1 and R2 to track edits. “Then” links the next build to the preceding tests. An explicit example follows.

    R1: Search the book catalog
    R2: Reserve stock [after R1]
    R3: Add a login screen

Rules add design, data and identity steps where indicated. Testing and security can proceed independently after implementation. Delivery depends on both checks for every requirement. Missing links and cycles block the affected builds. Rebuilding retains unaffected records and asks before invalidating recorded work. Manual records describe user observations only. Changes outside the brief require manually reopening affected tasks. No planner records enter AI prompts, handovers or storage. Existing project controls and approvals are separate.

Run node preview/tasks-test.mjs and node preview/interface-test.mjs from the repository root.

## Phase 36 · Knowledge gaps

Build a plan under Roadmap, then use Knowledge gaps on any task. Knowledge also offers a task picker and counts distinct topics and relevant unchecked guides across the current plan. Local rules derive questions and acceptance evidence from the workspace, requirement, versions and supported stack markers. The recognizer is intentionally limited. It can miss unfamiliar terms, implied dependencies or requirements spread across lines.

A current static check can establish shell wiring or navigation. An isolated flow pass establishes only the template interaction. These checks describe the current browser project and do not certify a requirement, backend, model or language. Guide matches expire with the temporary notes. Manually recorded results cannot convert a question into a passed check. No automatic network requests, generated code execution, training, or new persistent memory. Preselect relevant guides updates the existing chooser only. Use Check sources separately to retrieve them.

Try “Reserve one copy using Python 3.12 with SQLite” and inspect R1.test. It should surface the single-unit race, runtime version and Python test guide. A browser flow pass cannot close the race question. Run node preview/gaps-test.mjs and node preview/interface-test.mjs from repository root.

## Phase 37 · Research a plan

Build the Roadmap and open Knowledge gaps on a task. Review the proposed guide list, then start Research plan. The current task goes first, followed by other mapped topics. The browser deduplicates approved IDs and processes at most nine per run in batches of three. A second run prioritizes unchecked sources and retries unresolved ones. Stop aborts the browser request and prevents further batches. Public lookups already received by the server may finish.

The authenticated coordinator accepts only catalog IDs. Documentation hosts receive fixed public GETs. The IDs reveal selected topics to AKAI. No project text is included. Pinned Python 3.12–3.14 guides use minor-version paths. Conflicting or unsupported Python targets are flagged. General guides cannot confirm compatibility. Evidence uses short excerpts near configured anchors, direct links and retrieval times. This is limited retrieval, with no open web discovery or general semantic contradiction detection.

The browser displays collected excerpts as plain text. They never enter model requests, saved handovers or task completion. The manual reference-note workflow remains separate. Clear plan evidence, edit the brief, clear the tab or start a model request to discard excerpts. Results expire together 15 minutes after the first batch. A source match never replaces an execution test.

Run node preview/acquire-test.mjs and node preview/interface-test.mjs from the repository root.

## Phase 38 · Temporary task evidence

After Research plan, open the selected workspace from Knowledge or use a task’s Open button in Roadmap. The workspace shows the task check and up to five linked passages. Search considers up to twelve unique terms. A title or topic match scores three points per term, a question or excerpt match scores one. Search runs entirely in the tab. A waiting task may be researched in advance. Its dependencies still apply.

Release task evidence drops the selected task’s access and stops pending batches. Other eligible tasks retain shared sources until expiry. A new Research plan can reacquire released sources. Blocked or recorded tasks lose access. Changing views clears the search and visible workspace excerpts. Leaving the page clears plan research. The 15-minute limit still starts at the first batch. No new persistent cache, model training or automatic completion is involved.

Run node preview/acquire-test.mjs for scope, expiry and shared-source tests and node preview/interface-test.mjs for navigation, search and cleanup.

## Phase 39 · Measure temporary guide routing

Build a roadmap for “Reserve one BookNest copy using Python 3.12 with SQLite”. Open Knowledge gaps for R1.test, research the plan, then open Testing. Compare sample questions and try “writes” in the evidence search. The suggested check comes from the existing task rubric. Keyword results remain independently visible. No task status changes.

The in-tab nearest-centroid classifier uses unit vectors of unique English words. Each class starts with a title, topic and question. The second fit adds the task’s matching public passage. Cosine similarity below 0.055 or a winning margin of at most 0.025 gives no recommendation. Each guide has one fixed calibration question. When any calibration example fails, AKAI compares two other passage weights. It uses the trained route only on a strict calibration gain. Otherwise the baseline stays active.

The displayed before and after scores use two different fixed examples per guide plus one unrelated input. They are small diagnostic samples, not a performance guarantee. The examples are not fit inputs or selection criteria. Scores can fall. One guide only measures recognition versus rejection. No LLM weights change. No new network calls or saved records. Leaving the workspace discards the classifier and results. Reopening rebuilds from still-valid passages under the Phase 38 expiry rules.

Run node preview/learning-test.mjs and node preview/interface-test.mjs from repository root. Include learning.js with the preview scripts.

## Phase 40 · Guided checks

Try “Reserve one BookNest copy with Python 3.12, SQLite and an HTTP API”. Build the roadmap, inspect R1.test, research the plan, then open Testing. The task may still be waiting on dependencies. These examples neither change that status nor replace release checks.

A supported exercise needs an unexpired task passage, an exact guide and topic, the approved anchor phrase and a matching Phase 39 route. The browser selects fixed routines. No passage, project or model output becomes executable. Examples and suggestions clear with the workspace.

- Reservations compare stale reads with serialized stock checks and decision replay. A and B each take a read and write step. The six interleavings cover the possible step orders for two distinct requests. Additional cases cover empty and sufficient stock and repeated decisions. Two replies to one successful request represent one reservation. This is an in-memory simulation.
- The Python example is separate. Its schema is for an empty test database. Use a unique, stable request ID per logical attempt per item. Rejected decisions also persist, so a new attempt requires a fresh ID. Production use still requires identity, authorization, retention and lock-timeout handling.
- HTTP checks compare accepting any resolved response with checking response.ok on eight constructed Response objects. They do not contact a service or cover timeouts.

Run node preview/execution-test.mjs with Node 24 and python3 on PATH. It tests the displayed Python code against a temporary SQLite file, including concurrent connections, replays and an injected transaction failure. Run node preview/interface-test.mjs for the browser integration and expiry. Deploy execution.js alongside learning.js.

## Phase 41 · Generate and correct task rules

Use this single-line brief in Roadmap.

    BookNest SQLite reservations via HTTP API [limit 3] [accept 200,201,204] [retry 429,503]

Build tasks, choose Knowledge gaps on R1.test, research the plan and open Testing. A fresh, matching Phase 40 route is required for each draft. Waiting tasks may preview drafts without satisfying dependencies. Task-specific rules and the fixed Phase 40 exercises have separate scores.

Only explicit bracketed policies define the requested behaviour. The quantity limit is one integer from 1 to 99 per request. The HTTP accept list supports up to 32 distinct 2xx codes. The optional retry list supports up to 32 distinct 4xx or 5xx codes. Retry signals a decision only. Check idempotency and service policy before implementing retries. Quantity eligibility does not reserve stock or enforce per-account limits.

The first candidate uses stock availability or the general 2xx rule. The evaluator compares its decisions with the explicit policy. A failing quantity narrows the maximum. HTTP differences are grouped by required outcome and merged into contiguous intervals. Up to two repairs are allowed, with the whole suite rerun after each. The browser tests an in-memory decision representation and renders JavaScript from it. Drafts never execute as scripts in the preview. Review the parsed policy and failed examples before using the result. No project changes, network calls for synthesis or task completion.

Run node preview/synthesis-test.mjs to test emitted JavaScript for multiple policies, invalid inputs and additional boundaries. Run node preview/interface-test.mjs to check workspace integration and cleanup. Deploy synthesis.js before learning.js.

## Phase 42 · Workspace coordination

In Roadmap, build the BookNest example from Phase 41 and select Coordinate ready rules. Record actual prerequisite findings for R1.spec and R1.data. The queue lists missing records and pauses unsupported builds. Follow Review guides for R1.build and start Research plan if needed. Only approved guide IDs go to the research service. Return to the planner to check progress. A new guide or recorded prerequisite automatically triggers another local evaluation.

For each ready build, Code produces the complete set of supported policy drafts. Testing checks the emitted functions with a restricted syntax interpreter and additional invalid and boundary inputs. Security shows the allowed syntax finding and remaining integration concerns. The same drafts appear in all three panes. A failure withholds that build’s entire handoff. Other independent builds can continue. No draft is applied, marked complete, attached to a prompt or used for publication. The syntax review covers these rules only. It cannot establish application security, safe retries or correct database access.

Stop and clear handoffs removes the temporary reports. Expiring or clearing evidence, editing the brief or reopening a prerequisite invalidates affected drafts. Manual recording remains separate. Never use a sample check as proof that the full application is ready.

Run node preview/handoff-test.mjs and node preview/interface-test.mjs. Include handoff.js with the preview scripts.

## Phase 43 · Standalone function drafts

Open Code and expand Draft a standalone Python or JavaScript function. This isolated scratchpad does not unlock the project workbench. For a guide, first build a roadmap for a public HTTP API, open its build task in Knowledge, run Research plan and open Code from that task. Pick a summary and enter the public function instruction separately. Inspect the displayed user message, recipient and language before consenting. Research is optional. Each send clears plan research. A new request may consume another free quota slot.

The selected guide enables a fixed reviewed summary keyed by guide ID. Raw excerpts, project brief, chat, source, prior answers and private saves are never automatically included. The coding coordinator adds its fixed function contract and uses the existing free-only checks. Responses stay in the open tab. A new successful draft replaces the previous standalone response. JavaScript parsing and Python format heuristics cannot prove correctness or safety. Nothing runs or auto-applies. If findings appear, prepare a new request with fixed diagnostic text, review it and consent again. Recollect a guide if needed. Clear function draft to discard local input and output.

Deploy function-draft.js with the preview and coding.ts with the existing coordinator. Run node preview/test.mjs and node preview/interface-test.mjs.

## Phase 44 · Local behaviour tests

Open Code → Test JavaScript behaviour locally. Load the latest JavaScript draft, paste a function or use the fictional BookNest example. Supply JSON objects with input and expected fields in one array. Choose Run local tests. Each result compares a scalar with strict equality. Invalid or unsupported results count as failures. Editing the input, stopping, clearing or leaving the page discards active work. The local test copy is separate from the original draft. Clear local tests to remove it.

A disposable browser worker parses one synchronous solve(data) using the bundled Acorn parser. A restricted interpreter handles scalar expressions, numeric predicates, data.filter(...).length and single counting loops in supported forms. It never evaluates source as a native script. Unsupported syntax stops the run. Python, arbitrary scripts, nested input objects and application integration are outside this runner. The runner accepts at most 12,000 source characters, 32 cases, 128 scalar array entries per input and 256 characters per string. A five-second timeout includes loading the worker.

When a fractional input fails and exactly one supported typeof number comparison exists, AKAI tries Number.isInteger locally. The suggestion appears only if every supplied case passes the new version. This does not establish the intended behaviour for unseen inputs. No source is replaced. Test cases and results stay outside AI requests, handovers, project files and release gates.

Deploy behaviour.js and solve-worker.js alongside acorn.min.js. Run node preview/behaviour-test.mjs and node preview/interface-test.mjs from the repository root.

## Phase 46 · Guide-driven JavaScript

Open Code → Learn from an inventory guide. Load Shelf v1, inspect the three rules and choose Generate and compare. Change only Test API to Shelf v2 and repeat. Clear the guide and load Shelf v2. The expected sequence is 8/8, 4/8, 8/8 against a fixed 4/8 baseline that recognizes success and treats other signals as unknown.

The compiler receives only four lines. The version is a label. A rule names Reserved, Shortage or Duplicate and specifies a return value or named exception. Ambiguous signals and extra instructions are rejected. The worker interprets the generated solve(data) against separate fixtures covering eight events, including two unexpected signals. The cases are withheld from compilation but visible in the public source. This measures structured rule application. It does not demonstrate general document understanding, model training or independent database implementation.

Guide edits invalidate scores. Clear, tab reset, page exit and a 15-minute inactivity timer discard the guide and output. No connection or project save is required for the exercise once the signed-in page and worker assets are loaded.

Run `node preview/adaptation-test.mjs` with Node 24 and Python 3 with sqlite3. The test also changes the vocabulary, checks cleanup and runs an independent temporary SQLite fixture. SQLite serializes two buyers for one copy. The adapter classifies simulated API replies derived from the outcomes. The database and quantity validation are test infrastructure.

## Phase 47 · Automatic lookup for Shelf reservations

In Code → Learn from an inventory guide, choose Shelf v1 or v2 and press Find rules and test code. The starting classifier knows success. The lookup compares that knowledge with three required outcomes, searches bundled take documentation for the chosen version, checks success and fills in shortage and duplicate handling. Review the supporting sentences, editable guide, generated JavaScript and eight individual results. Changing the API keeps the old guide for a deliberate mismatch test. Run lookup again to refresh it.

This local exercise recognizes a limited set of English phrases. Missing required evidence, conflicting recognized rules and ambiguous signals stop generation. Unrecognized sentences can be skipped. It cannot interpret arbitrary manuals or search the web. Evidence clears with edits, reset and expiry. Run node preview/adaptation-test.mjs from the repository root for both versions, changed reply codes, missing and conflicting sources and cleanup checks.

## Phase 48 · Numeric rulebooks

Dark mode is the default on each page load. The header switches to light mode.

In Code → Learn from a new rulebook, load a parcel or tank example and select Extract and test. Alternatively choose another numeric metric, enter the metric name, reference sentences and separate expected results. The compiler receives only the metric and reference text. It sorts ranges and rejects overlaps, gaps and unsupported sentences mentioning the metric. Sentences without the metric are ignored. For example, use “Queue depth at most 12 means Open. Queue depth above 12 means Busy.” with independent checks such as “12 Open” and “13 Busy” on separate lines.

This is a local parser for fixed English comparison phrases and numeric inputs. It does not infer units, arbitrary synonyms or physical constraints. A passing score covers only the supplied cases. No rulebook enters AI prompts, project saves or handovers. Run node preview/adaptation-test.mjs to check the worker interpreter, changed thresholds, separate metrics, invalid ranges and cleanup.

## Phase 49 · Model interpretation of paraphrased rules

In Code → Interpret a rulebook with Nemotron, choose a task, load its fictional passage and review the outgoing instruction. The local parser first reports whether its supported phrases cover the metric. One approval requests one standalone JavaScript interpretation using the existing free coding route. No automatic retry or paid fallback. OpenRouter and the provider may log public instructions. The provider receives the language choice and public instruction. The example answers stay in the browser.

The restricted worker compares the proposed function with ten fixed checks per task. Parcel sorting requires unit conversion and inclusive endpoints. The tank monitor uses a threshold written in words. Edits keep the original test expectations. Results show behaviour on these checks only. No generated function is installed in the project. Clear, tab reset, page exit and a fifteen-minute edit timeout discard the panel state locally. A sent request cannot be recalled. The local adaptation test uses a simulated response.

## Phase 50 · Reviewed correction for Nemotron rulebooks

The first interpretation uses a stricter JavaScript instruction. If the coordinator explicitly rejects the file format, the panel reports that no draft reached the browser. The rejection does not reveal the underlying model text. Syntax errors, unsupported operations and failed behavioural checks have separate messages.

Choose Prepare one correction to add a fixed instruction for the observed failure. Review the new prompt and approve it separately. The correction includes neither the first draft nor test values. There is no automatic retry. Provider, access, network, pricing and worker failures do not offer this correction. Each unchanged attempt sequence ends after success or one correction. Editing, clearing or expiring the passage resets the sequence and invalidates outstanding results. The local counter does not replace server quota enforcement.

Run node preview/adaptation-test.mjs for simulated recovery and restricted worker tests. Live provider output can vary.

A model draft containing just one conditional expression inside solve(data) can omit return. AKAI tries inserting that keyword locally and interprets the candidate using the same restricted worker. Only a candidate passing all checks replaces the displayed draft. The original remains visible for comparison. This does not change project files or request another generation.

## Phase 51 · Brief review before planning

Enter a public project brief in Chat and expand Brief review under the send controls. Local rules consider the brief and the current unsent question together. They flag likely missing product decisions and technical checks, including conflicting library versions, shared access, offline edits and reservation races. A matching catalog title suggests where to look. Matching a guide does not prove that the implementation works.

Review guides in Knowledge opens the existing source list without fetching documents or choosing sources. Typing a clarification updates the list. Move lasting decisions into the brief because the current question clears after a successful chat response. Suggestions are advisory and can miss synonyms or misread negation. They do not gate sending, enter model requests or become saved project content.

Run node preview/brief-review-test.mjs to exercise these rules and the review panel locally.

## Phase 52 · Retrieve guides from Brief review

In Chat, describe a task such as a responsive booking website using SQLite and a REST API. Expand Brief review. AKAI selects distinct approved guides for technical questions and previews up to three titles at a time. Choose Retrieve guides to fetch the listed batch. Typing alone never sends a request. The existing authenticated acquisition endpoint receives the operation and guide IDs. It does not receive the project description or conversation for this lookup.

Each matching passage is shown as plain text with its source, time and related topic. Remaining guides are offered before unavailable ones are retried. No version substitution is made for conflicting or unavailable Python targets. A matched phrase still needs review. Some questions have no approved source.

These excerpts stay in the current tab, separate from manually selected notes, AI requests, handovers and saves. Editing the brief or message, clearing sources, starting a model request or leaving the page discards them. All batches for the same brief share the first batch’s 15-minute deadline. Clear passages cancels a pending retrieval and discards older results.

Run node preview/brief-review-test.mjs for routing, scope changes, unsupported versions, batch limits, partial results, expiry and cancellation.

## Phase 53 · Paired Fetch comparison

In Chat, try “Build a web booking app with a REST API.” Expand Brief review and retrieve the Fetch errors guide. A live match for response.ok enables Compare code with and without the Fetch guide. This comparison is limited to the built-in fictional HTTP task. A fixed, reviewed guide note is enabled by the match. No raw webpage text is inserted into prompts.

Review each outgoing instruction separately. Both standalone JavaScript calls require free Nemotron and fresh consent. The second prompt appends only the approved note. The browser derives expected values from Response.ok for the same 16 status codes and checks both unmodified drafts using the restricted interpreter. Scores, per-status results and draft code stay in the tab. An unsupported or missing draft makes the comparison inconclusive. Two samples cannot isolate the effect of the guide from model variability.

The paired calls keep their own retrieved passage until its original expiry. Clearing passages, changing the brief or message, sending another kind of model request or leaving the page drops the comparison. Run node preview/brief-review-test.mjs from the repository root to test simulated replies and cleanup.

A live guided draft returned data.ok for a numeric input. The original interpreter declined the operation. AKAI now diagnoses the exact single-property form locally without running model code. It checks the value of that property on each numeric fixture. The revised instruction clarifies the input type and the reviewed note explains the numeric range. This revision has local coverage only.

## Phase 54 · Local correction and selection

After the two Fetch drafts, a separate restricted worker checks all 400 integer response statuses from 200 through 599 using the browser’s Response.ok as the expected boolean. The original 16 cases are a subset. The first failure and both scores are shown. A scorable failure triggers a local replacement based on the reviewed numeric rule, tested against the same statuses. The exact data.ok mismatch is recognized without executing arbitrary code. Other unsupported drafts stay unscored.

Only a fully passing candidate is selected. Ties favour the baseline, then the guided draft, then the local replacement. Selection lasts only for the current comparison. No project file is changed. This corrects the fixed HTTP status task, with no claim about other inputs, network errors or arbitrary programs.

After retrieving the Fetch passage and before starting a model request, use Replay the earlier data.ok failure locally to compare the captured Phase 53 pair without an AI call. Starting a new comparison replaces that replay. Editing the request, clearing passages and expiry erase the results. Run node preview/brief-review-test.mjs for a 207 regression fixture, tied scores, cleanup, replay and selection.

## Phase 55 — Optional local workflow

In Project workflow, load BookNest in an empty tab, select Automatically continue local steps and start the local workflow. Review the six documents and visit all three screens. Confirm design approval to fill missing files and run static, privacy and release checks. If there are no blockers, AKAI tests the supported template in isolation. A pass opens Delivery if you are still in Testing. A failed or unsupported test stays in Testing for review.

Pause stops an automatic test. Resume can retry it. Manual mode remains the default. AI requests, proposed edits, packaging and deployment stay under user control. Run `node preview/workflow-test.mjs` to check transitions and approval gates with local fixtures.

## Phase 56 — Workflow history

Open Project workflow and start a workflow. Workflow history shows the last 12 local milestones with tab-local clock times, newest first. Pausing keeps the history visible. Clear history removes these entries without changing the project or stopping checks. Restarting the page or resetting the project clears the list. Entries contain fixed labels only and are excluded from project saves. Check current workflow status before delivery because earlier results can become outdated.

## Phase 57 — Guided recovery

Project workflow shows a suggested next step for the current revision. Review blocking findings, unsupported templates, screen links or rules in the relevant workspace. A stopped, incomplete or timed-out test offers a single local retry per click. The guide does not edit source, approve proposals or send AI requests. A passing BookNest run can still require privacy review. Use Review privacy findings to inspect device storage before packaging.

## Phase 58 — Review a loan rule repair

When a library template fails a static loan check, the workflow looks for one unambiguous boolean edit in rules.js. It compares six decisions without executing the file. Custom HTML or app scripts, ambiguous branches, multiple wrong loan decisions and edits affecting a second decision are excluded. Review intentional restrictions and messages yourself.

Select Preview loan repair to inspect the source in Code. Discard keeps your original file. Applying and confirming while the workflow is active reruns checks and requests one isolated test if no blockers remain. Undo last proposal restores the previous file until another edit. Pausing suppresses the workflow retest. No release is approved automatically.

## Phase 59 — Page and stylesheet repairs

After a failed local build, guided recovery can offer a one-line repair for a mistyped local stylesheet or script filename, a numeric screen destination that differs from the approved design, or one missing CSS brace or parenthesis. It checks the candidate against the generated template, static checks and isolated test requirements. Other HTML differences, ambiguous changes and unsupported scripts require manual review. Unrelated CSS lines remain intact.

Review the proposed file in Code. Confirming an active proposal reruns checks and, if unblocked, one isolated interaction test. Inspect visual styling separately. The isolated test does not render your stylesheet.

## Phase 60 — Six-workspace audit

The Testing stage distinguishes Static passed from Flow passed. Starting a manual test from Delivery or Testing during an active, checked workflow now records the request and outcome in tab history. Stopping a test leaves packaging locked. A manual pass stays in Testing so you can inspect the result. Workflow-launched tests still advance to Delivery when eligible.

| Workspace | Verified locally | Remaining limit |
| --- | --- | --- |
| Coordinator | Invitation states, one-use consent, brief and six-draft review | Provider availability and live pricing require separate checks. |
| Design | Approval after screen review, changes invalidate approval | Screen previews simulate navigation. |
| Code | Four-file generation, targeted repair, confirmation and undo | Repairs cover recognized template cases only. |
| Testing | Static checks, isolated flow, stop and restart, stale results | The isolated test skips custom app scripts and HTML. It cannot verify CSS appearance. |
| Security and privacy | Pattern findings, source redaction and storage review | Human review is required for data use and retention. |
| Delivery | Release gates, archive contents and local recovery | Packaging is local. Publishing a generated site is a separate action. |

All 23 local preview test suites passed in this audit. Provider, quota, authentication and cloud-memory simulations test application behavior without verifying live service availability. Run node preview/interface-test.mjs from the repository root for the manual BookNest regression and node preview/workflow-test.mjs for automatic steps and repair checks.

To reproduce the manual check, load BookNest in a fresh tab, leave automatic steps off, review all six documents, visit the three screens and approve the sample design. Start the flow test from Delivery and inspect Workflow history. Check the privacy finding for device storage. Confirm that packaging stays off until explicit review. Clear the sample without downloading or publishing it.

## Phase 61 — Local tracker generator

Open Code → Build a tracker from a brief. Describe a task list, expense tracker or inventory, or use “Build a tracker called Reading Log with fields: Book:text, Pages:count, Read:check”. Select Review fields, adjust the schema and choose Generate local app. A tracker supports up to six fields, starting with a text label. Supported types are text, date, nonnegative whole count, rupee money and check. Dates and checks are optional.

The parser recognizes keywords and explicit field lists. Review the proposed schema because extra natural language requirements are not implemented automatically. Only reviewed names and fields enter the standalone HTML. The preview supports up to 500 temporary records, search, filtered totals, edits, completion and confirmed removal. Copy Standalone HTML source into an index.html file for offline use. Records and the raw brief are excluded. Reloading or leaving the page clears the tracker. It is separate from the guided workflow, project memory and release package.

Run node preview/tracker-test.mjs to exercise the emitted scripts with a simulated document, including a custom reading log, exact monetary totals, rejected input, search, editing, removal and reset.

## Phase 62 — Connected tracker screens

Generate a tracker in Code. Overview shows totals for all records and the three most recent additions. Records shows search results and totals for the matching rows. Open Details from either list to edit or remove a record. New record opens the editor. While you have an unfinished entry, Resume draft or Resume edit brings you back to it. Replacing a draft, removing a record or cancelling an unfinished form requires confirmation.

All four screens share one collection in memory. A filter survives viewing and editing. Adding a record clears the filter so the new entry is visible. The preview and standalone HTML use the same navigation code. Neither retains records after a reload or transfers them to another tab. Run node preview/tracker-test.mjs to verify navigation, draft recovery, filtered and full totals, editing, cancellation and cleanup.

## Phase 63 — Optional device storage

Trackers start in temporary mode. Enable device saving and confirm to store the reviewed name, fields and completed records in this browser. Adds, edits, removals and checkbox changes then update the copy. Search filters, unfinished forms and the raw brief are excluded. Pause saving leaves the last copy untouched. Clearing the tracker or signing out clears the preview, while saved device copies remain.

In Code → Build a tracker from a brief → Reopen a saved tracker, enter the exact app name. The standalone app has an Open device copy button and a separate storage namespace. Reopening leaves writes paused until you resume. Delete device copy removes just that saved snapshot after confirmation. Clear the tracker separately to remove the on-screen records.

Copies are unencrypted, scoped to the browser profile and site, and independent of GitHub login. Use unique names and avoid sensitive or shared-device data. File URL support varies. Site data cleanup can erase saved copies. A stale snapshot check reduces accidental overwrites but is not a multi-tab transaction. If storage fails, changes stay in memory and a warning appears. There is no cloud sync.

Run node preview/tracker-test.mjs for opt-in, reload, conflict detection, invalid records, storage failure, preview isolation and deletion checks.

## Phase 64 — Local tracker import and export

Open **Import and export** in a generated tracker or its standalone HTML file. Choose Export JSON for an exact backup or Export CSV for a spreadsheet, then Download file. Both include every completed record, even when search is active. Keep these unencrypted files private.

Choose a UTF-8 file or paste its contents and preview it. The preview shows counts and up to three rows. Confirm Append records to keep both sets including duplicates, or Replace records to discard current rows. Imports pause device saving and leave the prior saved copy unchanged until you resume. Finish any open form first.

Files must contain 1–500 records and fit within 2.5 MB. JSON requires version 1 and matching ordered fields. CSV needs the displayed headers in order, rupees with up to two decimal places, whole counts, optional YYYY-MM-DD dates and true/false flags. CSV export prefixes formula-like text and leading apostrophes with an apostrophe. Import reverses that convention, so prefer JSON for literal text. Files are processed locally.

## Phase 65 — Workspace shortcuts and release checks

The dark workspace uses a plum background, a wider writing area and three cards for Design, the local tracker builder and Security. Roadmap, Model settings and Delivery use the existing controls. Selecting a shortcut does not send an AI request, start an export or grant approval. Light mode remains available.

Security and privacy → Run local review now flags HTTP/WS references, HTML file inputs and JavaScript debugger statements in the four template files. These are review hints. A namespace URL can be harmless, and dynamic references can be missed. The separate manual list describes backend and hosting checks. It does not certify any deployment or scan standalone tracker downloads.

Tracker file selection requires a CSV or JSON extension, UTF-8 content and a matching format before the existing schema and record checks. Binary NUL characters are rejected. Rebuild a standalone tracker to get these changes.

Run node preview/chat-shell-test.mjs, node preview/privacy-test.mjs and node preview/tracker-test.mjs for the new checks. The shell tests simulate desktop and mobile navigation without rendering a browser.

## Rust coordinator core

The invite-only web preview now runs a Rust library compiled to WebAssembly. It handles workflow stage selection, document review gates, model step permission, automatic testing eligibility, delivery actions, two-request stock exercises and quantity rule evaluation. Rust receives flags, counts and a fixed exercise schedule. The module has no host imports or persistent state. It cannot send prompts, approve designs or publish a project.

JavaScript still owns the UI, authentication, requests, source generation and remaining application logic. Supabase functions remain TypeScript. Server-side checks remain authoritative. This migration applies to the preview branch. Local Studio on main is separate.

The startup script loads a small generated module from the same origin. The page permits WebAssembly compilation through wasm-unsafe-eval while ordinary JavaScript string evaluation remains blocked. When the module cannot initialize, sign-in stays disabled. The footer displays “Rust core ready” after the startup checks pass.

### Rebuilding

From the repository root with Rust 1.100.1 and Node 24, install the WebAssembly target once. Cargo uses no third-party crates.

~~~sh
rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust-core/Cargo.toml --locked --offline
node rust-core/build.mjs
node rust-core/build.mjs --check
node preview/core-test.mjs
node preview/workflow-test.mjs
node preview/interface-test.mjs
node preview/execution-test.mjs
node preview/synthesis-test.mjs
node preview/handoff-test.mjs
~~~

Commit the generated preview/akai-core.js with the Rust sources. Update its cache version in index.html whenever its bytes change. Publish the page, generated module and dependent browser scripts together. Roll back the same set together. Users need a WebAssembly-enabled browser and no Rust installation.

## Checking generated behavior

For a local game, enter “Build a two-player Ludo game with four pieces per player” in the chat composer. Choose **Build local Ludo**, review all three screen states and approve. In Code choose Automatic and generate missing files. Run static checks and the isolated flow test in Testing. Check the release and review it before downloading the site ZIP. Extract the files together and open index.html.

The local generator selects bounded behavior from the design. Ludo supports a fixed two to four people sharing a device, one to four pieces each, exact finishes, safe stars, captures, extra rolls and a three-sixes limit. It excludes bots, online play and blockades. The screen editor illustrates states only. The exported game applies the actual rules. Only the validated counts cross into the game test, alongside synthetic screen labels. Edited game files require separate testing. The unchecked source ZIP is not evidence of a working app.

Run CHROMIUM=/path/to/chromium node preview/game-test.mjs from the repository root with Playwright installed. This tests the generator directly, includes negative cases and plays deterministic matches through the isolated browser runner. No live backend or model is needed. A passing flow only covers the interactions tested. Natural language matching is limited and cannot verify arbitrary product requirements.

## Build a local app from rules and examples

In chat, enter “Build an app called Area. Ask for width and height. Infer area from examples. For 2,3 expect 6. For 3,5 expect 15. For 4,2 expect 8.” Choose **Build from examples · Local**. The same editor is under **Code → Build from rules and examples**. A separate button sends a request to the configured provider. The local build does not use that provider.

The compiler accepts a short title, numeric inputs, named outputs, initial state, individual button updates and examples. It sorts dependencies, rejects cycles and refuses unsupported expressions. A question mark fits a straight line for one input or selects a single matching arithmetic operation for two. Only explicitly recognized sentences work. It does not interpret arbitrary product descriptions.

A local text guide can define numeric values such as “rate = 5”. Matching names and source lines appear in the plan. A duplicate definition blocks compilation. Only used values are exported. Source text and test cases stay out of downloads. The editor is separate from project saves. New chat, clearing the draft, leaving the page or 15 minutes of inactivity clears this editor. An original brief typed in chat remains subject to the chat controls.

Testing replays the same examples through a fresh rules engine and detached form controls. A unique single-operator correction may be proposed. Applying it changes the reviewed draft only. Rebuilding uses the original text. Changing any input rule or reference invalidates export approval. Examples can miss bugs, so review the plan and try other inputs before downloading. State resets on reload.

To repeat the fictional benchmark with Playwright installed, set CHROMIUM to your browser executable and run node preview/logic-test.mjs and node preview/logic-ui-test.mjs. The five task descriptions and 20 evaluation cases were recorded separately from the structured build instructions. These are developer-authored scenarios, not independent customer trials. The web client never loads the evaluation file.

### Linked changes in local apps

A single button can change multiple numeric state fields. Every expression reads the same pre-click values. A refused condition or failed calculation leaves all stored fields unchanged. Reset restores the starting state. Reloading loses the session.

```
Seat desk
Inputs: seats
Start freeSeats = 10
Start booked = 0
On reserve if (seats > 0) * (seats <= freeSeats): freeSeats = freeSeats-seats, booked = booked+seats
Show available = freeSeats
Show taken = booked
Test 2 | reserve reserve(3) -> 5,5
Test 9 | reserve !reserve(2) -> 1,9
```

Comparisons return 0 or 1, so multiplying them requires both to pass. An override in parentheses supplies all inputs in order and persists for later clicks in the test. Prefix a click with ! to require refusal. Every conditional action needs tests of both outcomes. Automatic repair can suggest an operator edit in a field formula. Conditions stay unchanged.

### Planning before building

In Code, open Build from rules and examples and choose Plan app. Explicit formulas can be planned without tests. Inferred formulas require examples. Planning never enables export. The planner traces numeric inputs, button conditions and writes through dependent formulas and subsequent clicks. It identifies disconnected state and inputs, which must be fixed before export. It suggests tests for linked button pairs, including repeated clicks. Pair suggestions use the written examples and do not establish runtime reachability or correctness.

The local generator supports numeric calculations and session state. It recognizes some requests for online services and saved history and explains those limits. It does not design servers or persistent data stores. Build and test still requires examples, control replay and user review before download.

### Learn from an unfamiliar local guide

In Code → Build from rules and examples, paste plain text or import one UTF-8 .txt or .md guide up to 20,000 bytes. Find passages searches the local guide for significant words on the same line or its heading. It returns up to five matches, with line numbers. Prose is evidence for manual review. Missing names trigger a local search for possible passages and halt the build. No external lookup, model training or document upload is involved.

Example fictional guide

```text
# Beacon V2
overhead = 6
Formula frame = payload + overhead
Formula blocks = ceil(frame / 8)
```

App rules

```text
Packet planner
Use section Beacon V2
Inputs: payload
Show count = blocks
Test 2 -> 1
Test 3 -> 2
```

Use section selects one exact, case-sensitive heading up to the next Markdown heading of any level. Without it the entire guide is searched. Choose the intended version explicitly. A missing or repeated selected heading blocks compilation. Review the lines for referenced constants and formulas, then check the outputs against independent examples. Only used formulas and numeric values become app logic. Used names and values are visible in the exported file. The source document, headings, search terms and test cases are excluded.

Use explicit Formula declarations with the same numeric operations as app rules. The compiler follows up to 24 referenced formulas, rejects cyclic or ambiguous dependencies, and never runs supplied scripts. Automatic repair cannot edit guide formulas. Local search does not establish that a source is accurate or that its units match the task.

### Debugging links between generated files

Open Code → Review and repair → Check requirements. For a generated screen project, AKAI compares static page IDs, controller lookups, generated status selectors and the decision function shared by app.js and rules.js. Findings point to a file and line. Unmatched custom lookups may refer to dynamic elements and require review. Duplicate page IDs stop automatic link proposals.

Preview link fixes shows the proposed source for one file. Recognized identifier changes are grouped within that file. Review and accept it, recheck the remaining files and run the interaction test. Undo is available for the last applied proposal until the next edit. Local checks do not execute drafts or send their contents to a service.

The checks rely on specific generated lines, literal lookups and simple decision functions. They cannot prove arbitrary CSS selectors, dynamic IDs or custom code correct. Race projects retain their own checks. The browser regression uses only a fixed fictional library and intercepts its four file requests locally.

### Evaluation and limitations

Code → Draft a standalone Python or JavaScript function → Load evaluation prompt prepares one of three public JavaScript tasks. Loading sends nothing. Review the exact prompt and recipient. Each draft request needs separate consent. For an unchanged evaluation prompt, the local worker checks the original response against ten cases omitted from the request. The score ignores suggested repairs. Unsupported syntax or an unavailable response gets no score. Repeated attempts are separate trials. Record failed or unsupported attempts too. The task description and tests are public, so this measures behavior on a known suite, not blind generalization. The recorded route is the requested model.

For the separate offline application benchmark, run from the repository root with Playwright and Chromium installed.

```sh
CHROMIUM=/path/to/chromium AKAI_EVAL_REPORT=report.json node preview/independent-test.mjs
CHROMIUM=/path/to/chromium node preview/evaluation-ui-test.mjs
```

The first command supplies only fictional briefs and optional guides to a fresh local compiler. It checks the exported controls against four additional cases per task. Unbuilt tasks receive zero credit. The initial result was 6 of 8 tasks and 24 of 32 checks. Square-area inference and text cleanup were unsupported. A passing regression run means the baseline was maintained. The second command uses mocked model responses to test scoring, including an intentionally wrong numeric guard. Neither command measures live model quality or sends prompts to a provider.

### Quadratic and text rules

The same eight-task offline evaluation now passes 32 of 32 checks, up from 24. These are known regression cases. They do not measure a live model or new tasks independently.

For a numeric output marked with ?, AKAI tries a one-input linear rule first. If that fails, at least four distinct input values are required for a quadratic. Three separated points determine the candidate and the exported arithmetic engine checks every supplied example with numeric tolerance. Review the inferred rule and try other inputs. Finitely many examples cannot determine the intended formula uniquely.

For a single text input use one explicit pipeline with up to four operations and two to 24 distinct test inputs. For example

```
Badge
Inputs: name
Text label = name | collapse | uppercase
Test " Ana    Lee " -> "ANA LEE"
Test " Jo " -> "JO"
```

Text supports trim, collapse, uppercase and lowercase, with JavaScript default Unicode casing. Collapse also trims surrounding whitespace. The input is limited to one line of 512 UTF-16 code units. Quoted examples use JSON strings, including empty strings. Comparisons are exact. The pipeline is separate from numeric rules, actions and guide formulas.

### Local Ludo turn display

The current player is highlighted above the controls. The die and last-roll message identify the previous roll even after the turn passes. Occupied safe squares keep their star and the piece label identifies the safe position. A new game clears the previous roll. The local rules, player limits and exact finish remain unchanged.

## Project-aware chat

Open **Project status** in Chat to see the current roadmap, six planning documents, design approvals, file and interaction checks, privacy findings, tasks and delivery progress. **Ask locally** matches common questions such as “What is left?” and “How is the database planned?” to this state and excerpts from the active project. It uses the work loaded in this tab. A restored document cannot prove that code ran or a database was deployed.

Use the suggested next action or choose **Prepare research** to plan tasks from the brief and review the relevant guides. The guided workflow keeps its existing approval steps. The database shortcut opens the schema draft. File checks lead to diagnostics, function checks open the local probe, and interaction tests run eligible builds in the sandbox. Review results again after edits.

**Find** filters chat messages. Copy works per message. Local answers stay outside model history. For a model request, optionally include progress or prepare an editable excerpt of up to 3,000 characters. Inspect the full outgoing text and remove sensitive information before approving. Changing the brief clears prepared context. New chat clears local references.

## Connections

Use only material you have permission to reuse. Never enter credentials. Imports are read-only and limited to 250,000 bytes per file.

* **GitHub** accepts a public repository URL or owner/repository and an optional revision. Browsing sends the repository and revision to GitHub without AKAI credentials. Select one of up to 200 eligible files, then load it. For private work, select a local CSS, HTML, JSX, TSX or Vue file instead.
* **Figma** reads frame names from a local file JSON export. With GitHub or Figma, review the extracted labels and colours before applying a design draft. AKAI uses supported screen layouts and accents. It does not run imported code or reproduce a complete component tree. Applying changes requires a fresh design review. Disconnecting removes the reference but leaves applied edits in the draft.
* **Supabase** reads table names from a local schema SQL export for comparison in Documents.
* **Cloudflare** reads Wrangler JSON configuration keys. **AWS** reads CloudFormation JSON resource types. Review them in Delivery.

The dashboard links open separately. These imports grant no account access and perform no migrations, pushes or deployments.

Run `node preview/project-chat-test.mjs` and `node preview/interface-test.mjs` from the repository root with Playwright and CHROMIUM set to a Chromium executable. The tests use fictional projects and simulated services.

### Find my public GitHub repositories

After invitation verification, open Chat → Connections → GitHub. **List my public repositories** requests a page of 30 public repositories owned by the signed-in account, ordered by update time. Selecting a repository only fills the input. Review the branch or commit before scanning. The scan counts file names, including possible tests and SQL files, even in projects with no importable UI. A partial tree cannot provide complete counts. UI and JS/TS categories overlap.

The picker uses the GitHub provider token returned with sign-in, held in memory and sent only to GitHub's fixed repository list endpoint. Sign-in scopes are unchanged. Disconnect clears the list and selected reference. It does not revoke the GitHub sign-in. Page exit or sign-out discards the in-memory provider token. If the token is missing or expires, enter a public repository URL directly. Tree and file reads remain anonymous. No private access, repository writes or automatic model requests are included.

The project chat test simulates the provider response and checks filtering, pagination, missing or expired authorization, disconnect, anonymous reads, and analysis of a partial tree. It never authenticates a real account.

### Review source and dependencies

In Connections → GitHub, review a public repository and expand **Review source and dependencies**. Filter the file list, select up to 16 files across filters, then choose **Analyze selected files**. The first 80 matches are displayed. Each file is limited to 250,000 bytes. Only checked blobs are fetched for analysis, using their tree hashes. A referenced file can appear in the report from its path alone.

Include the nearest package.json alongside JS files to compare package imports with declarations. Acorn parses supported JavaScript without executing it. Selected syntax that does not parse, including many TypeScript and JSX files, gets line-based import hints only. Rust module links, placeholder markers and simple Cargo.toml sections are estimates. Aliases, generated files, conditional builds, workspaces and partial trees can all affect the results. Confirm suggestions before changing code. No tests or dependency installation run in the selected repository.

Ask locally about repository dependencies in Project status. Results include paths, package names and brief observations. The output is capped at 6,000 characters and individual lists are shortened. Changing the selection clears the analysis. Review any excerpt before explicitly sharing it. Local answers may remain in chat until cleared.

### Review corrections locally

After analysis, inspect **Suggested corrections**. AKAI offers up to 50 narrow suggestions per scan of parsed JavaScript. It can match the case of an unambiguous relative import on a complete tree, lowercase known typeof result names, and correct .lenght on literal arrays and strings. Review intent, especially for custom module resolution. Untested behavior, missing dependencies and unfinished functions still need investigation.

Each suggestion shows the file, line, original token and replacement with surrounding text. Approval applies to that edit alone. Applying reparses the changed source and refreshes the static review. Undo reverses the last edit. No imported code executes. A valid parse does not establish runtime correctness.

Selected file bodies remain in tab memory for editing. Download each changed file as plain text before switching repositories, changing selection, analyzing again or leaving the page. The download contains the complete edited file with a .txt suffix. No changes are written to GitHub. Local chat answers may retain earlier summaries until cleared.

Run node preview/source-fixes-test.mjs for rule checks and node preview/project-chat-test.mjs for mobile and desktop approval, undo and download tests.

### Check a correction before approval

The comparison shows how many local examples match the stated expectation before and after a suggested change. For typeof checks, confirm the assumed type and comparison operator. Nine built-in values include null. Length checks use a synthetic value matching the parsed literal size plus three boundary examples. A spread with runtime-dependent length blocks approval. Import checks only verify the target path against the scanned file listing.

AKAI checks the selected suggestion again before applying it, parses the edited file and refreshes the review. The latest five applied checks remain visible until undone or cleared with the review. The checks never run repository code, load modules or establish whole-app behavior.

### End-to-end flow checks

Open Testing → Run flow test for a supported generated project. Standard form and list flows replay with the last list choice and distinct 200-character field values. Success screens must show the submitted values in order. The runner then goes back through the route, checks field restoration and confirms the history ends. Library flows use a simulated store to check a saved checkout, return after reopening, and recovery when writing fails. Local Ludo tests include a full match and restart.

The release check compares the exact ordered steps with the approved design. Missing, extra, duplicated or reordered checks invalidate the result. A failed step provides a debugging hint. Review any proposed rule change before accepting it. Editing the project invalidates the previous test.

Run node preview/flow-browser-test.mjs with CHROMIUM set to a Chromium binary. Fictional browser fixtures cover normal flows and injected failures in summaries, history, persistence and fallback. This verifies the bundled generator and supported decisions with synthetic data. It does not execute imported repositories or verify real storage services, styling, custom scripts or external integrations.

### Local function checks for public repositories

In Connections → GitHub, analyze selected files and choose a named, top-level JavaScript function with one plain parameter. Up to 100 declarations of at most 12,000 characters are listed. Enter 1–32 fictional cases and select **Check cases**. For a function that doubles a number, try the following input.

```json
[{"input":2,"expected":4},{"input":0,"expected":0},{"input":-3,"expected":-6}]
```

A disposable worker interprets a restricted set of expressions, array filters and counting loops. The module is never loaded natively. Single-function mode excludes outside dependencies. Linked mode supports selected local functions only. Arbitrary calls, classes and asynchronous functions are unsupported. The worker uses built-in Array and Number semantics. A result covers only the interpreted function and supplied cases. The app and its imports remain unverified.

An applied edit clears stale results. Check again to compare original and local outputs per case. A regression means a previously passing case failed, even when totals match. Changing functions clears examples. The input and results stay outside chat context and project saves.

### Remaining work for the application builder

This checklist groups open capabilities. It is not a schedule or an estimate of hours.

- [ ] Run an imported multi-file application in isolation and verify its real build, entry points and tests.
- [ ] Diagnose and repair failures across files, then rerun the affected tests and check for regressions.
- [ ] Verify scoped access and revocation with live accounts. Five local account snapshot paths have fictional test coverage.
- [ ] Verify a complete approved database and deployment workflow, including recovery from a failed release.
- [ ] Evaluate the full coordinator workflow on unfamiliar fictional briefs with a live free model when authorized. Keep offline results separate.


### Check a function across files

Select the entry module and its local dependencies together in Connections → GitHub. Analyze up to 16 selected files, enable **Follow imports in selected files**, choose the entry function and check fictional examples. After an approved change to a helper, check again to compare original and edited outcomes. If the original could not be resolved, AKAI reports that comparison is unavailable.

The local worker resolves named, aliased and default imports of named functions in relative .js and .mjs files. Extensionless paths and index files must have a unique match in the selection. The function list in the result describes linked definitions. A conditional branch may skip some definitions for a given input. The interpreter supports the same one-argument expression subset as the single-function check. A call budget and a worker timeout limit each run.

Missing modules, ambiguous paths, cycles, package imports, unsupported exports and top-level application logic block linked checks. No packages are installed. This is progress on the first checklist item. Full builds, framework startup and repository-native test suites remain unverified.

Run node preview/module-test.mjs for three-file linking and failure cases. The project chat browser suite checks cross-file corrections, undo, privacy and selection changes at both screen widths.

### Review existing GitHub Actions results

Open Connections → GitHub, review a public repository, then select **Check public runs**. AKAI resolves the revision once and reads that commit's tree. It checks the repository identity and commit on returned workflow runs. Choose a run and **Show jobs and steps** to inspect its selected attempt. Run the repository review again to follow a moving branch. Checking runs refreshes the existing snapshot.

These are anonymous read-only GitHub API requests. AKAI never starts workflows or retrieves logs. Job names and step labels stay in the viewer. Ask locally about build status to see counts. No matching runs, rate limits, inaccessible details and incomplete results cannot establish a passing test. The viewer shows at most 30 runs, 50 jobs per attempt and 25 steps per job, with a 12,000-character detail limit. Use the GitHub link for full results.

A workflow result describes the remote commit. Review its steps to establish whether a build, tests or deployment actually ran. Local edits are separate. Arbitrary project builds and framework startup inside AKAI remain open on the checklist.

### Offline build, entry and native Deno tests

For trusted, reviewed, dependency-free .js, .mjs and .ts modules, choose the entry and test files in the existing public repository analysis. Expand **Build and run tests offline**. Select an entry that exits on its own, export the selected code and download akai-runner.mjs. The JSON includes any approved local edits. Put the two downloads alone in a new, empty folder outside any repository. Use Node.js 22+ with npm. Set up the three pinned tools once with internet access.

```sh
npm init -y
npm install --ignore-scripts --no-audit --no-fund esbuild@0.28.2 deno@2.9.10 typescript@5.9.3
node akai-runner.mjs --run AKAI-project.json
```

Subsequent runs need just the last command. Choose the correct input name if the browser renamed it. Only run the official runner with reviewed snapshots. The runner is a local Node process. The generated bundles run in separate Deno processes with restricted permissions, empty temporary working storage and a 15-second limit each. This is not OS isolation. Do not run untrusted projects on a personal machine.

A successful bundle means the static imports resolved and esbuild transpiled the selection. The runner separately checks selected TypeScript with strict compiler options, standard ES2022 and DOM declarations, and a small subset of Deno types. It ignores repository configuration. A type failure makes the runner exit unsuccessfully even if runtime tests pass. JavaScript-only selections skip this check. Startup means the entry process exited successfully. Deno.test files such as math.test.ts or math_test.js run separately from the startup check. Missing, skipped and failed tests cannot produce an all-pass result. The runner does not install project dependencies or run package scripts. Servers, browser UI and external services need other verification. The runner was exercised on Linux x64 with fictional fixtures.

Import the AKAI-result JSON into the same selection. The browser compares a digest of the exact export, including the commit, selected files and entry. The report is user-supplied and unauthenticated. It cannot authorize delivery. No source, console logs or test names are embedded in the result. Changing the entry, files or edits clears the result.

For maintainers, set AKAI_TOOLS to a dedicated tools folder initialized as above and run node preview/offline-build-test.mjs. Keep the tools directory separate from projects. The suite copies the runner there and tests fictional snapshots.

### Diagnose a failing linked case

Enable **Follow imports in selected files**. Include at least two distinct inputs with a passing control and a failure. Check cases to see which interpreted functions each of the first three failures reached. For example, a function that should accept 10 or higher can be checked with 9, 10 and 11. Confirm your expected results against the requirements.

AKAI tries single changes in memory, including swapping strict and inclusive comparisons against numeric literals in reached functions. The search can also swap addition and subtraction of a numeric literal. If simpler edits fail, AKAI checks groups of two or three edits in distinct files. A group needs at least as many failures as changes and an additional passing control with distinct inputs. More than 40 combinations at a group size stops the search. Review, apply or undo the entire group together. Linked approval requires one candidate to fix every failure without breaking any passing example. Multiple matching edits, incomplete searches above 20 candidates and unverified results block linked approval. The local preview shows the affected file and changed cases. Editing examples or switching functions invalidates the evidence. Applying and undoing a linked edit reruns the examples. The browser never writes to the repository.

These are checks against the chosen function and examples. Other callers, untested inputs and the full application still need independent testing. Single-function mode and standalone static suggestions do not establish linked regression coverage.

### Read-only account snapshots

In Chat → Connections, select the provider and expand **Read from my account locally**. Download akai-connect.mjs into a trusted folder outside any repository. Inspect the helper, use Node.js 22+ and configure only the necessary credential in the current process environment. Never put tokens in the command, project, chat or browser. Use a restricted, short-lived credential. Run the matching command with your own target.

| Command | Local access required | Snapshot |
| --- | --- | --- |
| node akai-connect.mjs GitHub OWNER/REPO | GITHUB_TOKEN with public metadata read | Primary language and archived state of a public repo |
| node akai-connect.mjs Figma FILE_KEY | FIGMA_TOKEN with file_content:read | Up to eight compatible top-level frame labels for a design draft |
| node akai-connect.mjs Supabase PROJECT_REF | SUPABASE_ACCESS_TOKEN with project read | Region and status, no table data |
| node akai-connect.mjs Cloudflare ACCOUNT_ID PAGES_PROJECT | CLOUDFLARE_API_TOKEN with Pages read | Latest deployment environment and stage status |
| node akai-connect.mjs AWS REGION STACK_NAME | Trusted AWS CLI v2 profile with cloudformation:ListStackResources | Up to eight standard resource types |

The local command contacts the chosen service. Use it only within your existing permissions and free usage limits. HTTP reads stop at 4 MB. Large designs or unsupported labels may need manual file import. Check the JSON for sensitive labels, then select it in the same panel and confirm the displayed summary. The summary can be included in manually prepared project context. Treat it as an unverified point-in-time reference. Refresh by running the helper again. Disconnect removes the reference from the session. It cannot erase applied designs, prepared excerpts or local downloads. Delete the JSON, clear the environment variable and revoke the token or session in the provider's security settings when finished.

Offline coverage uses node preview/connector-test.mjs and node preview/project-chat-test.mjs. Live credentials, revocation and account permissions remain unverified.


### Local checks before live use

* **Delivery → Rehearse a database change locally** provides akai-database.mjs and a JSON plan. Use a dedicated directory with Node.js 22+ and @electric-sql/pglite@0.3.14. Run node akai-database.mjs plan.json. A fresh PostgreSQL database exercises a failing transaction, forward migration and reversal for added columns on one table. Only synthetic rows are used. This cannot verify production permissions, backups or restoration of new data. For tests set AKAI_TOOLS to a directory with the pinned package and run node preview/database-test.mjs from the source root.
* **Connections → GitHub → Forget GitHub list access** discards this tab's repository-list token. Disconnect removes imported references separately. Provider-side grants remain until revoked with the provider.
* **Coding → Evaluate a JavaScript draft** retains first attempts for the selected route until the draft is cleared or a different route is evaluated. A total requires three scored responses. Repeating a task leaves its first score intact. The offline evaluation suite uses simulated replies. Its scores do not measure live model quality.


### Offline React browser builds

In GitHub source review, select up to 16 files including a default-exported .jsx or .tsx component, its local modules, styles and Deno tests. Use a component that renders without props. Choose that component as the entry. The selection is the only project input. This mode supports React, React DOM, automatic JSX, TypeScript and local CSS. Framework servers, custom plugins, assets loaded by URL and arbitrary packages are outside this runner.

Install the three base tools from the offline section and add these packages in that same dedicated tools folder. Review all sources first.

```sh
npm install --ignore-scripts --no-audit --no-fund react@19.2.3 react-dom@19.2.3 @types/react@19.2.7 @types/react-dom@19.2.3
node akai-runner.mjs --site AKAI-project.json
```

The runner builds a browser bundle, checks a nonempty server render in Deno, then runs the selected tests. Only passing checks produce a new AKAI-site folder with --site. Using --run discards the temporary build. Browser behavior requires separate verification. Opening exported files runs the selected code in your browser. Use only reviewed, trusted apps. For maintainers, preview/react-build-test.mjs uses AKAI_TOOLS and CHROMIUM to test a fictional component and blocked builds.

### Signed-in free model check

In Coding, expand the standalone function panel and **Run all three fictional tasks**. Inspect the displayed prompts and confirm once. The batch uses only the default free Nemotron route. Each prompt is sent once, with no private project context. An unavailable response stops the run. Stop prevents subsequent sends and cannot retract a request already sent. The batch button is single-use per loaded page. Results measure the three small functions only. A mocked run cannot measure live model quality.

### Offline Vue browser builds

Select a .vue entry, its nested components, local JavaScript, CSS imports and Deno tests. Each single-file component needs a local template. An optional JavaScript script setup block can import other components and CSS. Use separate CSS files. This mode excludes TypeScript, inline style blocks, external template sources, custom preprocessors and project plugins.

After installing the base runner tools, add Vue in the same dedicated folder.

```sh
npm install --ignore-scripts --no-audit --no-fund vue@3.5.22 @vue/compiler-sfc@3.5.22
node akai-runner.mjs --site AKAI-project.json
```

A successful launch means Vue rendered a component on the server locally. Verify interactions in a browser separately. The site stays local. For maintainers, set AKAI_TOOLS and CHROMIUM and run node preview/vue-build-test.mjs to exercise a fictional nested counter, its styles and failure cases at two screen widths.

### Free routing and provider approval

Open **Model prices, keys and quota** and select a workspace. **Browse free routes without a model key** uses the invited session and public OpenRouter metadata. It sends no project text or inference credentials to the model catalog. It checks up to six candidates, prioritizing Nemotron and GLM-5.3 Free when listed. These are price and capability checks only.

**Check prices and free quota** also checks the workspace key and shared request guard. A listed route with a provider tag can be selected for the current tab. That selection clears previous approval. Each send rechecks the catalog and endpoint prices, and restricts OpenRouter to the selected provider. If a provider disappears, check the routes again and explicitly choose another. There is no automatic retry. The default Nemotron route and models without a tag use OpenRouter's initial provider choice with fallback disabled. GLM-5.3 Free uses low reasoning effort.

A failed key check reports rejected credentials, access denial, rate limiting, stale metadata, missing quota information or a connection issue separately. An upstream account error does not terminate the AKAI login. Keep keys in server secrets. The live catalog is informational and cannot override the account or cost checks.

### Independent catalog checks and optional LangGraph review

Model prices, keys and quota offers a local Node 22+ helper for Groq and Cloudflare. Run node akai-providers.mjs groq with GROQ_API_KEY or node akai-providers.mjs cloudflare with CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. Each call reads only the chosen catalog. The helper displays matching GPT-OSS names without saving credentials or project content. Neither listing establishes a free billing tier, so no inference is enabled by these checks.

After installing the base runner and your React or Vue dependencies, install @langchain/langgraph@1.8.2 @langchain/core@1.5.7 zod@4.6.7 in the same tools directory with npm install --ignore-scripts --no-audit --no-fund. Run node akai-runner.mjs --review AKAI-project.json. A local graph coordinates compilation, verification, approval and saving. Its in-memory checkpoint holds progress flags. Enter SAVE only after review. Cancelling retains the test report without creating a site. Edited input requires a new build. Closing the process discards the checkpoint. This mode does not deploy a site or call a model. Other runner modes remain available without LangGraph.

Use AKAI_TOOLS with the above dependencies and run node preview/provider-graph-test.mjs to exercise the provider fixtures and the local approval workflow.
