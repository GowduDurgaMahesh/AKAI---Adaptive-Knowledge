# UI/UX Design Brief

AKAI • Adaptive Knowledge AI   /   16 December 2026   /   Draft 1.0

The project overview should answer three questions at a glance. What changed? What needs my attention? What can I do next?

### Desktop example • Project overview

The inventory project below has one failed check. The main action takes the developer to that result. Publication stays blocked. All example names, revisions and results in this brief are illustrative.

### Visual direction

Start in light mode. Use navy for hierarchy, teal for primary actions and a quiet off-white canvas behind white work surfaces. Use short headings, aligned rows and generous space between groups. Keep the project and revision visible while navigating between workspaces.

Draw on GitHub’s file comparisons, Linear’s compact issue rows and the reading space of a document editor. Keep the AKAI wordmark simple. Reserve illustrations for onboarding when they help explain an unfamiliar task.

The owner selected the theme direction. Exact colours, proportions, examples and controls are proposed for review against the PRD, TRD and App Flow.

## Colour and theme system

Light is the first-visit default. Settings offers Light and Dark with labelled previews. Apply changes immediately, persist the choice per account and keep the current page, focus and unsaved draft intact. Both themes use the same hierarchy.

### Paired colour tokens

|Role|Light / dark hex values|
| --- | --- |
|Canvas|#F4F7FA / #0D1724|
|Surface|#FFFFFF / #152536|
|Primary text|#142E48 / #F1F6FA|
|Secondary text|#465E73 / #B5C8D9|
|Action and link|#006D66 / #55DCCB|
|On action|#FFFFFF / #0D1724|
|Focus ring|#155AC4 / #9FC7FF|
|Control outline|#64798C / #89A3B9|

### Meaning, beyond colour

Use a check and “Passed”, a cross and “Failed”, a pause indicator and “Blocked”, or a hollow circle and “Untested”. Pair warning text #874600 / #FFC77D and error text #AC2435 / #FFABB3 with the theme surface. Underline links in prose.

A teal action means the user can proceed. A success label requires verified evidence. Use a distinct text label for stale results. Disabled controls must explain the missing condition nearby.

## Typography, spacing and components

### Type scale

Use the system sans-serif stack for fast loading on phones and older laptops. Prefer Segoe UI on Windows and Roboto on Android. Use ui-monospace for paths, code and revision IDs. Allow text resizing and fallback characters such as ₹.

|Style|Size / line height in CSS pixels|
| --- | --- |
|Page title|28 / 36 desktop, 24 / 32 mobile. Semibold, one per view.|
|Section heading|20 / 28 semibold. Keep related actions alongside.|
|Body and inputs|16 / 24 regular. Cap reading width near 70 characters.|
|Labels and metadata|14 / 20 medium. Keep important warnings at body size.|
|Code and logs|14 / 22 regular. Offer wrapping and a full-width view.|

### Component rules

Space on a 4 px grid. Use 8 px for related controls, 16 px inside panels, 24 px between groups and 32 px between major sections. Use 8 px radii on inputs and buttons, 12 px on panels. Keep borders subtle on grouped content. Give dialog surfaces a restrained shadow.

Buttons use a verb and object, such as “Review failure”. Use one filled primary action per task area. Put secondary actions in outlined buttons and low-frequency actions in a labelled menu. Keep touch areas at least 44 × 44 CSS px.

Forms show persistent labels, examples where needed and inline validation. Preserve input after a failed request. On submit, prevent duplicate writes and name the operation in progress.

Tables keep the identifying column visible. On narrow screens switch to labelled rows or a list with detail views. Keep long file names readable through wrapping or a full-path disclosure.

## Responsive navigation

### Layout by available width

|Width|Navigation and content|
| --- | --- |
|1,200 px and up|Use a 232 px sidebar for global and project navigation. Add a 320 px inspector only when the main work area retains at least 560 px. Use 32 px outer gutters.|
|768–1,199 px|Use a collapsible navigation drawer, 24 px gutters and a single main pane. Sources and evidence open over the pane. Preserve the reading position.|
|320–767 px|Use 16 px gutters, one column and four bottom destinations. Account for device safe areas. Editors and file comparisons get full-width views.|

