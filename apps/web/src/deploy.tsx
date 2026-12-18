import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Inbox, Memory } from "@akai/contracts";
import { request } from "./providers";

function download(name: string, value: string) {
  return (
    <a
      download={name}
      href={
        "data:" +
        (name.endsWith(".md") ? "text/markdown" : "application/json") +
        ";charset=utf-8," +
        encodeURIComponent(value)
      }
    >
      Download {name}
    </a>
  );
}
export function Deploy({
  db,
  project,
  page,
}: {
  db: SupabaseClient;
  project: string;
  page: string;
}) {
  const [params, go] = useSearchParams();
  const filter = params.get("status") || "all",
    record = params.get("record");
  const choose = (value: string) => go({ view: page, status: value });
  const [data, set] = useState<Inbox>(),
    [doc, save] = useState<Memory>(),
    [busy, wait] = useState(false),
    [message, note] = useState(""),
    [clean, check] = useState(false);
  const path = "projects/" + project + "/";
  async function run(body?: object, file?: File) {
    wait(true);
    note("");
    try {
      if (file && file.size > 8192) throw Error();
      const result = body
        ? await request(
            db,
            path + "deploy",
            file ? { ...body, report: JSON.parse(await file.text()) } : body,
          )
        : null;
      const box = await request(db, path + "deploy");
      const memory = await request(db, path + "memory");
      set(box);
      save(memory);
      if (result)
        note(
          result.state === "expired"
            ? "Approval expired. Prepare again."
            : result.state === "failed"
              ? "Verification failed. Check the restored release."
              : result.state ||
                (result.verified
                  ? "Memory verified."
                  : result.removed !== undefined
                    ? "Removed " + result.removed + " passages."
                    : "Request saved. Open Approvals to review."),
        );
    } catch {
      note(
        "Could not confirm the result. Refresh and check access, revision, destination and signature before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  return (
    <div className="quality" style={{ overflowWrap: "anywhere", minWidth: 0 }}>
      <h2>{page}</h2>
      {record && data && (
        <p role="status">
          {(page === "Approvals" ? data.decisions : data.releases).some(
            (x) => x.id === record,
          )
            ? "Viewing linked record."
            : "Record unavailable in recent history."}{" "}
          <Link to={"?view=" + page}>Show all</Link>
        </p>
      )}
      <button disabled={busy} onClick={() => void run()}>
        Refresh
      </button>
      <p role="status">{busy ? "Checking release…" : message}</p>
      {page === "Memory" &&
        doc &&
        (doc.body ? (
          <section>
            <h3>PROJECT_KNOWLEDGE.md · v{doc.version}</h3>
            <p>
              {doc.checked
                ? "Read back and verified " +
                  new Date(doc.checked).toLocaleString()
                : "Awaiting readback"}{" "}
              · SHA-256 {doc.sha256}
            </p>
            <p>
              This snapshot records the last successful verification. Check{" "}
              <Link to="?view=Deploy">Deploy</Link> for rollbacks and current
              availability.
            </p>
            {download("PROJECT_KNOWLEDGE.md", doc.body)}
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {doc.body}
            </pre>
            <Link to="?view=Overview">Update project brief →</Link>
          </section>
        ) : (
          <p>Verify a release to create project memory.</p>
        ))}
      {page === "Approvals" && data && (
        <>
          <label>
            Decision status{" "}
            <select value={filter} onChange={(e) => choose(e.target.value)}>
              {["all", "pending", "denied", "consumed", "expired"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <p>
            Latest 30 requests for this project. Approval queues one release.
          </p>
          {!data.decisions.length && (
            <Link to="?view=Deploy">Prepare a request →</Link>
          )}
          {filter !== "all" &&
            !data.decisions.some(
              (d) =>
                (d.state === "pending" && Date.parse(d.expires_at) <= Date.now()
                  ? "expired"
                  : d.state) === filter,
            ) && (
              <p>
                <span>No matching decisions.</span>{" "}
                <button onClick={() => choose("all")}>Clear filters</button>
              </p>
            )}
          {data.decisions.map((d) => {
            if (record && record !== d.id) return null;
            const s = d.scope,
              status =
                d.state === "pending" && Date.parse(d.expires_at) <= Date.now()
                  ? "expired"
                  : d.state;
            if (filter !== "all" && filter !== status) return null;
            return (
              <section key={d.id}>
                <h3>
                  {status} · {s.visibility} · ₹{s.cost}
                </h3>
                <p>
                  {s.origin} · expires {new Date(d.expires_at).toLocaleString()}
                </p>
                <p>Requested by {s.requestedBy}</p>
                <Link to={"?view=Code&artifact=" + s.artifact}>
                  Review ZIP {s.artifact}
                </Link>
                <p>SHA-256 {s.sha256}</p>
                <p>
                  Revision {s.revision} · {s.commit || "Manual ZIP"}
                </p>
                <p>Quality session {s.session}</p>
                <p>
                  Rollback · {s.rollback} {s.prior}
                </p>
                <p>
                  {s.cleanup
                    ? "Allow removal of " +
                      s.passages +
                      " temporary passages after verification."
                    : "Keep temporary passages."}
                </p>
                <small>Decision hash {d.hash}</small>
                <p>{d.reason}</p>
                {status === "pending" && data.owner && (
                  <div className="actions">
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Queue " +
                              s.visibility +
                              " release to " +
                              s.origin +
                              " at ₹0?\n" +
                              s.sha256,
                          )
                        )
                          void run({
                            action: "decide",
                            approval: d.id,
                            hash: d.hash,
                            decision: "approve",
                            reason: "",
                          });
                      }}
                    >
                      Approve and queue
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        const reason = prompt(
                          "Reason for denial (1–240 characters)",
                        )?.trim();
                        if (reason && reason.length <= 240)
                          void run({
                            action: "decide",
                            approval: d.id,
                            hash: d.hash,
                            decision: "deny",
                            reason,
                          });
                      }}
                    >
                      Deny
                    </button>
                  </div>
                )}
                {status === "consumed" && (
                  <Link to="?view=Deploy">View release →</Link>
                )}
              </section>
            );
          })}
        </>
      )}
      {page === "Deploy" && data && (
        <>
          <h3>Release destination</h3>
          {data.target ? (
            <>
              <p>
                {data.target.origin} · {data.target.visibility} · ₹0 declared by
                operator
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={clean}
                  onChange={(e) => check(e.target.checked)}
                />{" "}
                Request cleanup of {data.passages} temporary passages after
                verification
              </label>
              {data.eligible.map((b) => (
                <section key={b.id}>
                  <p>ZIP · {b.sha256}</p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run({
                        action: "prepare",
                        artifact: b.id,
                        cleanup: clean,
                        ...data.target,
                      })
                    }
                  >
                    Request approval
                  </button>
                </section>
              ))}
            </>
          ) : (
            <p>
              Publication paused. Configure a separate zero-cost site and
              verifier.
            </p>
          )}
          {!data.eligible.length && (
            <p>
              No eligible build. <Link to="?view=Tests">Review checks →</Link>
            </p>
          )}
          <Link to="?view=Approvals">Review requests →</Link>
          <h3>Release history</h3>
          {!data.releases.length && <p>No releases queued.</p>}
          {data.releases.map((r) => {
            if (record && record !== r.id) return null;
            const s = data.decisions.find((d) => d.id === r.approval_id)?.scope;
            const act = (action: string) => void run({ action, release: r.id });
            return (
              <section key={r.id}>
                <h3>
                  {r.state} · {r.active ? "active" : "inactive"} ·{" "}
                  {r.visibility}
                </h3>
                <p>
                  {r.active ? (
                    <a href={r.target} target="_blank" rel="noreferrer">
                      {r.target}
                    </a>
                  ) : (
                    r.target
                  )}
                </p>
                <p>
                  Release {r.id} · ZIP {r.evidence.sha256}
                </p>
                <p>Rollback · {r.prior_id || "Take site offline"}</p>
                {r.evidence.failure && <p>{r.evidence.failure}</p>}
                {data.owner && (
                  <>
                    {r.state === "queued" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            "Publish to " +
                              r.target +
                              " with " +
                              r.visibility +
                              " visibility immediately?",
                          ) && act("activate")
                        }
                      >
                        Activate release
                      </button>
                    )}
                    {r.active && r.state === "verifying" && (
                      <>
                        <p>
                          Run runner/live.py before{" "}
                          {new Date(r.evidence.deadline!).toLocaleString()}. The
                          site falls back if verification expires.
                        </p>
                        {download(
                          "live-ticket.json",
                          JSON.stringify({
                            release: r.id,
                            origin: r.target,
                            visibility: r.visibility,
                            revision: r.revision_id,
                            sha256: r.evidence.sha256,
                          }),
                        )}
                        <p>
                          <Link to={"?view=Code&artifact=" + r.artifact_id}>
                            Get matching ZIP →
                          </Link>
                        </p>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const file = (
                              e.currentTarget.elements.namedItem(
                                "receipt",
                              ) as HTMLInputElement
                            ).files?.[0];
                            if (file)
                              void run(
                                { action: "verify", release: r.id },
                                file,
                              );
                          }}
                        >
                          <label>
                            Signed live report
                            <input
                              type="file"
                              name="receipt"
                              accept=".json"
                              required
                            />
                          </label>
                          <button disabled={busy}>Verify report</button>
                        </form>
                      </>
                    )}
                    {r.active && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            r.prior_id
                              ? "Restore " + r.prior_id + "?"
                              : "Take this site offline?",
                          ) && act("revert")
                        }
                      >
                        Roll back
                      </button>
                    )}
                    {r.active &&
                      r.state === "verified" &&
                      doc?.id === r.evidence.memory &&
                      (!doc?.checked ? (
                        <button disabled={busy} onClick={() => act("readback")}>
                          Retry readback
                        </button>
                      ) : (
                        s?.cleanup &&
                        r.evidence.cleared === undefined && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              confirm(
                                "Permanently delete " +
                                  s.passages +
                                  " approved temporary passages?",
                              ) && act("cleanup")
                            }
                          >
                            Clear approved passages
                          </button>
                        )
                      ))}
                  </>
                )}
                {r.evidence.cleared !== undefined && (
                  <p>Cleared {r.evidence.cleared} passages.</p>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
