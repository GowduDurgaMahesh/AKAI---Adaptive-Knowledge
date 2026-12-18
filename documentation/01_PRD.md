# AKAI — Adaptive Knowledge AI

**Document 01 of 06 · Product Requirements Document · Draft 1.0 · 16 December 2026**

*Take a software idea from first discussion to a verified release, with a record you can use to change it later.*

| Product decision | First release |
| --- | --- |
| Audience | Owner and invited collaborators |
| Access | Browser on mobile or desktop, through a stable external website linked from GitHub |
| Scope | All six workspaces, connected in one development workflow |
| Cost | ₹0 mandatory service spend, including inference, hosting, testing and deployment |
| Authority | This PRD defines product behaviour. Technical choices belong in Document 02. |

## 1. Problem and value

A solo developer may have a product idea, a low-memory laptop and a limited connection. Moving between AI chats, design tools, code editors and hosting dashboards forces the developer to repeat decisions. A convincing demo can hide disconnected screens, unsaved data and untested features.

AKAI carries each requirement through design, code, tests and release. The user can see what changed, what actually ran, what is blocked and what decision is needed. AKAI retrieves relevant information for each stage and leaves a compact record for the next update.

### Target users

**Primary user — project owner.** A student or independent developer wants to ship working software without paying for inference or running a large model locally. They need to review progress on a phone, inspect individual files on a laptop and control publication.

**Secondary user — invited collaborator.** A teammate contributes to assigned projects. They need the current requirements, evidence and next action without access to unrelated projects, owner credentials or unassigned permissions.

## 2. What a successful project looks like

A user asks for an inventory website. AKAI asks whether multiple people share stock because that changes access and storage. It researches comparable products, proposes a feasible free approach, and produces six consistent documents. The developer can then review the design, inspect file changes and see a test that adds an item and checks that it survives a page reload.

If that check fails, AKAI reopens the implementation task. If the check passes, AKAI records the evidence, completes the privacy review and requests approval to publish a specific revision. After publication it checks the live result. A later request for shared stock starts with the saved decisions and current repository, then reopens the affected requirements and tests.

## 3. Must-have capabilities

| ID | Workspace | Required behaviour and evidence |
| --- | --- | --- |
| W1 | Coordination | Restate the goal, separate facts from assumptions, research alternatives, compare feasibility and costs, resolve material questions and maintain the plan. Show sources, dates and unresolved gaps. |
| W2 | Design | Support direct UI implementation and editable Figma work when connected. Cover navigation, accessibility, responsive layouts and empty, loading and error states. Deliver inspectable screens or a working design link. |
| W3 | Development | In manual mode deliver complete changed files with paths and instructions. In automatic mode edit an authorised working branch and show diffs. Include database and authentication work when required. Run basic checks before handoff and identify anything that could not run. |
| W4 | Testing | Run applicable unit, integration and user-journey checks in isolation. Attach outcomes to the tested revision. Return failures to development and rerun affected checks after fixes. |
| W5 | Security and privacy | Review permissions, data sharing, sensitive information and dependencies. Record risks, changes and outstanding concerns. Block release for unresolved critical issues. |
| W6 | Deployment and publishing | Prepare a reproducible build and rollback instructions. Show target, revision, visibility and cost before approval. Verify the deployed version and critical journey before calling it live. |

All six must operate in the first release. An empty workspace, simulated output or a prepared deployment command cannot count as completed work.

### Shared requirements

- **R1 — Access.** Place a Launch AKAI link in the GitHub README and repository website field. Both open the same externally hosted site. The link grants no permissions. Require sign-in and a valid invitation for collaborators. Permit direct visits to the same URL. Keep repository access separate from application membership.
- **R2 — Project control.** The owner invites and revokes collaborators, assigns projects and controls sensitive actions. Enforce project permissions for every view, file, task and API request. Revocation ends access even through saved links.
- **R3 — Knowledge.** Identify topics before fetching material. Prefer version-matched official references. Record origin, retrieval date, relevance and contradictions. Label unsupported AI suggestions. Allow corrections and show remaining gaps. Treat retrieved material as reference data. It cannot authorise actions.
- **R4 — Credentials.** Support a multi-model gateway key, a primary provider with eligible backups and a separate AKAI administrative key. Allow one dedicated provider credential per workspace. Show which credential source is active without revealing its value. Never expose provider credentials in frontend bundles, generated files, logs or documents.
- **R5 — External applications.** Authorised owners can issue, restrict, expire and revoke AKAI keys for internet clients. Scope each key by project, action and quota. Show usage and denial reasons. External clients inherit the same workflow and approval checks as the web app. They cannot approve their own requests.
- **R6 — Connections.** Support APIs, OAuth, MCP and optional local connectors. Provide connection instructions, requested permissions, a connection test and disconnect controls. GitHub and Figma are priority integrations. Normal use requires no installation or active local computer.
- **R7 — Ethical conduct.** Explain recommendations using evidence, state uncertainty, flag unsupported assumptions about users and check comparable cases for unfair treatment. Minimise data shared with providers. Record significant actions and allow users to correct errors.
- **R8 — Recovery.** Save progress at stage boundaries and before external actions. After a disconnect, check whether the last action succeeded before retrying. Never create duplicate releases or commits merely because the browser lost its connection.

## 4. Required workflow for every software project

AKAI follows this process when developing itself and when building projects for users. The coordinator enforces it across chat, automatic mode and external API requests.