### Desktop and mobile parity

Desktop shows Projects, Approvals, Activity and Settings. Inside a project show Overview, Workspaces, Documents, Knowledge and Memory. The header includes a project switcher, revision, state and a contextual action. Use an active indicator and a text label together.

Mobile uses Projects, Work, Approvals and More. Work restores the last authorised project or opens a picker. More opens Activity and Settings. Use the project title to open its menu. Keep the composer above the keyboard without covering the last message.

### Entry and project selection

Sign-in shows the AKAI wordmark, invitation requirement and Continue with GitHub. Keep sign-in distinct from connecting a repository. Show the intended identity before accepting an invitation. Offer Switch account for mismatches and a path to a new invitation for expired links.

On Projects, list project name, last change, state and next action. The owner’s empty view offers Create project and Invite collaborator. An unassigned collaborator sees how to contact the owner. Filtered lists offer Clear filters.

Keep the route and scroll position when changing widths. Back closes the top overlay first, then returns to the prior screen. A direct link includes a visible parent destination.

## Coordination and project knowledge

### W1 • Coordinator

Open a new project with fields for goal, constraints and delivery preference. Show the submitted brief above the conversation. Group the coordinator’s reply under Understanding, Assumptions, Evidence and Open decisions. Ask one material question at a time.

Place Edit brief and View research beside the relevant response. The task strip shows stage, last checkpoint and Pause or Resume. Keep progress out of the chat transcript unless the result or next action changes. Never invent a percentage for open-ended research.

### Reading and editing surfaces

|View|Required layout and behaviour|
| --- | --- |
|Research|Compare similar products, trade-offs, dated sources, ₹0 feasibility and open gaps. Correct an assumption inline and show which decisions change.|
|Documents|Display PRD, TRD, App Flow, UI/UX Brief, Backend Schema and Implementation Plan in order. Show status and revision for each. Validate all links conflicts to the affected section.|
|Document editor|Keep Read, Edit, Compare and Download near the title. Show saved revision and unsaved state. Stack before and after sections on mobile with clear labels.|
|Knowledge|List topics first. Open sources in a drawer with title, origin, date, version and passage. Separate evidence from model suggestions. Allow a conflict to be flagged.|
|Memory|Show the last verified revision, actual decisions, test results and unresolved issues. Compare revision and Request update remain visible after temporary cleanup.|

### A change during development

If a user adds shared stock to an inventory app, show the affected requirements, permissions, screens and checks. Mark old results stale. Provide a direct link to each unresolved item and let unaffected work continue.

## From design to release

Keep the same project header, revision and task status across all workspaces. Open related evidence in context. A workspace can be inspected even when its next action is blocked.

### W2 • Design

Use a screen list, resizable preview and inspector. The mode selector distinguishes Direct design from Editable Figma. Include phone and desktop previews plus empty, loading and error states. Verify the editable file, frame and text before marking Figma output ready.

### W3 • Development

Place Manual delivery and Automatic edits above the file tree. Manual delivery shows complete files with paths and Copy or Download. Automatic edits show repository, base, branch and diff before changes. Label added and removed lines with symbols and text. Use a unified diff on phones.

### W4 • Testing

Show test name, status, revision and duration. Separate untested checks from failures. Selecting a failure opens expected and observed results, sanitised logs and reproduction steps. Send to development carries the evidence into W3. Rerun shows the new revision beside the earlier result.

### W5 • Security and privacy

Sort unresolved critical findings first. Each row identifies severity, affected resource, impact, owner and review state. Open details for the evidence and action. Mask sensitive data. Include privacy, permission and fairness checks. Link blocked publication to outstanding findings.

### W6 • Deployment

