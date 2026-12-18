import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  archive,
  digest,
  type CodeState,
  type Comparison,
} from "@akai/contracts";
import { request } from "./providers";
export function Code({ db, project }: { db: SupabaseClient; project: string }) {
  const path = "projects/" + project + "/code";
  const [params, go] = useSearchParams();
  const [state, set] = useState<CodeState>(),
    [msg, note] = useState(""),
    [task, input] = useState(""),
    [busy, lock] = useState(false),
    [repo, choose] = useState(""),
    [diff, compare] = useState<Comparison & { artifact: string }>(),
    [automatic, mode] = useState(false);
  const id = params.get("artifact");
  const item = id ? state?.items.find((x) => x.id === id) : state?.items[0];
  const scope = { base: state?.base, artifact: item?.id };
  async function work(fn: () => Promise<void>) {
    lock(true);
    note("");
    try {
      await fn();
    } catch (e) {
      note(
        String(e).includes("409")
          ? "Revision changed or delivery is locked. Refresh and inspect the branch before retrying."
          : "Cannot confirm this operation. Check inputs and access. For GitHub, inspect the branch and pull requests before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  async function load() {
    const data: CodeState = await request(db, path);
    set(data);
    choose(data.repos[0] || "");
    compare(undefined);
  }
  useEffect(() => {
    void work(load);
  }, [project]);
  function pick(value: string) {
    compare(undefined);
    go({ view: "Code", artifact: value });
  }
  if (!state)
    return (
      <p role="status">
        {msg || "Loading source files…"}{" "}
        {msg && <button onClick={() => void work(load)}>Retry</button>}
      </p>
    );
  const current = state.ready && state.base === item?.revision;
  const file = params.get("file") || "index.html";
  const active = item && Object.hasOwn(item.files, file) ? file : "index.html";
  const earlier = state.items.find(
    (b) => b.id === params.get("against") && b.id !== item?.id,
  );
  const select = (name: string) => {
    const next = new URLSearchParams(params);
    next.set("file", name);
    go(next);
  };

  return (
    <div className="source">
      <small>WORKSPACE 03　/　DEVELOPMENT</small>
      <h2>Source files</h2>
      <p>
        Generate a browser app from the approved layout. Portfolio pages are
        static. Records stay on this device. Shared accounts and hosted storage
        are outside this starter.
      </p>
      <p role="status">{busy ? "Checking…" : msg}</p>
      {!state.ready ? (
        <Link to="?view=Design">Review the approved design first →</Link>
      ) : (
        <>
          <details>
            <summary>Optional AI file · manual only</summary>
            <p>
              In Tasks, choose Development and request one JSON object
              containing path and content. Use extras/report.py or another
              simple filename under extras with extension js, ts, py, css or
              txt. Review output before running it. The file is never imported
              or pushed.
            </p>
            <label>
              Completed task ID
              <input
                value={task}
                onChange={(e) => input(e.target.value.trim())}
              />
            </label>
          </details>
          <div className="actions">
            <button
              disabled={busy}
              onClick={() =>
                work(async () => {
                  const result = await request(db, path, {
                    action: "build",
                    base: state.base,
                    ...(task ? { task } : {}),
                  });
                  await load();
                  pick(result.id);
                  mode(false);
                  note("Source ready. No repository changes.");
                })
              }
            >
              {task ? "Build with isolated file" : "Build source"}
            </button>
            <button
              className="quiet"
              disabled={busy}
              onClick={() => work(load)}
            >
              Refresh
            </button>
          </div>
        </>
      )}
      {state.items.length > 0 && (
        <label>
          Saved build
          <select
            disabled={busy}
            value={item?.id || ""}
            onChange={(e) => pick(e.target.value)}
          >
            {!item && <option value="">Select a build</option>}
            {state.items.map((x) => (
              <option key={x.id} value={x.id}>
                {x.sha256.slice(0, 12)} · {new Date(x.created).toLocaleString()}
              </option>
            ))}
          </select>
        </label>
      )}
      {item && (
        <>
          <section>
            <small>
              {current ? "CURRENT" : "HISTORICAL"}　/　
              {item.manualOnly ? "MANUAL ONLY" : "SOURCE ZIP"}
            </small>
            <h3>Revision {item.revision.slice(0, 8)}</h3>
            <p>
              SHA-256 <code>{item.sha256}</code>
            </p>
            <h3>Basic file checks</h3>
            {item.checks.map((x) => (
              <div key={x}>✓ {x}</div>
            ))}
            <p>Open Tests for runtime and security evidence.</p>
            <div className="actions">
              <button
                disabled={busy}
                onClick={() =>
                  work(async () => {
                    const bytes = archive(item.files);
                    if ((await digest(bytes)) !== item.sha256) {
                      note("Hash mismatch. Download stopped.");
                      return;
                    }
                    const link = document.createElement("a");
                    link.href = URL.createObjectURL(
                      new Blob([new Uint8Array(bytes)], {
                        type: "application/zip",
                      }),
                    );
                    link.download = "AKAI-" + item.sha256.slice(0, 12) + ".zip";
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
                    note("ZIP hash verified.");
                  })
                }
              >
                Download ZIP
              </button>
              <button
                className="quiet"
                disabled={busy}
                onClick={() =>
                  work(async () => {
                    await navigator.clipboard.writeText(
                      JSON.stringify({
                        project,
                        revision: item.revision,
                        artifact: item.id,
                        sha256: item.sha256,
                        commit: item.delivery?.commit,
                      }),
                    );
                    note("Testing reference copied.");
                  })
                }
              >
                Copy test reference
              </button>
              <Link to={"?view=Tests&artifact=" + item.id}>Open tests →</Link>
            </div>
          </section>
          <div className="actions">
            {Object.keys(item.files)
              .sort()
              .map((x) => (
                <button
                  className={x === active ? "" : "quiet"}
                  key={x}
                  aria-pressed={active === x}
                  onClick={() => select(x)}
                >
                  {x}
                </button>
              ))}
          </div>
          <h3>{active}</h3>
          {state.items.length > 1 && (
            <label>
              Compare file with
              <select
                value={earlier?.id || ""}
                onChange={(e) => {
                  const next = new URLSearchParams(params);
                  if (e.target.value) next.set("against", e.target.value);
                  else next.delete("against");
                  go(next);
                }}
              >
                <option value="">Selected build only</option>
                {state.items
                  .filter((b) => b.id !== item.id)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.id.slice(0, 8)} · {b.sha256.slice(0, 12)}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {earlier && (
            <p role="status">
              {earlier.files[active] === item.files[active]
                ? "Identical file"
                : "File contents differ"}
            </p>
          )}
          <div className="compare-grid">
            {earlier && (
              <div>
                <h3>Comparison build</h3>
                <pre tabIndex={0}>{earlier.files[active] ?? "File absent"}</pre>
              </div>
            )}
            <div>
              {earlier && <h3>Selected build</h3>}
              <pre tabIndex={0}>{item.files[active]}</pre>
            </div>
          </div>
          <div className="actions">
            <button
              className="quiet"
              onClick={() =>
                work(async () => {
                  await navigator.clipboard.writeText(item.files[active]);
                  note("File copied.");
                })
              }
            >
              Copy file
            </button>
            <a
              download={active.split("/").pop()}
              href={
                "data:text/plain;charset=utf-8," +
                encodeURIComponent(item.files[active])
              }
            >
              Download file
            </a>
          </div>
          {item.delivery ? (
            <section>
              <h3>Review changes</h3>
              <p>
                {item.delivery.branch} · {item.delivery.commit}
              </p>
              <a
                href={item.delivery.url + "/files"}
                target="_blank"
                rel="noreferrer"
              >
                Open pull request diff →
              </a>
            </section>
          ) : (
            current &&
            !item.manualOnly && (
              <section>
                <h3>Repository delivery</h3>
                <label>
                  Mode
                  <select
                    disabled={busy}
                    value={automatic ? "auto" : "manual"}
                    onChange={(e) => {
                      mode(e.target.value === "auto");
                      compare(undefined);
                    }}
                  >
                    <option value="manual">Manual · files only</option>
                    <option value="auto">
                      Automatic · branch and pull request
                    </option>
                  </select>
                </label>
                {!automatic ? (
                  <p>Manual delivery makes no GitHub writes.</p>
                ) : !state.repos.length ? (
                  <p>
                    Automatic mode needs an owner-authorized private GitHub App
                    target. Manual downloads remain available.
                  </p>
                ) : (
                  <>
                    <label>
                      Private repository
                      <select
                        disabled={busy}
                        value={repo}
                        onChange={(e) => {
                          choose(e.target.value);
                          compare(undefined);
                        }}
                      >
                        {state.repos.map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      disabled={busy}
                      onClick={() =>
                        work(async () => {
                          compare(undefined);
                          compare({
                            ...(await request(db, path, {
                              ...scope,
                              action: "preview",
                              repo,
                            })),
                            artifact: item.id,
                          });
                        })
                      }
                    >
                      Compare base
                    </button>
                    {diff &&
                      diff.repo === repo &&
                      diff.artifact === item.id && (
                        <>
                          <p>
                            {diff.base} · {diff.expected}
                          </p>
                          <p>New branch · {diff.branch}</p>
                          <pre tabIndex={0}>{diff.diff}</pre>
                          <button
                            disabled={busy}
                            onClick={() =>
                              work(async () => {
                                if (
                                  !confirm(
                                    "Create " +
                                      diff.branch +
                                      " and open a pull request in " +
                                      repo +
                                      "? This adds the four files shown. No merge or deployment.",
                                  )
                                )
                                  return;
                                await request(db, path, {
                                  ...scope,
                                  action: "apply",
                                  repo,
                                  expected: diff.expected,
                                  confirm: true,
                                });
                                await load();
                                note("Pull request saved.");
                              })
                            }
                          >
                            Create branch and pull request
                          </button>
                        </>
                      )}
                  </>
                )}
              </section>
            )
          )}
        </>
      )}
    </div>
  );
}
