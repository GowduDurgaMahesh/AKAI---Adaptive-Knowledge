import { Inspector } from "./inspector";
import { draftFor } from "./drafts";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { specs, sections, type Edition, type Passage } from "@akai/contracts";
import { request } from "./providers";

export function Library({
  db,
  project,
  knowledge,
}: {
  db: SupabaseClient;
  project: string;
  knowledge: boolean;
}) {
  const cache = draftFor(project);
  const root = "projects/" + project + "/",
    dp = root + "documents",
    kp = root + "knowledge";
  const [e, set] = useState<Edition>(),
    [old, compare] = useState<Edition>(),
    [index, pick] = useState(knowledge ? 0 : (cache.doc?.index ?? 0)),
    [body, edit] = useState<string | undefined>(
      knowledge ? undefined : cache.doc?.body,
    ),
    [busy, lock] = useState(false),
    [msg, note] = useState(""),
    [items, list] = useState<Passage[]>([]),
    [query, search] = useState(""),
    [page, mov] = useState(0),
    [text, preview] = useState(""),
    [origin, setOrigin] = useState("");
  async function work(fn: () => Promise<void>) {
    lock(true);
    note("");
    try {
      await fn();
    } catch (err) {
      if (!knowledge && cache.doc && String(err).includes("409")) {
        try {
          set(await request(db, dp));
          note(
            "Server revision changed. Compare the saved text and your draft.",
          );
        } catch {
          note("Draft retained. Reconnect before saving.");
        }
        return;
      }
      note(
        String(err).includes("409")
          ? "Check the latest brief, research and unresolved issues. Copy unsaved edits before reloading."
          : "Action unavailable. Check access, input and server configuration.",
      );
    } finally {
      lock(false);
    }
  }
  async function find(q: string, offset = 0) {
    const r = await request(
      db,
      kp + "?q=" + encodeURIComponent(q) + "&offset=" + offset,
    );
    list(r.items);
    mov(offset);
    search(q);
  }
  async function refresh() {
    set(await request(db, dp));
    if (knowledge) await find(query, page);
  }
  useEffect(() => {
    void work(refresh);
  }, [project, knowledge]);
  if (!e)
    return (
      <p role="status">
        {msg || "Loading project…"}{" "}
        {msg && <button onClick={() => void work(refresh)}>Retry</button>}
      </p>
    );
  const file = e.docs[index],
    spec = specs[index];
  const save = (action: string) =>
    work(async () => {
      const next = await request(db, dp, {
        action,
        base: e.base,
        ...(action === "edit" ? { index, body } : {}),
      });
      set(next);
      delete cache.doc;
      edit(undefined);
      compare(undefined);
      note(
        next.ready
          ? "Revision validated."
          : "Revision saved. Review the six documents together.",
      );
    });
  const stale = !knowledge && !!cache.doc && cache.doc.base !== e.base;
  const blocked = !e.current || !!e.issues.length || !!e.conflicts;
  const before = old?.docs[index]?.body;
  return (
    <div className="spec">
      <small>
        {knowledge ? "PROJECT KNOWLEDGE" : "SPECIFICATIONS"}　/　BRIEF {e.brief}
      </small>
      <h2>{knowledge ? "Knowledge" : "Documents"}</h2>
      <p role="status">{busy ? "Working…" : msg}</p>
      {!knowledge && (
        <>
          <section>
            <h3>
              {e.ready
                ? "Ready for design"
                : e.base
                  ? "Review required"
                  : "Awaiting research"}
            </h3>
            <p>
              {e.base
                ? "Revision " + e.base.slice(0, 8)
                : "Resolve material questions in Chat to generate the six drafts."}
            </p>
            {e.conflicts > 0 && (
              <p>
                <Link to="?view=Knowledge">{e.conflicts} open disputes →</Link>
              </p>
            )}
            {e.issues.map((x) => (
              <button
                key={x}
                className="quiet"
                disabled={body !== undefined}
                onClick={() =>
                  pick(specs.findIndex((s) => x.startsWith(s.name)))
                }
              >
                {x}
              </button>
            ))}
            {!e.current && (
              <>
                <p>
                  Generation needs a completed coordinator comparison for this
                  brief. Earlier revisions remain readable. The proposed web
                  stack and record model need project-specific review.
                </p>
                <button
                  disabled={busy || body !== undefined}
                  onClick={() => save("generate")}
                >
                  Generate six drafts
                </button>
              </>
            )}
            {e.current && !e.ready && (
              <>
                <p>
                  Review scope, assumptions, access rules and checks across all
                  six files. Validation checks structure. You confirm that the
                  decisions agree.
                </p>
                <button
                  disabled={busy || blocked || body !== undefined}
                  onClick={() => save("validate")}
                >
                  Validate reviewed set
                </button>
              </>
            )}
          </section>
          {body !== undefined && cache.doc && (
            <section>
              <h3>Unsaved draft · {spec.name}</h3>
              <p>Kept in this tab until reload, sign-out or access removal.</p>
              {!file && (
                <button
                  onClick={() => {
                    if (confirm("Discard unsaved changes?")) {
                      delete cache.doc;
                      edit(undefined);
                    }
                  }}
                >
                  Discard draft
                </button>
              )}
              {stale && (
                <>
                  <h3>Latest saved text</h3>
                  <pre>{file?.body || "No current file"}</pre>
                  <h3>Your draft</h3>
                  <pre>{body}</pre>
                  <button
                    disabled={!file || !e.current}
                    onClick={() => {
                      cache.doc = { base: e.base, index, body };
                      set({ ...e });
                      note("Review your edits before saving.");
                    }}
                  >
                    Reapply draft to current revision
                  </button>
                </>
              )}
            </section>
          )}
          {file && (
            <>
              <label>
                Document
                <select
                  value={index}
                  disabled={body !== undefined || busy}
                  onChange={(x) => pick(+x.target.value)}
                >
                  {specs.map((s, i) => (
                    <option value={i} key={s.kind}>
                      {s.name} · v{e.docs[i]?.version}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                W{spec.owner} ·{" "}
                {index
                  ? "Depends on " +
                    specs
                      .slice(0, index)
                      .map((x) => x.kind)
                      .join(", ")
                  : "Based on the saved brief and research"}
              </p>
              <div className="actions">
                {body === undefined ? (
                  <button
                    disabled={busy || !e.current}
                    onClick={() => edit(file.body)}
                  >
                    Edit document
                  </button>
                ) : (
                  <>
                    <button
                      disabled={
                        busy || stale || !e.current || body === file.body
                      }
                      onClick={() => save("edit")}
                    >
                      Save revision
                    </button>
                    <button
                      className="quiet"
                      onClick={() => {
                        if (
                          body === file.body ||
                          confirm("Discard unsaved changes?")
                        ) {
                          delete cache.doc;
                          edit(undefined);
                        }
                      }}
                    >
                      Discard
                    </button>
                  </>
                )}
                <a
                  href={
                    "data:text/markdown;charset=utf-8," +
                    encodeURIComponent(file.body)
                  }
                  download={spec.name}
                >
                  Download Markdown
                </a>
              </div>
              {body !== undefined ? (
                <>
                  <label>
                    Markdown
                    <textarea
                      className="editor"
                      maxLength={24000}
                      value={body}
                      disabled={busy}
                      onChange={(x) => {
                        const value = x.target.value;
                        edit(value);
                        if (value === file.body) delete cache.doc;
                        else
                          cache.doc = {
                            base: cache.doc?.base ?? e.base,
                            index,
                            body: value,
                          };
                      }}
                    />
                  </label>
                  {sections(index, body)
                    .filter((x) => !x.ok)
                    .map((x) => (
                      <p key={x.title}>Missing or incomplete · {x.title}</p>
                    ))}
                </>
              ) : (
                <>
                  <label>
                    Compare with
                    <select
                      disabled={busy}
                      value={old?.revision || ""}
                      onChange={(x) => {
                        const id = x.target.value;
                        if (!id) return compare(undefined);
                        void work(async () =>
                          compare(await request(db, dp + "?revision=" + id)),
                        );
                      }}
                    >
                      <option value="">Current revision only</option>
                      {e.history
                        .filter((r) => r.id !== e.base)
                        .map((r) => (
                          <option value={r.id} key={r.id}>
                            {new Date(r.created_at).toLocaleString()} ·{" "}
                            {r.id.slice(0, 8)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div className="compare-grid">
                    {before !== undefined && (
                      <section>
                        <h3>
                          {before === file.body
                            ? "No changes in this file"
                            : "Earlier version"}
                        </h3>
                        {before !== file.body && (
                          <pre tabIndex={0}>{before}</pre>
                        )}
                      </section>
                    )}
                    <section>
                      <h3>Current version</h3>
                      <pre tabIndex={0}>{file.body}</pre>
                    </section>
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
      {knowledge && (
        <>
          <p>
            Import reference text only. Material stays in this project and is
            never executed or automatically sent to providers.
          </p>
          {!e.base ? (
            <Link to="?view=Documents">Create the six drafts first →</Link>
          ) : (
            <details>
              <summary>Import a source</summary>
              <form
                onSubmit={(x) => {
                  x.preventDefault();
                  const f = new FormData(x.currentTarget);
                  void work(async () => {
                    const r = await request(db, kp, {
                      action: "import",
                      base: e.base,
                      origin,
                      text,
                      version: f.get("version"),
                      index,
                    });
                    await find("");
                    note(
                      r.duplicate
                        ? "Already imported. Original source retained."
                        : "Imported as unverified evidence.",
                    );
                    preview("");
                    setOrigin("");
                  });
                }}
              >
                <label>
                  Decision
                  <select value={index} onChange={(x) => pick(+x.target.value)}>
                    {specs.map((s, i) => (
                      <option key={s.kind} value={i}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Plain text or Markdown file
                  <input
                    type="file"
                    accept=".md,.txt"
                    onChange={async (x) => {
                      const f = x.target.files?.[0];
                      if (!f) return;
                      preview("");
                      if (f.size > 96000 || !/[.](md|txt)$/i.test(f.name)) {
                        note("Choose a small Markdown or text file.");
                        return;
                      }
                      await work(async () => {
                        const content = await f.text();
                        if (content.length > 24000 || content.includes("\0"))
                          throw Error();
                        preview(content);
                        setOrigin(f.name);
                      });
                    }}
                  />
                </label>
                <label>
                  Origin or public URL
                  <input
                    required
                    maxLength={200}
                    value={origin}
                    onChange={(x) => setOrigin(x.target.value)}
                  />
                </label>
                <label>
                  Source version or date
                  <input name="version" required maxLength={200} />
                </label>
                <label>
                  Review or paste text
                  <textarea
                    required
                    minLength={8}
                    maxLength={24000}
                    value={text}
                    onChange={(x) => preview(x.target.value)}
                  />
                </label>
                <button disabled={busy}>Import reviewed text</button>
              </form>
            </details>
          )}
          <form
            onSubmit={(x) => {
              x.preventDefault();
              void work(() => find(query));
            }}
          >
            <label>
              Search passages
              <input
                maxLength={150}
                value={query}
                onChange={(x) => search(x.target.value)}
              />
            </label>
            <div className="actions">
              <button disabled={busy}>Search</button>
              <button
                type="button"
                className="quiet"
                disabled={busy}
                onClick={() => work(() => find(""))}
              >
                Clear filters
              </button>
            </div>
          </form>
          {e.conflicts > 0 && (
            <p role="alert">
              Review disputed decisions with the coordinator before validating
              again. <Link to="?view=Chat">Open chat →</Link>
            </p>
          )}
          {!items.length && <p>No matching passages.</p>}
          {items.map((r) => (
            <section key={r.id + r.ordinal}>
              <small>
                {r.topic} · {r.state}
              </small>
              <h3>{r.origin}</h3>
              <span>
                {r.version} · Imported {new Date(r.date).toLocaleDateString()} ·
                Passage {r.ordinal}
              </span>
              <p>{r.body}</p>
              <Inspector
                id={"source-" + r.id + "-" + r.ordinal}
                title="Source details"
              >
                <h3>{r.origin}</h3>
                <p>
                  {r.topic} · {r.state} · v{r.version}
                </p>
                <p>{r.body}</p>
                <h3>Source digest</h3>
                <code>{r.digest}</code>
              </Inspector>{" "}
              {r.gap && <p>Latest review · {r.gap}</p>}
              <button
                className="quiet"
                disabled={busy}
                onClick={() => {
                  const action =
                    r.state === "conflicting" ? "resolve" : "dispute";
                  const reason = prompt(
                    action === "resolve"
                      ? "What decision resolves this conflict?"
                      : "Which claim is disputed and why?",
                  );
                  if (!reason) return;
                  if (reason.trim().length < 8 || reason.length > 200) {
                    note("Enter 8–200 characters.");
                    return;
                  }
                  void work(async () => {
                    await request(db, kp, {
                      action,
                      base: e.base,
                      source: r.id,
                      reason,
                    });
                    await refresh();
                    note(
                      "Decision recorded. Review the documents before continuing.",
                    );
                  });
                }}
              >
                {r.state === "conflicting"
                  ? "Record resolution"
                  : "Flag conflict"}
              </button>
            </section>
          ))}
          {page > 0 && (
            <button
              disabled={busy}
              onClick={() => work(() => find(query, page - 50))}
            >
              Previous
            </button>
          )}
          {items.length === 50 && (
            <button
              disabled={busy}
              onClick={() => work(() => find(query, page + 50))}
            >
              Next
            </button>
          )}
        </>
      )}
    </div>
  );
}
