import { draftFor } from "./drafts";
import { Deploy } from "./deploy";
import { QualityPanel } from "./quality";
import { Code } from "./code";
import { Design } from "./design";
import { Library } from "./documents";
import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import {
  isInventory,
  clarifyAccess,
  brief,
  type Snapshot,
  type Brief,
} from "@akai/contracts";
import { request, describe, Tasks, type Route } from "./providers";
import type { SupabaseClient } from "@supabase/supabase-js";

const references = [
  {
    date: "2026-12-16",
    url: "https://docs.frappe.io/erpnext/stock-ledger",
    claim:
      "ERPNext records incoming and outgoing stock movements in a stock ledger.",
  },
  {
    date: "2026-12-16",
    url: "https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/management/inventory_adjustments.html",
    claim:
      "Odoo 18 lists products with stock history for inventory adjustments, including negative quantities.",
  },
];
type Props = { db: SupabaseClient; project: string; owner: boolean };
export const pages = [
  "Overview",
  "Chat",
  "Research",
  "Documents",
  "Knowledge",
  "Design",
  "Code",
  "Tests",
  "Security",
  "Deploy",
  "Approvals",
  "Memory",
  "Tasks",
];
export function Coordinator(props: Props) {
  const [params, go] = useSearchParams();
  const page = pages.find((x) => x === params.get("view")) || "Overview";
  return (
    <div className="w1">
      {["Deploy", "Approvals", "Memory"].includes(page) ? (
        <Deploy
          db={props.db}
          project={props.project}
          page={page}
          key={page + props.project}
        />
      ) : page === "Tests" || page === "Security" ? (
        <QualityPanel
          key={params.toString()}
          db={props.db}
          project={props.project}
          security={page === "Security"}
        />
      ) : page === "Code" ? (
        <Code db={props.db} project={props.project} />
      ) : page === "Design" ? (
        <Design db={props.db} project={props.project} />
      ) : page === "Documents" || page === "Knowledge" ? (
        <Library {...props} key={page} knowledge={page === "Knowledge"} />
      ) : page === "Tasks" ? (
        <Tasks {...props} key={params.toString()} />
      ) : (
        <Workspace {...props} page={page} open={(view) => go({ view })} />
      )}
    </div>
  );
}
function Workspace({
  db,
  project,
  owner,
  page,
  open,
}: Props & { page: string; open: (s: string) => void }) {
  const path = "projects/" + project;
  const [snap, set] = useState<Snapshot>(),
    [routes, route] = useState<Route[]>([]),
    [edit, put] = useState<Brief>(),
    [conflict, conflicts] = useState(false),
    [busy, lock] = useState(false),
    [notice, note] = useState(""),
    [message, type] = useState("Compare options and prepare a roadmap."),
    [key, renew] = useState(() => crypto.randomUUID());
  const cache = draftFor(project);
  const change = (value: Brief) => {
    if (snap && JSON.stringify(value) !== JSON.stringify(snap.data))
      cache.brief = { version: cache.brief?.version ?? snap.version, value };
    else delete cache.brief;
    put(value);
  };
  async function refresh() {
    const loaded = await request(db, path + "/brief");
    set(loaded);
    put(cache.brief?.value || loaded.data);
    conflicts(!!cache.brief && cache.brief.version !== loaded.version);
    const options = await request(db, "providers?project=" + project);
    route(
      options.routes.filter(
        (x: Route) =>
          x.eligible &&
          x.privacy === "private" &&
          (!x.workspace || x.workspace === 1),
      ),
    );
  }
  useEffect(() => {
    refresh().catch(() =>
      note(
        "Coordinator unavailable. Check sign-in, migration 008 and Worker settings.",
      ),
    );
  }, [project]);
  if (!snap || !edit)
    return (
      <p role="status">
        {notice || "Opening the project brief…"}{" "}
        {notice && (
          <button
            onClick={() =>
              void refresh().catch(() => note("Brief unavailable."))
            }
          >
            Retry
          </button>
        )}
      </p>
    );
  const { version, data, history, draft } = snap;
  const current = history[0],
    a = current?.analysis;
  const dirty = JSON.stringify(edit) !== JSON.stringify(data);
  const sources = edit.sources;
  const revise = (i: number, patch: Partial<Brief["sources"][number]>) =>
    change({
      ...edit,
      sources: sources.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    });
  const taskLink = (id: string) => (
    <Link to={"?view=Tasks&task=" + id}>Task {id.slice(0, 8)} →</Link>
  );
  const questions = a?.questions.length ? (
    <section>
      <h2>Decisions needed</h2>
      {a.questions.map((q, i) => (
        <p key={i}>{q}</p>
      ))}
      {page !== "Overview" && (
        <Link to="?view=Overview">Answer in the brief →</Link>
      )}
    </section>
  ) : null;
  return (
    <>
      <small>WORKSPACE 01　/　BRIEF {version}</small>
      <p role="status">{busy ? "Working…" : notice}</p>
      {dirty && page === "Overview" && (
        <section>
          <h3>Unsaved brief</h3>
          <p>Kept in this tab until reload, sign-out or access removal.</p>
          {conflict && (
            <>
              <h3>Latest saved brief · v{version}</h3>
              <pre className="compare">{JSON.stringify(data, null, 2)}</pre>
              <p>
                Review your draft below before saving it against this version.
              </p>
              <button
                onClick={() => {
                  cache.brief = { version, value: edit };
                  conflicts(false);
                }}
              >
                Keep editing against v{version}
              </button>{" "}
            </>
          )}
          <button
            onClick={() => {
              if (confirm("Discard the unsaved brief?")) {
                change(data);
                conflicts(false);
                note("");
              }
            }}
          >
            Discard draft
          </button>
        </section>
      )}
      {dirty && page !== "Overview" && (
        <p>
          Unsaved corrections.{" "}
          <Link to="?view=Overview">Return to the brief</Link>
        </p>
      )}
      {!routes.length && (
        <p role="alert">
          Research paused. No eligible private AI route for Workspace 1.{" "}
          {owner ? (
            <Link to="/settings/providers">Check AI providers</Link>
          ) : (
            "Contact the owner."
          )}{" "}
          You can still edit the brief.
        </p>
      )}
      {page === "Overview" && (
        <>
          {questions}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (conflict) return;
              const parsed = brief.safeParse(edit);
              if (!parsed.success) {
                note("Check required text, source dates and HTTPS addresses.");
                return;
              }
              lock(true);
              try {
                const s = await request(db, path + "/brief", {
                  briefVersion: version,
                  data: parsed.data,
                });
                set(s);
                delete cache.brief;
                put(s.data);
                conflicts(false);
                renew(crypto.randomUUID());
                note("Brief saved. Run a new comparison for this version.");
                open("Chat");
              } catch (e) {
                if (String(e).includes("409")) {
                  try {
                    await refresh();
                    note("Review the latest saved brief and your draft.");
                  } catch {
                    note(
                      "Your draft is still in this tab. Check your connection.",
                    );
                  }
                  return;
                }
                note("Save unconfirmed. Check the project before retrying.");
              } finally {
                lock(false);
              }
            }}
          >
            <h2>Project brief</h2>
            <p>Shared with project editors. Budget fixed at ₹0.</p>
            {(
              [
                ["goal", "Goal", 3000],
                ["limits", "Constraints", 800],
                ["facts", "Confirmed facts", 800],
                ["answers", "Answers and corrections", 1200],
              ] as const
            ).map(([field, label, max]) => (
              <label key={field}>
                {label}
                <textarea
                  name={field}
                  value={edit[field]}
                  maxLength={max}
                  required={field === "goal"}
                  onChange={(e) => change({ ...edit, [field]: e.target.value })}
                />
              </label>
            ))}
            {clarifyAccess(edit) && (
              <fieldset>
                <legend>Who manages stock?</legend>
                <div className="actions">
                  {["Single user", "Shared stock"].map((x) => (
                    <button
                      className="quiet"
                      type="button"
                      key={x}
                      onClick={() =>
                        change({
                          ...edit,
                          answers: (edit.answers + " " + x).trim(),
                        })
                      }
                    >
                      {x}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <h2>Evidence</h2>
            <p>
              Add public references you have checked. AKAI uses your notes and
              does not visit these links. Remove private URL parameters.
            </p>
            {isInventory(edit.goal) && (
              <details>
                <summary>Inventory comparison · 16 Dec 2026</summary>
                <p>
                  ERPNext is a reference for explaining how a balance changed.
                  Odoo is a reference for spotting quantities that need a
                  physical check. Start with an item list and movement log. Add
                  reconciliation if staff count stock in person.
                </p>
                <p>
                  A single-user browser prototype needs no hosted database, but
                  device data can be lost. Shared stock requires synchronized
                  storage, permissions and conflict checks. Free hosting
                  capacity remains unverified.
                </p>
                {references.map((r) => (
                  <div key={r.url}>
                    <p>
                      {r.claim}{" "}
                      <a href={r.url} rel="noreferrer" target="_blank">
                        Read source ↗
                      </a>
                    </p>
                    <button
                      type="button"
                      className="quiet"
                      disabled={
                        sources.length >= 4 ||
                        sources.some((x) => x.url === r.url)
                      }
                      onClick={() =>
                        change({ ...edit, sources: [...sources, r] })
                      }
                    >
                      Include reference
                    </button>
                  </div>
                ))}
              </details>
            )}
            {sources.map((s, i) => (
              <fieldset key={i}>
                <legend>Source {i + 1}</legend>
                <label>
                  HTTPS address
                  <input
                    type="url"
                    maxLength={400}
                    required
                    value={s.url}
                    onChange={(e) => revise(i, { url: e.target.value })}
                  />
                </label>
                <label>
                  Checked on
                  <input
                    type="date"
                    required
                    value={s.date}
                    onChange={(e) => revise(i, { date: e.target.value })}
                  />
                </label>
                <label>
                  What it supports
                  <input
                    required
                    maxLength={500}
                    value={s.claim}
                    onChange={(e) => revise(i, { claim: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="quiet"
                  onClick={() =>
                    change({
                      ...edit,
                      sources: sources.filter((_, j) => i !== j),
                    })
                  }
                >
                  Remove reference
                </button>
              </fieldset>
            ))}
            <div className="actions">
              <button
                className="quiet"
                type="button"
                disabled={busy || sources.length >= 4}
                onClick={() =>
                  change({
                    ...edit,
                    sources: [...sources, { url: "", date: "", claim: "" }],
                  })
                }
              >
                Add source
              </button>
              {dirty ? (
                <button disabled={busy || conflict}>Save brief</button>
              ) : (
                <Link to="?view=Chat">Open chat →</Link>
              )}
            </div>
          </form>
        </>
      )}
      {page === "Chat" && (
        <>
          <section>
            <h2>{data.goal}</h2>
            <p>{data.limits || "No extra constraints recorded."}</p>
            <Link to="?view=Overview">Edit brief</Link>
          </section>
          {questions}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const approved = new FormData(e.currentTarget).getAll("approved");
              if (!approved.length) {
                note("Choose a permitted route first.");
                return;
              }
              lock(true);
              try {
                const job = await request(
                  db,
                  path + "/chat",
                  { briefVersion: version, message, approved },
                  key,
                );
                renew(crypto.randomUUID());
                note("Task " + job.id + " saved.");
                await refresh();
                open("Research");
              } catch (e) {
                note(
                  String(e).includes("409")
                    ? "Request changed or brief out of date. Check Tasks and reload."
                    : "Result unconfirmed. Check Tasks before sending again.",
                );
              } finally {
                lock(false);
              }
            }}
          >
            <label>
              Ask the coordinator
              <textarea
                required
                maxLength={500}
                value={message}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <p>
              This sends the saved brief, including source notes, and this
              message. Add decisions to the brief to carry them forward. Earlier
              chat is excluded.
            </p>
            <fieldset>
              <legend>Allow for this request and fallback</legend>
              {routes.map((r) => (
                <label className="consent" key={r.id}>
                  <input type="checkbox" name="approved" value={r.id} />
                  {describe(r)}
                </label>
              ))}
            </fieldset>
            <button disabled={dirty || busy || !routes.length}>
              Send to coordinator
            </button>
          </form>
          <h2>Recent conversations</h2>
          {history.length === 0 && <p>No coordinator messages yet.</p>}
          {history.map((t) => (
            <section key={t.id}>
              <small>
                BRIEF {t.version} ·{" "}
                {new Date(t.created_at).toLocaleDateString()}
              </small>
              <h3>{t.message}</h3>
              <p>
                {t.analysis?.summary || t.state}{" "}
                {t.version !== version && "· Previous brief"}
              </p>
              {taskLink(t.id)}
            </section>
          ))}
        </>
      )}
      {page === "Research" && (
        <>
          {current && taskLink(current.id)}
          {!a ? (
            <section>
              <h2>
                {!current || current.version !== version
                  ? "No analysis for this brief"
                  : current.state === "complete"
                    ? "Invalid response. Drafting stopped."
                    : "Task " + current.state + " · " + current.reason}
              </h2>
              <Link to="?view=Chat">Go to chat →</Link>
            </section>
          ) : (
            <>
              <section>
                <small>AI ANALYSIS　/　UNVERIFIED</small>
                <h2>{a.summary}</h2>
                <p>{a.feasibility}</p>
                <h3>Assumptions</h3>
                {a.assumptions.length ? (
                  a.assumptions.map((x, i) => <p key={i}>{x}</p>)
                ) : (
                  <p>None reported.</p>
                )}
                <Link to="?view=Overview">Correct the brief →</Link>
              </section>
              {questions}
              <h2>Alternatives</h2>
              {a.alternatives.map((x) => (
                <section key={x.name}>
                  <h3>{x.name}</h3>
                  <p>{x.tradeoff}</p>
                  <span>
                    {x.source === null
                      ? "Unsupported claim · verify before use"
                      : "Suggested reference " +
                        (x.source + 1) +
                        " · check relevance"}
                  </span>
                </section>
              ))}
              <h2>Preliminary roadmap</h2>
              {a.roadmap.map((step, i) => (
                <p key={i}>
                  {i + 1}. {step}
                </p>
              ))}
              {draft && (
                <section>
                  <h2>Initial draft</h2>
                  <p className="whitespace-pre-wrap">{draft}</p>
                </section>
              )}
            </>
          )}
          <h2>Recorded evidence</h2>
          {!data.sources.length && (
            <p>No references supplied. Treat all comparisons as unverified.</p>
          )}
          {data.sources.map((s, i) => (
            <section key={i}>
              <h3>
                {i + 1}. {s.claim}
              </h3>
              <p>
                {s.date} · {s.url}
              </p>
            </section>
          ))}
        </>
      )}
    </>
  );
}
