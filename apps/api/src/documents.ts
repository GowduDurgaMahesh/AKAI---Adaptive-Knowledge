import {
  isInventory,
  specs,
  required,
  sections,
  type Snapshot,
} from "@akai/contracts";
const line = (v: string) => v.replace(/\s+/g, " ").trim();
export function generate(s: Snapshot, name: string) {
  const a = s.history[0]?.analysis;
  if (!s.draft || !a || a.questions.length) return null;
  const d = s.data,
    goal = line(d.goal),
    inventory = isInventory(goal);
  const item = inventory ? "stock item" : "project record";
  const purpose = inventory
    ? "record movements and reconcile balances"
    : line(a.summary);
  const audience = inventory
    ? "Staff responsible for stock accuracy"
    : "People responsible for this workflow";
  const fields = inventory
    ? "sku text unique, quantity integer check quantity >= 0"
    : "title text, status text";
  const values = [
    [
      name + " — " + goal,
      "Reduce lost updates while users " + purpose + ".",
      audience +
        ". " +
        (d.facts || "Confirm the audience during review.") +
        " " +
        d.answers,
      "R1 · W3 · " + goal + ". R2 · W5 · Restrict changes to authorized users.",
      "Add filtered export after the main workflow is tested.",
      "As a user I want to save a " +
        item +
        " so I can reopen it later. As an owner I want to control access so other projects stay private.",
      "Paid services, public sharing and automatic deployment are excluded.",
      "R1 survives a reload with identical values. R2 denies every cross-project write.",
      "W4 · Create a " +
        item +
        ", refresh and compare all fields. W5 · Repeat as an outsider and confirm denial.",
    ],
    [
      "Proposed baseline pending review. TypeScript 5, React 19, Vite 7, PostgreSQL 17 and a Node 22 API.",
      "Use PostgreSQL with project membership checks and invite-only sessions. Scope every query by project.",
      "Serve the web build and /api on one approved origin. Check the hosting and identity account before connecting.",
      "₹0 ceiling. Stop on quota exhaustion. Use isolated test fixtures if hosting cannot be verified. " +
        d.limits +
        " " +
        a.feasibility,
      "web/ for screens, api/ for routes, db/ for migrations. Configure APP_ORIGIN and server-only DATABASE_URL.",
      "W3 · Build from a clean clone and verify no secret appears in the client.",
    ],
    [
      "Sign in, project list, record list, detail and edit. Back returns to the same list filter.",
      "Open the project link. Require an invited session and return authorized users to the list. Logout returns to sign-in.",
      "Choose Add, enter a " +
        item +
        ", save and inspect details. Select Edit, change a field and confirm it after refresh.",
      "Show an empty list action. Preserve edits on network failure. On a version conflict reload before merging. Confirm discard.",
      "W2 · Walk the create and edit journeys with a keyboard and test an expired session.",
    ],
    [
      "Light by default with optional dark mode. Navy #142E48 text, teal #006D66 actions and white panels.",
      "System UI at 16 px, headings at 24 px. Use labelled controls, 8 px corners and distinct focus outlines.",
      "Show saving, success and retry states. Confirm removal and restore focus when the dialog closes.",
      "Stack forms at 360 px. Use 44 px controls, visible labels, keyboard navigation and text alongside status colors.",
      "W2 · Verify both themes at 360 px without horizontal scroll and complete the form without a mouse.",
    ],
    [
      "users(id uuid), projects(id uuid), members(project_id uuid, user_id uuid, role text), records(id uuid, project_id uuid, " +
        fields +
        ", version integer).",
      "Use UUID primary keys, composite membership key and project foreign keys. Index records by project and ID. Scope uniqueness per project.",
      "Owners manage invitations. Editors write records. Viewers read only. Deny missing membership on the server and database.",
      "Keep session secrets out of records and logs. Store only required fields. No file uploads in the initial scope.",
      "GET and POST /projects/{id}/records. PATCH a record with its expected version. Return conflict on concurrent edits.",
      "W5 · Test two projects with distinct members. Reject cross-project reads, changes and stale writes.",
    ],
    [
      "Start after documents 01–05 agree. Data rules precede sign-in. Sign-in precedes protected features.",
      "1. Initialize repository and verify build. 2. Migrate and check constraints. 3. Test invitations. 4. Implement R1 and R2. 5. Check responsive screens. 6. Run tests. 7. Stage release. Proposed milestones: " +
        a.roadmap.join(" → "),
      "W4 tests reload, invalid input and concurrent edits. W5 tests isolation. Restore the previous build if a check fails.",
      "W6 verifies free quotas, stages the build and requests approval before publishing. Record the deployed revision.",
      "R1 and R2 checks pass for the same revision and all material findings have an owner.",
      "W6 · Match test evidence to the release revision and confirm an approved rollback plan.",
    ],
  ];
  if (
    inventory &&
    /\b(shared|authenticated|multi[- ]?user)\b/i.test(
      [goal, d.answers, d.facts].join(" "),
    )
  ) {
    values[0][3] +=
      " Require separate staff accounts and role-based access to shared balances.";
    values[1][1] +=
      " Shared revision requires a transactional server database and authenticated sessions. The local starter cannot meet this requirement.";
    values[2][2] +=
      " Sign in as two staff members. Deny unauthorised changes and prompt for a refresh on conflicts.";
    values[3][2] +=
      " Include read-only, signed-out and stale balance states with keyboard-accessible recovery.";
    values[4][0] +=
      " Add staff membership, project-scoped row policies and a stock version checked on each update.";
    values[5][2] +=
      " Block release until sign-out, cross-account isolation, concurrent edits and stale writes pass on the shared backend.";
  }
  if (/\bportfolio\b/i.test(goal)) {
    const plan = [
      [
        name + " — " + goal,
        "Help a visitor assess selected work quickly.",
        d.facts + " " + d.answers,
        "R1 · Show two projects. R2 · Provide accessible navigation and author information.",
        "Optional project links after author review.",
        "As a reviewer I want to open project notes and read the author profile.",
        "No forms, analytics, sign-in or database.",
        "Every link reaches its section and each project expands with Enter.",
        "Review W2 headings and W4 keyboard checks.",
      ],
      [
        "HTML5, CSS and browser JavaScript. No runtime dependencies.",
        "No storage or visitor accounts.",
        "Static assets on an isolated origin. No network API.",
        "INR 0 only. Keep a manual archive if external hosting is unavailable. " +
          d.limits,
        "index.html, app.js, styles.css and README.md. No environment variables.",
        "Verify the downloaded archive before running the browser checks.",
      ],
      [
        "Intro, Work and About on one page.",
        "Open the home page directly. No sign-in.",
        "Follow Work, expand each project and return from About to the top.",
        "All information is local. A missing asset requires a clean redeploy.",
        "Use only the keyboard to navigate the sections.",
      ],
      [
        "Light background and teal or indigo accents.",
        "System body font, serif titles and visible focus rings.",
        "Internal links and expandable project descriptions.",
        "Stack cards on narrow displays. Allow long words to wrap.",
        "Check a 320 px viewport for horizontal overflow.",
      ],
      [
        "There is no database. The page contains a brand, two project descriptions and an author profile.",
        "Section IDs are unique. No indexes or migrations.",
        "Only reviewed copy is public. AKAI controls release permissions.",
        "Exclude review notes and private project data. No browser storage.",
        "Static GET requests only. No forms or webhooks.",
        "Verify no visitor data or credentials are stored.",
      ],
      [
        "Review the audience, public copy and direct design before generating files.",
        "1. Draft. 2. Approve design. 3. Export. 4. Test. 5. Review release.",
        "Test keyboard navigation and responsive layout. Restore the last verified archive if checks fail.",
        "Approve the exact ZIP and destination. Require a successful live check.",
        "R1 and R2 pass on the current build.",
        "Compare the SHA-256 digest to the release receipt.",
      ],
    ];
    values.splice(0, 6, ...plan);
  }
  return specs.map(
    (spec, i) =>
      "# " +
      spec.name +
      "\n\n" +
      required(i)
        .map((key, j) => "## " + key + "\n" + line(values[i][j]))
        .join("\n\n") +
      "\n",
  );
}
export function inspect(bodies: string[]) {
  return specs.map((spec, i) => {
    const parts = sections(i, bodies[i] || "");
    return {
      kind: spec.kind,
      body: bodies[i],
      workspace: spec.owner,
      acceptance: parts.at(-1)!.value,
      depends: specs.slice(0, i).map((x) => x.kind),
      issues: parts
        .filter((x) => !x.ok)
        .map((x) => spec.name + " · " + x.title),
    };
  });
}
export function chunks(text: string) {
  const parts: string[] = [];
  let rest = Array.from(text.trim());
  while (rest.length) {
    let end = Math.min(900, rest.length);
    if (rest.length > end) {
      let pos = end - 1;
      while (pos > 450 && !/\s/.test(rest[pos])) pos--;
      if (pos > 450) end = pos + 1;
    }
    parts.push(rest.splice(0, end).join(""));
  }
  return parts;
}
