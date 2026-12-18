# App Flow & User Journey Map

AKAI • Adaptive Knowledge AI | Draft 1.0 | 16 December 2026

This document maps the first release from the GitHub launch link to a verified live project. It follows 01_PRD.md and 02_TRD.md. Route names and navigation controls are proposed design decisions. The journeys are acceptance scenarios.

### The main journey

01. **Enter AKAI** — Open the site from GitHub or a direct link. Authenticate and check membership before showing project data.

02. **Define the project** — Describe the idea, review comparable products and correct assumptions. The coordinator drafts six documents.

03. **Check readiness** — Resolve contradictions and collect technical evidence. Block only the work affected by a missing decision.

04. **Design and build** — Choose direct design or Figma, then manual file delivery or automatic branch edits. Keep the revision visible.

05. **Verify and release** — Test the revision, review privacy and security, obtain publication approval and verify the live result.

06. **Return and update** — Read project memory, compare the current repository and reopen the documents and checks affected by a change.

### Navigation across devices

Desktop uses a sidebar for Projects, Approvals, Activity and Settings. Inside a project, a second list opens Overview, Workspaces, Documents, Knowledge and Memory. The header shows project, revision, status and the next available action.

Mobile uses Projects, Work, Approvals and More. Work opens the last authorised project or a picker. More contains Activity and Settings. A project menu exposes the same destinations as desktop. Switching layouts retains the current route and task.

## Entry, invitations and permissions

Both GitHub links and a direct visit use the same external website. A repository link can be shared, but it grants no application access. There is no public registration screen.

### Entry routes

|Screen or route|Action and destination|
| --- | --- |
|Home /|Check session without rendering private content. Open /login if signed out, /projects if active, or /access if membership is missing.|
|Invitation /invite/:token|Validate the one-time invitation. Retain the invite intent through sign-in and remove the token from the visible URL. Opening the link alone never consumes it.|
|Sign-in /login|Continue with GitHub opens OAuth. Cancel returns here with Retry. Switch account restarts sign-in. Do not request repository write access during login.|
|Return /auth/callback|Check identity and membership. A valid invite opens the acceptance screen. Otherwise restore the authorised internal destination or open Projects.|
|Accept /invite/accept|Show inviter, intended identity and assigned access. Accept binds the verified account once. Continue to the assigned project or picker. Decline returns to /access.|
|Access /access|Wrong account offers Switch account. Expired, reused or revoked links explain how to obtain a fresh invitation. Show no project content.|

### Owner and collaborator paths

The preconfigured owner enters Projects. On first visit, show Create project and Invite collaborator. The first person to sign in never becomes owner automatically.

An invited collaborator sees only assigned projects. A collaborator with no assignments sees “No projects assigned” and a contact-owner hint. If access is withdrawn, clear protected content, stop further reads and return to Projects or Access.

Sign out clears the session and returns to /login. Back must recheck membership. A missing or inaccessible project gets a neutral “Project unavailable” screen with Back to projects.

## Project intake and coordination

In the following tables, P stands for /projects/:projectId. Replace it with the active project path. W1 is the coordinator. The coordinator remains available throughout the project without resetting other workspaces.

### Project routes

|Screen or route|Primary interaction and result|
| --- | --- |
|Projects /projects|Search or filter permitted projects. Open a card for Overview. Resume opens its last task. New project appears only with creation permission. Clear filters restores the list.|
|Create /projects/new|Enter name, goal and constraints. Select delivery preference. Create saves once and opens P/chat with the brief. Cancel returns to Projects. Show inline errors beside missing fields.|
|Overview P|Show current stage, revision, blockers and recent results. Continue opens the exact pending action. Workspaces opens P/workspaces. Project settings opens P/settings.|
|Coordinator P/chat|Send creates a task and shows its ID. Edit brief opens the current requirements. Ask a question keeps the task in place. View analysis opens P/research.|
|Research P/research|Compare similar products, source dates, feasibility, free options and constraints. Correct an assumption or answer a material question. Save returns to the task with changes marked.|
|Task P/tasks/:taskId|Show timeline, stage, outstanding questions and evidence. Pause checkpoints at a safe boundary. Resume rechecks access and budget. Cancel asks before ending unfinished work.|
|Workspaces P/workspaces|Open W1–W6 to inspect progress at any time. A blocked workspace displays the reason and a link to the missing prerequisite.|

### Automatic progression

After research, the coordinator creates the six drafts as soon as material questions are resolved. Routine stages advance without requiring six confirmations. Navigating away leaves the task intact. A progress indicator links back to its details.

## Documents, sources and memory

### Document readiness

