import { useState } from "react";
import { NavLink, Routes, Route, Link } from "react-router";
import { health } from "@akai/contracts";
import "./style.css";

const stages = [
  [
    "Coordinator",
    "Define the problem, confirm the audience and compare existing products.",
    "Six consistent project documents",
  ],
  [
    "Design",
    "Map screens and interactions, then review mobile and desktop layouts.",
    "Direct preview or editable Figma file",
  ],
  [
    "Development",
    "Review complete files manually or inspect changes on an authorised branch.",
    "Files and revision history",
  ],
  [
    "Testing",
    "Check every required journey and send failures back for correction.",
    "Results linked to a revision",
  ],
  [
    "Security",
    "Review access, sensitive data and unresolved findings before release.",
    "Privacy and security review",
  ],
  [
    "Deployment",
    "Review the target, visibility and rollback plan before approving a release.",
    "Live verification and project memory",
  ],
];
const key = "akai.preview.brief";
function load(name: string) {
  try {
    return localStorage.getItem(name) || "";
  } catch {
    return "";
  }
}
function Brief() {
  const [draft, set] = useState(load(key));
  const [feedback, note] = useState("");
  return (
    <>
      <small>PROJECTS / LOCAL DRAFT</small>
      <h1>Project brief</h1>
      <p>What do you want to build, and who will use it?</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            localStorage.setItem(key, draft.trim());
            note("Saved in this browser.");
          } catch {
            note("Storage unavailable. Copy your draft before leaving.");
          }
        }}
      >
        <label htmlFor="brief">Your idea</label>
        <textarea
          id="brief"
          value={draft}
          maxLength={3000}
          onChange={(e) => {
            set(e.target.value);
            note("Unsaved changes");
          }}
          placeholder="Describe the problem, audience and features…"
        />
        <div className="flex flex-wrap gap-3 items-center">
          <button disabled={!draft.trim()}>Save draft</button>
          <span role="status">{feedback}</span>
        </div>
      </form>
      <p className="hint">
        One draft per browser. Saving replaces the previous draft. Use sample
        text only.
      </p>
      <Link to="/preview/workspaces">Explore the six workspaces →</Link>
    </>
  );
}
function Work() {
  return (
    <>
      <small>WORKSPACES / ROADMAP</small>
      <h1>From idea to release</h1>
      <p>
        Explore the planned responsibilities. Execution is unavailable in this
        build.
      </p>
      {stages.map(([title, body, result], i) => (
        <details key={title}>
          <summary>
            0{i + 1}　{title}
          </summary>
          <p>{body}</p>
          <strong>{result}</strong>
        </details>
      ))}
    </>
  );
}
function System() {
  const [msg, set] = useState("No check run yet.");
  async function check() {
    set("Checking…");
    try {
      const r = await fetch(
        (import.meta.env.VITE_API_BASE_URL || "") + "/api/v1/health",
        { signal: AbortSignal.timeout(5000) },
      );
      if (!r.ok) throw Error();
      health.parse(await r.json());
      set("API reachable · zero-only mode");
    } catch {
      set("API unavailable. Start the development server to run this check.");
    }
  }
  return (
    <>
      <small>DIAGNOSTICS</small>
      <h1>System status</h1>
      <p>Check the AKAI API without sending your draft.</p>
      <button onClick={check}>Check API</button>
      <p role="status">{msg}</p>
      <p>GitHub sign-in, AI providers and cloud storage are not connected.</p>
    </>
  );
}
export function Preview() {
  const [dark, toggle] = useState(load("akai.theme") === "dark");
  return (
    <div className={dark ? "shell dark" : "shell"}>
      <header>
        <b>◩　AKAI</b>
        <button
          className="theme"
          onClick={() => {
            toggle(!dark);
            try {
              localStorage.setItem("akai.theme", dark ? "light" : "dark");
            } catch {}
          }}
        >
          {dark ? "Light" : "Dark"} mode
        </button>
      </header>
      <div className="layout">
        <aside>
          <small>STUDIO</small>
          <nav>
            {["Project brief", "Workspaces", "System"].map((s, i) => (
              <NavLink
                key={s}
                to={["/preview", "/preview/workspaces", "/preview/system"][i]}
              >
                {s}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main>
          <Routes>
            <Route index element={<Brief />} />
            <Route path="workspaces" element={<Work />} />
            <Route path="system" element={<System />} />
            <Route
              path="*"
              element={<Link to="/preview">Return to project brief</Link>}
            />
          </Routes>
          <footer>AKAI · Phase 01 / Local preview</footer>
        </main>
      </div>
    </div>
  );
}
