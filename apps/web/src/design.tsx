import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isInventory,
  layoutSchema,
  type Studio,
  type Layout,
} from "@akai/contracts";
import { prototype } from "./prototype";
import { request } from "./providers";

const portfolioDefaults: Partial<Layout> = {
  inventory: false,
  labels: ["Library search", "Transit map", "About me"],
  portfolio: [
    "Designing useful tools for everyday questions.",
    "A search interface that helps readers locate a book by subject or title.",
    "A mobile route guide with clear transfer steps.",
    "I build accessible web interfaces and test them with keyboard and touch.",
  ],
};
export function Design({
  db,
  project,
}: {
  db: SupabaseClient;
  project: string;
}) {
  const path = "projects/" + project + "/design";
  const [studio, set] = useState<Studio>(),
    [layout, edit] = useState<Layout>(),
    [busy, lock] = useState(false),
    [msg, note] = useState(""),
    [screen, pick] = useState(0),
    [state, change] = useState("normal"),
    [phone, resize] = useState(true);
  async function run(command?: object) {
    lock(true);
    note("");
    try {
      const s: Studio = await request(db, path, command);
      set(s);
      const inventory = isInventory(s.goal);
      edit(
        s.design?.layout || {
          brand: s.name.replace(/[<>]/g, "").slice(0, 26),
          inventory,
          accent: "teal",
          labels: [
            inventory ? "Inventory" : "Records",
            "Item details",
            "Edit item",
          ],
          notes: ["", "", ""],
          ...(/\bportfolio\b/i.test(s.goal) ? portfolioDefaults : {}),
        },
      );
      if (command) note("Saved revision " + s.base?.slice(0, 8));
    } catch {
      note(
        "Could not confirm the change. Check the document version and connection, then reload before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void run();
  }, [project]);
  if (!studio || !layout)
    return <p role="status">{msg || "Loading design…"}</p>;
  if (!studio.ready || !studio.base)
    return (
      <section>
        <h2>Design is paused</h2>
        <Link to="?view=Documents">Validate the current six documents →</Link>
      </section>
    );
  const { base, design } = studio,
    dirty = JSON.stringify(layout) !== JSON.stringify(design?.layout),
    valid = layoutSchema.safeParse(layout).success;
  const patch = (p: Partial<Layout>) => edit({ ...layout, ...p });
  const download = (content: string, mime: string) =>
    "data:" + mime + ";charset=utf-8," + encodeURIComponent(content);
  const { notes, portfolio: publicCopy, ...out } = layout;
  return (
    <div className="studio">
      <small>WORKSPACE 02　/　{base.slice(0, 8)}</small>
      <h2>Design studio</h2>
      <p>{studio.goal}</p>
      <p role="status">{busy ? "Checking design…" : msg}</p>
      <details>
        <summary>Use an AI suggestion</summary>
        <p>
          Optional. In <Link to="?view=Tasks">Tasks</Link>, select Design, add
          your goal to this prompt and choose an eligible private route. Return
          with the completed task ID. Suggestions change the preview only.
        </p>
        <textarea
          readOnly
          aria-label="Suggested prompt"
          value={
            "Suggest a list, details and edit flow. Return only JSON with this structure, using 1–26 characters per label. Set inventory to true for stock tracking. Use teal or indigo. " +
            JSON.stringify({ ...out, notes: ["", "", ""] })
          }
        />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const id = String(new FormData(e.currentTarget).get("task")).trim();
            if (!/^[a-f0-9-]{36}$/.test(id)) {
              note("Enter the full Design task ID.");
              return;
            }
            lock(true);
            try {
              const t = await request(db, "tasks/" + id);
              if (
                t.state !== "complete" ||
                t.project !== project ||
                t.workspace !== 2 ||
                t.checkpoint.revision !== base
              )
                throw Error();
              const suggestion = layoutSchema.parse(JSON.parse(t.output));
              edit({ ...suggestion, notes: layout.notes });
              note("Unverified suggestion. Review before saving.");
            } catch {
              note(
                "Use a completed Design task from this revision with valid layout JSON.",
              );
            } finally {
              lock(false);
            }
          }}
        >
          <label>
            Design task ID
            <input name="task" required />
          </label>
          <button disabled={busy}>Preview suggestion</button>
        </form>
      </details>
      <details>
        <summary>Layout and appearance</summary>
        <p>Choose a starting layout. These examples use fictional records.</p>
        <label>
          Project label
          <input
            value={layout.brand}
            maxLength={26}
            onChange={(e) => patch({ brand: e.target.value })}
          />
        </label>
        <label>
          Data
          <select
            value={
              layout.portfolio
                ? "portfolio"
                : layout.inventory
                  ? "inventory"
                  : "records"
            }
            onChange={(e) =>
              patch(
                e.target.value === "portfolio"
                  ? portfolioDefaults
                  : {
                      inventory: e.target.value === "inventory",
                      portfolio: undefined,
                      labels: [
                        e.target.value === "inventory"
                          ? "Inventory"
                          : "Records",
                        "Item details",
                        "Edit item",
                      ],
                    },
              )
            }
          >
            <option value="portfolio">Static portfolio</option>
            <option value="inventory">Inventory</option>
            <option value="records">Project records</option>
          </select>
        </label>
        <label>
          Accent
          <select
            value={layout.accent}
            onChange={(e) =>
              patch({ accent: e.target.value as Layout["accent"] })
            }
          >
            <option value="teal">Teal</option>
            <option value="indigo">Indigo</option>
          </select>
        </label>
        {layout.portfolio && (
          <>
            <p>
              Replace the sample copy. The title, headings and four fields below
              appear on the site.
            </p>
            {layout.portfolio.map((value, i) => (
              <label key={i}>
                {
                  [
                    "Headline",
                    "First project notes",
                    "Second project notes",
                    "About text",
                  ][i]
                }
                <textarea
                  maxLength={240}
                  value={value}
                  onChange={(e) => {
                    const copy = [...layout.portfolio!] as NonNullable<
                      Layout["portfolio"]
                    >;
                    copy[i] = e.target.value;
                    patch({ portfolio: copy });
                  }}
                />
              </label>
            ))}
          </>
        )}
        {layout.labels.map((name, i) => (
          <label key={i}>
            {layout.portfolio ? "Heading" : "Screen"} {i + 1}
            <input
              maxLength={26}
              value={name}
              onChange={(e) => {
                const labels = layout.labels.slice() as Layout["labels"];
                labels[i] = e.target.value;
                patch({ labels });
              }}
            />
          </label>
        ))}
      </details>
      <div className="controls">
        <label>
          Start screen
          <select value={screen} onChange={(e) => pick(Number(e.target.value))}>
            {layout.labels.map((x, i) => (
              <option key={i} value={i}>
                {layout.portfolio ? ["Intro", "Work", "About"][i] : x}
              </option>
            ))}
          </select>
        </label>
        <label>
          Viewport
          <select
            value={phone ? "phone" : "desktop"}
            onChange={(e) => resize(e.target.value === "phone")}
          >
            <option value="phone">Phone</option>
            <option value="desktop">Desktop</option>
          </select>
        </label>
        {!layout.portfolio && (
          <label>
            State
            <select value={state} onChange={(e) => change(e.target.value)}>
              {["normal", "empty", "loading", "error"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="viewport">
        <iframe
          sandbox="allow-scripts allow-forms"
          title="Linked design preview"
          width={phone ? 390 : 1040}
          height={812}
          style={{ maxWidth: phone ? "100%" : "none" }}
          srcDoc={prototype(layout, screen, state, base)}
        />
      </div>
      <p>
        {layout.portfolio
          ? "Follow each section link and expand both projects."
          : "Open a row to inspect it. Changes to sample records last until the preview reloads."}
      </p>
      <label>
        Review notes for {layout.labels[screen]}
        <textarea
          maxLength={600}
          value={notes[screen]}
          onChange={(e) => {
            const n = notes.slice() as Layout["notes"];
            n[screen] = e.target.value;
            patch({ notes: n });
          }}
        />
      </label>
      {!valid && (
        <p>
          Enter three different screen names and a project label without angle
          brackets.
        </p>
      )}
      <button
        disabled={busy || !dirty || !valid}
        onClick={() => void run({ action: "save", base, layout })}
      >
        Save design draft
      </button>
      {dirty && (
        <p>
          Save changes before approval or export. A new draft pauses downstream
          work.
        </p>
      )}
      {!dirty && design && (
        <>
          <section>
            <h3>Handoff · {design.status}</h3>
            <p>
              Check all three screens in both sizes before approving a direct
              design. Approval unlocks the development gate for this revision.
            </p>
            <div className="actions">
              {design.status !== "direct" && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Use the direct design for this revision and release the development gate?",
                      )
                    )
                      void run({ action: "direct", base });
                  }}
                >
                  Approve direct design
                </button>
              )}
              <a
                download="prototype.html"
                href={download(
                  prototype(layout, 0, "normal", base),
                  "text/html",
                )}
              >
                Download interactive HTML
              </a>
            </div>
          </section>
          <details>
            <summary>Editable Figma design</summary>
            <p>
              The plugin creates six frames in the active file. Export includes
              only labels, layout choices and revision ID. It excludes notes and
              project data. Use a dedicated file you can edit.
            </p>
            <a
              download="layout.json"
              href={download(
                JSON.stringify({ ...out, revision: base }),
                "application/json",
              )}
            >
              Download plugin layout
            </a>
            {design.link && (
              <p>
                <a href={design.link} target="_blank" rel="noreferrer">
                  Open verified frames ↗
                </a>{" "}
                · Version {design.version}
              </p>
            )}
            {!studio.configured ? (
              <p>
                Verification unavailable. The owner must configure the project,
                file and scoped read token. No screenshot can unlock this path.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run({
                    action: "figma",
                    base,
                    consent: true,
                    url: f.get("url"),
                    ids: f.get("ids"),
                  });
                }}
              >
                <label>
                  First desktop frame link
                  <input name="url" required type="url" />
                </label>
                <label>
                  Six node IDs from plugin
                  <input name="ids" required />
                </label>
                <label className="consent">
                  <input type="checkbox" required />
                  Allow a file_content:read request for these six nodes. If
                  verified, approve this Figma revision for development.
                </label>
                <button disabled={busy}>Verify and approve</button>
              </form>
            )}
            {design.status === "figma" && (
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Unlink the active design and pause development? Older revisions and the server token remain.",
                    )
                  )
                    void run({ action: "disconnect", base });
                }}
              >
                Unlink design
              </button>
            )}
          </details>
        </>
      )}
      <details>
        <summary>Recent design revisions</summary>
        {studio.history.map((h) => (
          <p key={h.id}>
            {h.id} · {h.status} · {new Date(h.created_at).toLocaleString()}
          </p>
        ))}
      </details>
    </div>
  );
}