P/docs lists six files in order with revision, owner workspace and status. Open a row at P/docs/:docId. Read, Edit, Compare and Download apply to the selected version. Save creates a revision and checks dependencies. Discard closes the editor after confirmation if changes would be lost.

|File|What must be clear before implementation|
| --- | --- |
|01_PRD.md|Target user, scope, stories and measurable success.|
|02_TRD.md|Tools, languages, versions, APIs, costs and fallbacks.|
|03_APP_FLOW.md|Entry points, actions, destinations and recovery.|
|04_UI_UX_BRIEF.md|Visual system, interactions, mobile and accessibility.|
|05_BACKEND_SCHEMA.md|Data ownership, relationships and access rules.|
|06_IMPLEMENTATION_PLAN.md|Phases, owners, dependencies and checks.|

Validate all opens a list of missing sections, conflicts and unassigned checks. Select an issue to open the exact section. Revalidate after correction. The server blocks affected implementation from both the browser and API until the documents agree.

### Evidence and retention

P/knowledge shows required topics, source dates, versions, contradictions and unresolved gaps. Add source opens an approved URL or file picker. Preview shows what will be collected. Import starts retrieval. Cancel leaves the topic unchanged.

P/knowledge/:sourceId shows origin and relevant passages. Flag conflict returns the disputed claim to W1. Retry targets only missing items. Empty search offers Clear filters. An unavailable source remains labelled unverified.

P/memory opens PROJECT_KNOWLEDGE.md. Compare revision shows changes since the last handoff. Request update starts a linked task. After release, verify the saved record before clearing temporary material. On failure retain the cache and show Retry save.

## Design and development

The same project revision follows the user across workspaces. Opening a workspace never authorises a write. A mode change shows what will change and leaves prior outputs available.

### W2   Design • P/design

|Choice|Path and exit condition|
| --- | --- |
|Direct design|Select a screen, inspect the preview and switch between phone and desktop. Check navigation, keyboard access and empty, loading and error states. Request changes returns to the screen with annotations.|
|Editable Figma|Connect through Settings, choose an editable destination and review access. Open the authorised plugin and import the layout. Return to AKAI and verify an editable frame, editable text and the file link.|
|Unavailable connection|Retry or choose direct design if permitted. If editable output is required, keep it blocked until verified. A screenshot cannot satisfy the editable requirement.|
|Design ready|Record the design revision and linked screens. Continue opens P/code. A later change marks affected implementation tasks stale.|

### W3   Development • P/code

|Choice|Path and exit condition|
| --- | --- |
|Manual delivery|Open the file tree, select a complete file, inspect the path and basic check status, then copy or download. No automatic repository write. Select the supplied revision for testing.|
|Automatic edits|Connect an authorised repository, select the base revision and preview the working branch. Apply permitted changes there. Review diff opens changed files and the pull request link.|
|Conflict or missing access|Show the changed base or missing permission. Refresh comparison or reconnect. Do not overwrite user edits. Discarding work requires explicit confirmation.|
|Hand off to testing|Identify the exact artifact or commit and basic check results. Run checks opens P/tests. If the revision is missing, return to the file or branch selector.|
## Testing, approvals and publishing

### W4–W6   Revision-specific evidence

|Screen|Action and destination|
| --- | --- |
|W4 • P/tests|Choose the current revision and inspect the required checks. Run in an eligible isolated environment. Open a result for logs and reproduction steps. Send to development links the failure to P/code. Rerun after fixing.|
|W5 • P/security|Review permissions, dependencies, privacy and fairness cases. Open a finding to inspect evidence, assign a fix or request a recheck. Critical issues block publication. Cleared reviews link to P/deploy.|
|W6 • P/deploy|Select target and visibility. Prepare release shows build ID, artifact hash, commit, cost, rollback action and test evidence. Request approval opens the pending decision. No deployment occurs yet.|
|Approvals /approvals|Filter by project and status. Open /approvals/:id for impact, requester, revision and destination. Only an authorised human can decide. External keys cannot approve requests.|
|Release P/releases/:id|Track publication, live version and critical journey check. Open website appears with the verification status. Successful verification updates Memory. A failed check opens recovery.|

### Decision and recovery rules

Approve applies once to the reviewed action. Recheck scope, cost and revision immediately before execution. Any change expires the decision and opens a fresh comparison. Deny records a reason and preserves work. Closing the dialog leaves it pending.

A failed release stops promotion. Use the approved rollback action or request a new decision. Verify the restored version and retain failure evidence. Never infer a database rollback from a website rollback.

The same approval path applies to destructive changes, expanding permissions, new private-data recipients and production changes. An approval cannot override the ₹0 rule.

## Settings, integrations and API access

### Account and project controls