1. **Understand and research.** Explain the idea in plain language. Compare existing products, overlap and opportunities. Show technical feasibility, free options, limitations and a preliminary roadmap. Ask only questions that materially change the plan.
2. **Write the six documents in order.** Research can inform the PRD. Product design, implementation and database changes wait until the documents are consistent. Record decisions, assumptions and unresolved issues separately.
3. **Validate readiness.** Each must-have has an identifier, an owner workspace and a verifiable completion condition. Every document covers the same scope and revision. Explain any inapplicable section. Block affected work on unresolved contradictions and show the exact decision needed.
4. **Acquire and apply knowledge.** Gather detailed references for the current task. Retrieve relevant sections as work proceeds. A successful lookup is evidence of collection, not proof of competence or model training.
5. **Build and verify.** Work through dependent tasks, recording outputs, checks and failures. Send failed work back for correction. Distinguish passed, failed, blocked and untested outcomes.
6. **Release and consolidate.** Request approval for publication, verify the live result and update project memory. If release is blocked, preserve the working revision and explain what remains.

| Order | Required file | Minimum contents |
| --- | --- | --- |
| 01 | `01_PRD.md` | Problem, audience, value, scope, stories and success measures |
| 02 | `02_TRD.md` | One inventory of languages, libraries, platforms, tools and services with purpose, version, cost, limits, connection steps, environment variable names and fallbacks |
| 03 | `03_APP_FLOW.md` | Routes, entry points, journeys, redirects, overlays, permissions and recovery states |
| 04 | `04_UI_UX_BRIEF.md` | Visual system, interaction patterns, accessibility and responsive behaviour |
| 05 | `05_BACKEND_SCHEMA.md` | Data types, relationships, indexes, authentication, permissions, storage and sensitive fields |
| 06 | `06_IMPLEMENTATION_PLAN.md` | Ordered phases, dependencies, requirement IDs, checks and completion criteria |

**Change rule.** If a requirement changes, identify dependent documents, designs, files and tests. Mark affected results stale, update the documents and repeat the relevant checks. Continue independent work where safe. Routine document updates do not require six separate approvals.

**Memory rule.** Keep the six specifications and source files under version control. Maintain one additional experience record, `PROJECT_KNOWLEDGE.md`, covering actual decisions, verified results, known issues, source references, release revision and next steps. Reopen from that record and the current repository. Remove only temporary working material after verifying the saved record. Disclose any external retention that AKAI cannot control.

## 5. Autonomy, cost and failure handling

| Situation | Required response |
| --- | --- |
| Routine work within granted scope | Proceed with public research, drafting, isolated tests and reversible changes in automatic mode. Manual mode leaves repository files unchanged. |
| Important or destructive action | Pause before deletion of user data, overwriting work, expanding access, sharing private data with a new provider, production changes or publication. Show impact, target, revision and recovery options. A changed action needs fresh approval. |
| Approval denied | Preserve work, record the decision and continue independent tasks. Do not retry the denied action automatically. |
| Free capacity unavailable | Check permitted free alternatives and a lower-resource implementation. Never silently reduce required scope. Pause and report the gap if neither works. |
| Cost unknown or billing required | Exclude the service. No paid fallback, automatic purchase, mandatory payment card or dependence on expiring trial credit. |
| No AI or execution service available | Keep documents and prior results accessible while hosting is available. Mark dependent tasks blocked. Never substitute a template or prediction for an executed result. |

## 6. Acceptance stories

| As a user… | I want to… | So that… | Acceptance check |
| --- | --- | --- | --- |
| Owner | Open AKAI from GitHub | I can work on either device | Both links reach sign-in on mobile and desktop. An uninvited account cannot enter. |
| Project creator | Correct AKAI’s interpretation | I can prevent unwanted features | A correction updates affected documents and blocks stale work. |
| Developer | Choose how code is delivered | I can inspect changes before using them | Manual mode produces complete files without writes. Automatic mode shows the actual branch diff. |
| Collaborator | Resume an interrupted task | I avoid repeating expensive work | Refreshing restores the last checkpoint without duplicating a completed action. |
| Owner | Control publication | I know what goes live | Declining prevents publication. Approval applies only to the reviewed revision and destination. |
| Integrator | Use a limited AKAI key | My app can submit authorised tasks | An allowed task succeeds. Out-of-scope requests and revoked keys are denied. |
| Returning developer | Update a completed project | I can continue without repeating the original discussion | AKAI detects changes since the recorded revision and identifies the relevant decisions and tests. |

## 7. Proposed release measures

These are acceptance targets for the first release. No results have been measured yet.

| Measure | Pass condition |
| --- | --- |
| Complete workflow | Two reference projects, a static portfolio and an authenticated inventory app, each produce evidence from all six workspaces and a verified approved release. Exercise both development modes and both design routes across the pair. |
| Requirements coverage | Every must-have maps to a check. All required checks pass on the release revision. No unresolved critical issue remains. |
| Workflow enforcement | Every test with a missing or contradictory required document blocks affected implementation, including API submissions. |
| Access and consent | All tested uninvited, revoked and cross-project requests are denied. No tested sensitive action runs without matching approval. |
| Cost and recovery | Both reference builds incur ₹0 in mandatory service charges. Simulated quota exhaustion and connection loss produce no paid calls or duplicated external actions. |
| Usability and continuity | Owner and invited tester each complete their assigned browser journey on mobile and desktop. One follow-up change succeeds after temporary knowledge is cleared. |

## 8. Priorities beyond launch

**Nice to have.** Reusable project templates, side-by-side provider comparisons, multilingual assistance and richer project analytics.

**Outside the first release.** Public self-registration, general-purpose work outside software development, mandatory desktop installation, fully offline operation, model fine-tuning, unrestricted command execution and guaranteed unlimited cloud capacity.

**Decisions for the TRD.** Verify free hosting, provider terms, project isolation, an execution environment suitable for generated code, editable Figma access and release rollback. Identify any requirement that lacks a viable ₹0 implementation before committing to the stack. A blocked capability remains visible in scope until the owner decides otherwise.