Show artifact, exact revision, visibility, destination, cost and rollback plan before Request approval. Separate build success, publication and live verification. Show “Live and verified” only after checking the deployed revision and critical journey. A failed check exposes recovery steps.

## Approvals on a small screen

A publication request deserves its own screen. This example follows the inventory project after the failure on page 1 has been fixed and the revised checks have passed.

Example in both themes — Publish Inventory? Review revision b62fd3, artifact hash, public visibility, ₹0 cost, passed checks and rollback target. Deny, Approve release or close to decide later.

### Decision behaviour

Only an authorised human can approve. Bind approval to the reviewed revision, artifact, target, visibility and cost. Reject changes to any of these fields until the user reviews a new comparison. No approval can override ₹0 eligibility.

Keep Deny and Approve distinct and easy to reach. Closing the screen keeps the request pending. An expired or already decided request shows who acted and when, if available. Restore focus to the originating row after return.

If the connection drops, display “Checking decision status” and reconcile the existing request before offering Retry. Do not send a second approval while the first result is uncertain.

## Settings, feedback and motion

### Settings and access

|Area|Interaction rules|
| --- | --- |
|Members|Show role, assigned projects and invitation status. Before revocation list affected access. Clear protected content when membership ends.|
|Providers|Separate gateway, primary and backup routes from six workspace overrides. Show active source, free eligibility, quota and test result. Mask credentials.|
|Developer keys|Show project, permissions, expiry and limits before creation. Reveal a new client key once. Warn before closing. Keep master administration separate.|
|Integrations|Show required permissions, data destination, connection status and a test action. List affected tasks before disconnecting. Return to the initiating workspace.|
|Activity|Filter by project, actor, date and outcome. Link permitted records to evidence. Do not expose secrets in messages, logs or notifications.|

### Feedback patterns

Use an inline message for field problems and a persistent banner for a blocked task. Short confirmations such as “Draft saved” can disappear. Errors and decisions stay available. Show real checkpoints when offline. Preserve work and offer an authorised free alternative or Pause at quota limits.

Skeletons reserve the final layout. When a request takes longer than expected, describe the current step and available controls. Avoid repeated announcements. Display a clear distinction between local edits and server-confirmed saves.

### Motion

Use 120 ms for hover and focus feedback, 180 ms for menus and 220 ms for drawers. Avoid decorative looping effects. Under reduced motion, remove sliding, animated scrolling and shimmer. Keep state changes immediate and visible.

## Accessibility and design handoff

### Acceptance checks

|Test|Pass condition|
| --- | --- |
|Contrast|Target at least 4.5:1 for normal text, 3:1 for large text and meaningful controls. Test both themes in default, focus, hover and error states.|
|Keyboard|Reach every action in logical order. Provide Skip to content. Use a 3 px focus outline with 2 px separation. Keep focus visible above fixed controls.|
|Dialog and drawer|Name the overlay. Contain focus in modal views. Escape or Back closes without approving. Return focus to the trigger. Offer Keep editing, Save draft and Discard for unsaved edits.|
|Screen reader|Use real headings, landmarks, form labels and table headers. Announce save and task outcomes. Link errors to fields and move focus to the first invalid input.|
|Reflow|Check 320, 390, 768, 1,024 and 1,440 px widths plus 200% zoom. Avoid page-level horizontal scrolling. Allow bounded scrolling for code and complex comparisons.|
|Resilience|Test slow connections, duplicate taps, lost sessions, stale revisions and exhausted quotas. Never show a successful action until confirmed.|

### Required design deliverables

Maintain matching names for design tokens and implementation variables. Document control variants, light and dark states, keyboard order and responsive changes. Include working prototype links for the owner, collaborator and returning-user journeys in Document 03.

Before release, test both reference projects on phone and desktop. Record device, viewport, theme, revision and result. Combine automated checks with manual keyboard, screen reader and touch testing. These are proposed checks. No production interface has been tested.

Next document • 05_BACKEND_SCHEMA.md defines permissions, project data and the records behind each visible state.