|Screen|Controls and outcomes|
| --- | --- |
|Preferences /settings|Manage display and session preferences. Open the permitted sections below. Back returns to the prior screen. Sign out opens /login.|
|Members /admin/members|Owner chooses an identity, project and expiry. Generate a private invitation. Revoke shows affected assignments and asks for confirmation. Remove active access immediately on confirmation.|
|Project P/settings|Review assigned members, repository, defaults and workspace overrides. Show proposed impact before expanding access or deleting data. Cancel returns without mutation.|
|Providers /settings/providers|Configure a gateway, primary route, eligible backups and one active credential per workspace. Test shows eligibility, privacy and quota without revealing values. Save displays the active route.|
|Integrations /settings/integrations|Select GitHub, Figma, OAuth, REST, MCP or optional local tools. Inspect permissions, connect, test and return to the initiating screen. Cancel returns disconnected. Disconnect lists affected tasks first.|
|Developer API /settings/keys|Owner selects a project, allowed actions, quota and expiry. Create reveals a new client key once. Copy and close hides it permanently. Revoke blocks later calls. Master administration requires fresh owner authentication.|
|Activity /activity|Filter by project, actor, date and result. Open the linked task, approval or release if still permitted. Redact sensitive text. Empty history shows a link to Projects.|

### External client journey

An authorised client submits a task and receives a task ID and status URL. The same coordinator checks prerequisites. If approval is needed, the client sees Pending while the owner sees the request under Approvals. A denied request stays denied. A revoked key receives no project data.

## Shared states and recovery

### Navigation and overlays

Use ordinary links for durable screens. Back restores the previous selection, filters and scroll position. A direct link without history offers its parent destination. On mobile, opening a file or comparison uses a full-width view with the same return target.

Use a drawer for source details and quick task status. Move focus inside dialogs. Escape, Cancel or Back closes the top overlay and restores focus to its trigger. Closing never approves an action. Unsaved edits offer Keep editing, Save draft or Discard.

### State transitions

|State|What the user sees and can do|
| --- | --- |
|Loading or saving|Show the target title and progress. Disable duplicate submission. Announce completion to assistive technology. Keep entered text on failure.|
|Empty or filtered|Explain the difference between no data, no matches and no permission. Offer a permitted first action, Clear filters or Back to projects.|
|Offline or interrupted|Show the last confirmed checkpoint. When reconnected, check task ID and external results before retrying. Never repeat an uncertain write automatically.|
|Signed out or denied|For an expired session, sign in again and restore an authorised route. For withdrawn access, remove private information and leave the project.|
|Revision changed • 409|Open Compare with both revisions. Reapply changes or cancel. Recheck dependent documents, tests and approvals.|
|Quota reached • 429|Show the retry time if known. Offer an eligible free alternative or pause. No private data changes provider without permission. No paid fallback.|
|Service unavailable|Give a reason and Retry. Preserve verified progress. Mark missing execution as blocked or untested. A failed check links to evidence and its responsible workspace.|

### Accessible feedback

Use text labels alongside status colours. Put keyboard focus on the first invalid field and preserve a visible route back. Announce important changes without moving the user away from their current task.

## End-to-end acceptance journeys

Use these scripts on phone and desktop. They describe expected behaviour. Record the actual result, user role, revision, evidence and service spend during implementation.

### A   Owner launches a portfolio

01   Follow the GitHub README link and sign in. Repeat with the repository website link. Both reach the same Projects screen.

02   Create a portfolio, clarify the audience and review all six documents. Remove one required section. Confirm development is blocked until the section is restored.

03   Choose direct design and manual file delivery. Download the files, verify no automatic Git write and select the artifact for testing. Complete checks and security review.

04   Decline publication. Confirm the site remains unchanged. Request a fresh decision, approve the exact artifact and verify the live journey and saved memory.

### B   Collaborator builds an inventory app

01   Try the invitation with the wrong account, then accept with the intended identity. Check that unrelated projects stay hidden. Open the assigned project.

02   Verify editable Figma output and automatic edits on the authorised working branch. Inspect the diff. Interrupt a write, reconnect and confirm only one operation completed.

03   Add stock and refresh. If the item disappears, route the failure to W3 and retest the corrected revision. Confirm cross-project access is denied. The owner reviews the release.

04   Revoke the collaborator. Reopen a saved link and verify that neither the page nor the API discloses project information.

### C   Return after a requirements change

Open Memory after temporary cleanup. Request shared stock. Confirm the coordinator updates affected documents and invalidates old checks. Simulate quota exhaustion, resume from the checkpoint and verify the new revision without repeating a release.

Pass when required journeys succeed at ₹0, with no unresolved critical issue, no unauthorised mutation and no fabricated result. The next document defines the UI/UX design brief.
