import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checks9, type Quality, type CodeState } from "@akai/contracts";

import { request } from "./providers";
const guidance = {
  unit: [
    "Quantity limits",
    "Load a stored quantity of 100,000. Saving must be disabled and the storage warning visible.",
  ],
  integration: [
    "Persistence and totals",
    "Add 15 units, change to 20 and reload. The seeded total must become 151.",
  ],
  journey: [
    "Mobile navigation",
    "At 360 px open a row using Enter, edit and return twice. Check the four rows and horizontal fit.",
  ],
  dependencies: [
    "Reviewed assets",
    "Match the approved HTML, CSS and JavaScript templates and reject extra files. This does not check external vulnerability databases.",
  ],
  privacy: [
    "Browser isolation",
    "Create a private sample in one context. A second context must be empty of that sample. No requests outside the fixture are allowed.",
  ],
  fairness: [
    "Multilingual input",
    "Save and reload accented Latin, Telugu, Arabic and plain English labels. Check identical counts and mobile fit. This is a limited input parity test.",
  ],
  permissions: [
    "Access boundaries",
    "Owner review. Confirm that a single-device app with no account separation meets the access requirements. Reject sensitive or shared records.",
  ],
  assumptions: [
    "Product scope",
    "Owner review. Compare the delivered app with the PRD. Check storage, data retention, costs and unsupported expectations. Shared stock and sync require a different backend.",
  ],
};
export function QualityPanel({
  db,
  project,
  security,
}: {
  db: SupabaseClient;
  project: string;
  security: boolean;
}) {
  const [params, go] = useSearchParams(),
    selected = params.get("artifact");
  const root = "projects/" + project + "/",
    path = root + "quality";
  const [state, set] = useState<CodeState>(),
    [q, show] = useState<Quality>(),
    [busy, lock] = useState(false),
    [msg, note] = useState("");
  const item = selected
    ? state?.items.find((i) => i.id === selected)
    : state?.items[0];
  async function work(fn: () => Promise<void>) {
    lock(true);
    note("");
    try {
      await fn();
    } catch {
      note(
        "Unable to verify this request. Check access, report signature and current revision, then refresh.",
      );
    } finally {
      lock(false);
    }
  }
  async function load() {
    const builds: CodeState = await request(db, root + "code");
    set(builds);
    const id = selected || builds.items[0]?.id;
    if (id) show(await request(db, path + "?artifact=" + id));
  }
  useEffect(() => {
    void work(load);
  }, [selected]);
  const where = security ? "Security" : "Tests";
  const selectedChecks = checks9.filter((_, i) => (security ? i >= 3 : i < 3));
  const open = q?.findings.filter((f) => f.state === "open") || [];
  const repairs = [
    ...new Set(
      open
        .filter((f) => f.assigned && f.revision !== item?.revision)
        .map((f) => f.session),
    ),
  ];
  const portfolio = item?.files?.["app.js"]?.includes("const portfolio=");
  const portGuide = {
    unit: ["Section links", "Every internal link has a target."],
    integration: ["Content", "Headings and public copy survive a reload."],
    journey: [
      "Keyboard navigation",
      "Visit Work, expand both projects and return from About.",
    ],
    dependencies: guidance.dependencies,
    privacy: [
      "Privacy",
      "No browser storage, forms, cookies or third-party requests.",
    ],
    fairness: ["Language coverage", "Four sample headings must fit at 320 px."],
    permissions: [
      "Publication rights",
      "Check the right to publish every project and description.",
    ],
    assumptions: [
      "Author review",
      "Confirm the audience and replace sample content before real use.",
    ],
  };
  const guide = portfolio ? portGuide : guidance;
  const code = "?view=Code&artifact=" + item?.id;
  return (
    <div className="quality">
      {q?.ready && <Link to="?view=Deploy">Prepare release →</Link>}
      <small>
        WORKSPACE 0{security ? "5" : "4"}　/　{security ? "SECURITY" : "TESTS"}
      </small>
      <h2>{security ? "Security and privacy" : "Build testing"}</h2>
      <p role="status">{busy ? "Checking…" : msg}</p>
      {!state?.items.length ? (
        <Link to="?view=Code">Open Code to build source →</Link>
      ) : (
        <label>
          Source ZIP
          <select
            disabled={busy}
            value={item?.id || ""}
            onChange={(e) => go({ view: where, artifact: e.target.value })}
          >
            {!item && <option value="">Select a build</option>}
            {state.items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.sha256.slice(0, 12)} ·{" "}
                {i.revision === state.base ? "Current" : "Historical"}
              </option>
            ))}
          </select>
        </label>
      )}
      {item && q && (
        <>
          <section>
            <h3>
              {q.ready
                ? "Checks cleared · owner approval still required"
                : "Release blocked"}
            </h3>
            <p>
              {open.length} open critical findings ·{" "}
              {Object.values(q.results).filter((x) => x === "passed").length} /
              8 mandatory checks passed
            </p>
            <details>
              <summary>Evidence identity</summary>
              <p>Revision {item.revision}</p>
              <p>SHA-256 {item.sha256}</p>
              <p>Commit {item.delivery?.commit || "No GitHub receipt"}</p>
              {q.session && (
                <p>
                  Session {q.session} · {new Date(q.date!).toLocaleString()}
                </p>
              )}
              {q.repair && <p>Rechecks session {q.repair}</p>}
            </details>
            {!q.eligible && (
              <p>
                Only the current approved four-file starter can run. AI extras
                and arbitrary code are blocked.
              </p>
            )}
            {!q.configured && (
              <p>
                Runner verification key unavailable. Configure the trusted
                runner before starting.
              </p>
            )}
            {q.session && !q.fresh && (
              <p>
                Evidence expired or the recorded commit changed. Start a new
                run.
              </p>
            )}
            <div className="actions">
              <Link to={code}>Source files</Link>
              <Link
                to={
                  "?view=" +
                  (security ? "Tests" : "Security") +
                  "&artifact=" +
                  item.id
                }
              >
                {security ? "Tests" : "Security"} →
              </Link>
              <button
                className="quiet"
                disabled={busy}
                onClick={() => work(load)}
              >
                Refresh
              </button>
            </div>
          </section>
          {selectedChecks.map((k) => (
            <details key={k}>
              <summary>
                {guide[k][0]} ·{" "}
                {q.results[k] ||
                  (!q.eligible || !q.configured ? "blocked" : "untested")}
              </summary>
              <p>{guide[k][1]}</p>
              <span>
                {k === "permissions" || k === "assumptions"
                  ? "Owner decision"
                  : "Signed runner check"}
              </span>
            </details>
          ))}
          {q.eligible && q.configured && !security && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const repair =
                  new FormData(e.currentTarget).get("repair") || undefined;
                if (
                  q.session &&
                  !confirm(
                    "Start a new run? Earlier evidence stays in history and release is blocked until new results arrive.",
                  )
                )
                  return;
                void work(async () => {
                  await request(db, path, {
                    action: "start",
                    artifact: item.id,
                    repair,
                  });
                  await load();
                  note("Download the ticket and the matching ZIP.");
                });
              }}
            >
              <h3>Reviewed records template</h3>
              <p>
                Run the offline checker separately. This browser does not
                execute your uploaded source. Reports must arrive within 24
                hours.
              </p>
              {repairs.length > 0 && (
                <label>
                  Recheck a previous failure
                  <select name="repair">
                    {repairs.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button disabled={busy}>
                {q.session ? "Start rerun" : "Start checks"}
              </button>
              {q.state === "queued" && q.ticket && (
                <p>
                  <a
                    href={
                      "data:application/json;charset=utf-8," +
                      encodeURIComponent(JSON.stringify(q.ticket))
                    }
                    download="ticket.json"
                  >
                    Download ticket
                  </a>{" "}
                  · <Link to={code}>Get matching ZIP</Link>
                </p>
              )}
            </form>
          )}
          {q.eligible &&
            q.configured &&
            q.state === "queued" &&
            security &&
            (q.owner ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void work(async () => {
                    const file = f.get("report") as File;
                    if (file.size > 6000) throw Error();
                    await request(db, path, {
                      action: "report",
                      artifact: item.id,
                      report: JSON.parse(await file.text()),
                      permissions: f.get("permissions"),
                      assumptions: f.get("assumptions"),
                    });
                    await load();
                    note("Report recorded. Review the individual results.");
                  });
                }}
              >
                <h3>Owner review</h3>
                <p>
                  Review the brief and files before answering. A signed report
                  alone cannot authorize publication.
                </p>
                <label>
                  Signed JSON report
                  <input required type="file" name="report" accept=".json" />
                </label>
                {(["permissions", "assumptions"] as const).map((k) => (
                  <label key={k}>
                    {guide[k][1]}
                    <select required name={k} defaultValue="">
                      <option value="">Choose result</option>
                      <option value="passed">Meets requirements</option>
                      <option value="failed">Does not meet requirements</option>
                      <option value="blocked">Cannot verify</option>
                    </select>
                  </label>
                ))}
                <button disabled={busy}>Verify report and record review</button>
              </form>
            ) : (
              <p>The owner must verify the report.</p>
            ))}
          {q.findings.map((f) => (
            <section key={f.id}>
              <small>
                {f.severity} · {f.state}
              </small>
              <h3>{guidance[f.label][0]}</h3>
              <p>{guidance[f.label][1]}</p>
              <p>
                Revision {f.revision.slice(0, 8)} · Session{" "}
                {f.session.slice(0, 8)}
              </p>
              {f.state === "open" &&
                (f.assigned ? (
                  <Link to={"?view=Code&artifact=" + f.artifact}>
                    Assigned to development →
                  </Link>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() =>
                      work(async () => {
                        await request(db, path, {
                          action: "refer",
                          artifact: f.artifact,
                          finding: f.id,
                        });
                        await load();
                        note(
                          "Assigned to you in W3. Create and approve a corrected revision before rechecking.",
                        );
                      })
                    }
                  >
                    Assign to me and return to W3
                  </button>
                ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
