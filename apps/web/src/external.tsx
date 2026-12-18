import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { request } from "./providers";
const instructions: Record<string, string> = {
  github:
    "Install the GitHub App on a dedicated private repository. Configure GITHUB_TARGETS. The test checks repository identity with read access. Code delivery requires its own confirmation.",
  figma:
    "Configure a project, file key and read token on the API. The test reads the document root. Design verification reads the selected nodes.",
  rest: "Register a zero-cost HTTPS JSON endpoint in INTEGRATION_TARGETS. The test sends a GET request.",
  oauth:
    "Authorize with the provider and configure a read-only access token on the server. The test reads the configured account endpoint. Renew expired tokens there.",
  mcp: "Configure a trusted HTTPS MCP endpoint with a bearer token. The test sends initialize and checks its JSON reply. Tool execution is disabled.",
  local:
    "Optional. Configure your own authenticated HTTPS relay. The test reads a health response only. Ordinary browser use needs no local service.",
};
type Item = {
  id: string;
  prefix: string;
  expires_at: string;
  revoked_at: string | null;
  workspace: number;
  calls: number;
  request_limit: number;
  last_used_at: string | null;
  connection_id: string | null;
  scopes: string[];
};
type Panel = {
  keys: Item[];
  master: Item | null;
  fresh: boolean;
  links: {
    id: string;
    kind: string;
    affected: number;
    state: string;
    binding: string;
    verified_at: string;
  }[];
  options: { kind: string; label?: string; binding?: string }[];
};
const date = (v: string) => new Date(v).toLocaleString();
export function External({
  db,
  projects,
  tools,
}: {
  db: SupabaseClient;
  projects: { name: string; id: string }[];
  tools: boolean;
}) {
  const [q, set] = useSearchParams();
  const project =
    projects.find((x) => x.id === q.get("project"))?.id || projects[0]?.id;
  const view = q.get("view") || "Overview";
  return (
    <>
      <Link to="/projects">← Projects</Link>
      <h1>{tools ? "Integrations" : "API keys"}</h1>
      {!project ? (
        <p>Create a project first.</p>
      ) : (
        <>
          <label>
            Project
            <select
              value={project}
              onChange={(e) => set({ project: e.target.value, view })}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-4">
            <Link
              to={"/projects/" + project + "?view=" + encodeURIComponent(view)}
            >
              Return to workspace
            </Link>
            <Link
              to={
                "/settings/" +
                (tools ? "keys" : "integrations") +
                "?" +
                new URLSearchParams({ project, view })
              }
            >
              {tools ? "API keys" : "Integrations"}
            </Link>
          </div>
          <Controls
            db={db}
            project={project}
            tools={tools}
            key={project + tools}
          />
        </>
      )}
    </>
  );
}
function Controls({
  db,
  project,
  tools,
}: {
  db: SupabaseClient;
  project: string;
  tools: boolean;
}) {
  const [data, set] = useState<Panel>(),
    [busy, wait] = useState(false),
    [secret, reveal] = useState(""),
    [message, note] = useState("");
  const path = "projects/" + project + "/access";
  async function run(body?: object) {
    wait(true);
    note("");
    try {
      if (body) {
        const result = await request(db, path, body);
        if (result.key) reveal(result.key);
        note(result.valid ? "Master key verified." : "Saved.");
      }
      set(await request(db, path));
    } catch (e) {
      note(
        String(e).includes("403")
          ? "Access denied. Sign out and sign in again for fresh owner access."
          : "Could not confirm this request. Refresh before retrying. Check the target, permissions and server secrets.",
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  const active =
    data?.links.filter(
      (x) =>
        x.state === "connected" &&
        data.options.some((o) => o.kind === x.kind && o.binding === x.binding),
    ) || [];
  return (
    <>
      <p role="status">{busy ? "Checking access…" : message}</p>
      {secret ? (
        <section>
          <h2>Save this key now</h2>
          <p>Shown once. Keep it outside the browser and repository.</p>
          <code>{secret}</code>
          <div className="flex flex-wrap gap-3 mt-4">
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(secret);
                  note("Copied.");
                } catch {
                  note("Select and copy the key manually.");
                }
              }}
            >
              Copy key
            </button>
            <button
              onClick={() => {
                reveal("");
                note("");
              }}
            >
              Close and hide
            </button>
          </div>
        </section>
      ) : (
        <>
          <button disabled={busy} onClick={() => void run()}>
            Refresh access
          </button>
          {data &&
            (tools ? (
              data.options.map((o) => {
                const link = data.links.find(
                  (x) => x.kind === o.kind && x.state === "connected",
                );
                return (
                  <section key={o.kind}>
                    <small>{o.kind.toUpperCase()}</small>
                    <h2>
                      {!o.label
                        ? "Setup required"
                        : !link
                          ? "Disconnected"
                          : link.binding === o.binding
                            ? "Connected"
                            : "Configuration changed"}
                    </h2>
                    <p>{instructions[o.kind]}</p>
                    {link && (
                      <p>
                        Last verified {date(link.verified_at)} · {link.affected}{" "}
                        unfinished tasks
                      </p>
                    )}
                    {o.label && (
                      <form
                        key={link?.verified_at || "new"}
                        onSubmit={(e) => {
                          e.preventDefault();
                          void run({
                            action: "connect",
                            kind: o.kind,
                            binding: o.binding,
                            consent: true,
                          });
                        }}
                      >
                        <label className="consent">
                          <input type="checkbox" required />
                          Allow this test for {o.label}
                        </label>
                        <button
                          disabled={
                            busy || (!!link && link.binding !== o.binding)
                          }
                        >
                          {link ? "Test again" : "Connect and test"}
                        </button>
                      </form>
                    )}
                    {link && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              "Disconnect " +
                                o.kind +
                                " and revoke its linked keys? " +
                                link.affected +
                                " unfinished tasks. Already dispatched requests cannot be recalled.",
                            )
                          )
                            void run({ action: "disconnect", kind: o.kind });
                        }}
                      >
                        Disconnect
                      </button>
                    )}
                  </section>
                );
              })
            ) : (
              <>
                <p>
                  Client endpoint · <code>/api/v1/external/{project}</code>
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget),
                      scopes = f.getAll("scope");
                    if (!scopes.length) {
                      note("Select at least one action.");
                      return;
                    }
                    void run({
                      action: "issueKey",
                      workspace: Number(f.get("workspace")),
                      connection: f.get("connection") || null,
                      days: Number(f.get("days")),
                      limit: Number(f.get("limit")),
                      scopes,
                    });
                  }}
                >
                  <h2>New client key</h2>
                  <label>
                    Workspace
                    <select name="workspace">
                      {[
                        "Coordinator",
                        "Design",
                        "Code",
                        "Tests",
                        "Security",
                        "Deployment",
                      ].map((x, i) => (
                        <option key={x} value={i + 1}>
                          {i + 1} · {x}
                        </option>
                      ))}
                    </select>
                  </label>
                  <fieldset>
                    <legend>Allowed actions</legend>
                    {["submit", "status", "resume", "knowledge"].map((x) => (
                      <label className="consent" key={x}>
                        <input
                          type="checkbox"
                          name="scope"
                          value={x}
                          defaultChecked={x === "status"}
                        />
                        {x === "knowledge"
                          ? "knowledge · read verified project memory"
                          : x}
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    Lifetime request limit
                    <input
                      name="limit"
                      type="number"
                      min="1"
                      max="10000"
                      defaultValue="100"
                      required
                    />
                  </label>
                  <label>
                    Days until expiry
                    <input
                      name="days"
                      type="number"
                      min="1"
                      max="90"
                      defaultValue="7"
                      required
                    />
                  </label>
                  <label>
                    Require connection
                    <select name="connection">
                      <option value="">Independent</option>
                      {active.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.kind}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button disabled={busy}>Create client key</button>
                </form>
                <h2>Client usage</h2>
                {!data.keys.length && <p>No keys issued for this project.</p>}
                {data.keys.map((k) => (
                  <section key={k.id}>
                    <code>{k.prefix}…</code>
                    <p>
                      Workspace {k.workspace} · {k.scopes.join(", ")} ·{" "}
                      {data.links.find((l) => l.id === k.connection_id)?.kind ||
                        "Independent"}
                    </p>
                    <p>
                      {k.calls} / {k.request_limit} requests ·{" "}
                      {k.last_used_at
                        ? "Last used " + date(k.last_used_at)
                        : "Unused"}
                    </p>
                    {k.revoked_at ? (
                      "Revoked"
                    ) : Date.parse(k.expires_at) <= Date.now() ? (
                      "Expired"
                    ) : (
                      <>
                        <p>Expires {date(k.expires_at)}</p>
                        <button
                          disabled={busy}
                          onClick={() =>
                            confirm(
                              "Revoke " + k.prefix + " and cancel queued work?",
                            ) && void run({ action: "revokeKey", id: k.id })
                          }
                        >
                          Revoke key
                        </button>
                      </>
                    )}
                  </section>
                ))}
                <details>
                  <summary>Owner master key</summary>
                  <p>
                    Account-wide verification only. Use a fresh sign-in within
                    five minutes. This key cannot submit tasks or authorize a
                    deployment.
                  </p>
                  {data.master && (
                    <p>
                      {data.master.prefix}… · expires{" "}
                      {date(data.master.expires_at)}
                    </p>
                  )}
                  {data.fresh ? (
                    <div className="flex gap-3 flex-wrap">
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            "Replace the account master key for 30 days?",
                          ) && void run({ action: "rotateMaster" })
                        }
                      >
                        Generate master key
                      </button>
                      {data.master && (
                        <>
                          <button
                            disabled={busy}
                            onClick={() =>
                              confirm("Revoke account master key?") &&
                              void run({ action: "revokeMaster" })
                            }
                          >
                            Revoke master key
                          </button>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const key = new FormData(e.currentTarget).get(
                                "key",
                              );
                              e.currentTarget.reset();
                              void run({ action: "checkMaster", key });
                            }}
                          >
                            <label>
                              Master key
                              <input
                                type="password"
                                autoComplete="off"
                                name="key"
                                required
                              />
                            </label>
                            <button disabled={busy}>Verify master key</button>
                          </form>
                        </>
                      )}
                    </div>
                  ) : (
                    <p>Sign out and sign back in to manage this key.</p>
                  )}
                </details>
              </>
            ))}
        </>
      )}
    </>
  );
}
