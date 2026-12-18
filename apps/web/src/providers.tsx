import { Inspector } from "./inspector";
import { useState, useEffect, type FormEvent } from "react";
import { Link } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { freeNemotron, type RouteInfo } from "@akai/contracts";

export type Route = RouteInfo & {
  eligible: boolean;
  limit?: number;
  charged: number;
};
type Task = {
  id: string;
  state: string;
  version: number;
  checkpoint: { reason: string; route?: string };
  operation: string;
  output?: string;
};
const names = [
  "Coordinator",
  "Design",
  "Development",
  "Testing",
  "Security",
  "Deployment",
];
export async function request(
  db: SupabaseClient,
  path: string,
  body?: unknown,
  key?: string,
) {
  if (body && navigator.onLine === false) throw Error("Offline");
  const token = (await db.auth.getSession()).data.session?.access_token;
  if (!token) throw Error();
  const res = await fetch(
    (import.meta.env.VITE_API_BASE_URL || "") + "/api/v1/" + path,
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      cache: "no-store",
    },
  );
  const data = await res.json();
  if (!res.ok && !(res.status === 429 && data.id))
    throw Error(String(res.status));
  return data;
}
const routeName = (r: Route) =>
  (r.workspace ? names[r.workspace - 1] : r.slot) +
  " · " +
  r.provider +
  " / " +
  r.model;
export function describe(r: Route) {
  return (
    routeName(r) +
    " · " +
    r.privacy +
    " · " +
    (r.eligible
      ? r.charged + " / " + r.limit + " requests reserved or used today"
      : "Disabled for dispatch")
  );
}
export function Providers({ db }: { db: SupabaseClient }) {
  const [routes, set] = useState<Route[]>([]),
    [msg, note] = useState("Loading configuration…"),
    [busy, lock] = useState(false);
  const [slot, change] = useState("primary");
  async function load() {
    try {
      set((await request(db, "providers")).routes);
      note("");
    } catch {
      note("Provider settings unavailable. Check the Worker configuration.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (
      routes.some(
        (r) =>
          r.slot === slot &&
          (slot === "workspace"
            ? r.workspace === Number(data.workspace)
            : slot === "backup"
              ? r.priority === Number(data.priority)
              : true),
      ) &&
      !confirm(
        "Replace this route? Existing tasks will need new consent to use its replacement.",
      )
    )
      return;
    lock(true);
    try {
      await request(db, "providers", {
        ...data,
        workspace: data.workspace ? Number(data.workspace) : null,
        priority: Number(data.priority || 0),
      });
      form.reset();
      change("primary");
      await load();
    } catch {
      note("Could not confirm the change. Refresh before trying again.");
    } finally {
      lock(false);
      (form.elements.namedItem("key") as HTMLInputElement).value = "";
    }
  }
  return (
    <>
      <Link to="/projects">← Projects</Link>
      <h1>AI providers</h1>
      <p>
        Workspace settings take priority over primary, gateway and backup
        routes. Dispatch requires current zero-cost verification and task
        consent.
      </p>
      <p role="status">{msg}</p>
      {routes.map((r) => (
        <section key={r.id}>
          <p>{describe(r)}</p>
          <p>
            Route ID · <code>{r.id}</code>
          </p>
          <button
            disabled={busy}
            onClick={async () => {
              if (
                !confirm("Disable this route and revoke the saved credential?")
              )
                return;
              lock(true);
              try {
                await request(db, "providers/disable", { route: r.id });
                await load();
              } catch {
                note("Refresh to confirm whether the route was disabled.");
              } finally {
                lock(false);
              }
            }}
          >
            Disable route
          </button>
        </section>
      ))}
      <form onSubmit={save}>
        <label>
          Route
          <select
            name="slot"
            value={slot}
            onChange={(e) => change(e.target.value)}
          >
            {["primary", "gateway", "backup", "workspace"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {slot === "workspace" && (
          <label>
            Workspace
            <select name="workspace">
              {names.map((n, i) => (
                <option key={n} value={i + 1}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        {slot === "backup" && (
          <label>
            Backup order (0 first)
            <input
              type="number"
              min={0}
              max={9}
              defaultValue={0}
              required
              name="priority"
            />
          </label>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            const fields = e.currentTarget.form!.elements;
            for (const [name, value] of Object.entries({
              key: "",
              provider: "openrouter",
              model: freeNemotron,
              privacy: "public",
            })) {
              (
                fields.namedItem(name) as HTMLInputElement | HTMLSelectElement
              ).value = value;
            }
          }}
        >
          Use free Nemotron
        </button>
        <p>
          NVIDIA logs free requests. Use fictional or public prompts only.
          Private coordinator chat is excluded. All workspaces share the account
          quota.
        </p>
        <label>
          Provider
          <select name="provider">
            <option>groq</option>
            <option>openrouter</option>
            <option>nvidia</option>
          </select>
        </label>
        <label>
          Model ID
          <input required name="model" maxLength={128} />
        </label>
        <label>
          Permitted data
          <select name="privacy">
            <option value="public">Public only</option>
            <option value="private">Approved for private data</option>
          </select>
        </label>
        <label>
          Provider API key
          <input
            name="key"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <button disabled={busy}>Save encrypted credential</button>
      </form>
    </>
  );
}
export function Tasks({
  db,
  project,
  owner,
}: {
  db: SupabaseClient;
  project: string;
  owner: boolean;
}) {
  const [routes, set] = useState<Route[]>([]),
    [tasks, list] = useState<Task[]>([]),
    [task, view] = useState<Task>(),
    [msg, note] = useState(""),
    [busy, lock] = useState(false);
  const [handoff, release] = useState(false);
  const [ready, allow] = useState(false);
  const focusTask = new URLSearchParams(location.search).get("task");
  const [workspace, choose] = useState(1),
    [privacy, select] = useState("private");
  const path = "projects/" + project + "/tasks";
  async function load() {
    const [r, t, d, studio] = await Promise.all([
      request(db, "providers?project=" + project),
      request(db, path),
      request(db, "projects/" + project + "/documents"),
      request(db, "projects/" + project + "/design"),
    ]);
    set(r.routes);
    list(t.tasks);
    allow(d.ready === true);
    release(["direct", "figma"].includes(studio.design?.status));
  }
  useEffect(() => {
    if (focusTask && /^[a-f0-9-]{36}$/.test(focusTask))
      void run("tasks/" + focusTask);
    load().catch(() =>
      note("Task service unavailable. Check server configuration."),
    );
  }, [project]);
  async function run(path: string, body?: unknown) {
    lock(true);
    note("");
    try {
      const r = await request(
        db,
        path,
        body,
        body ? crypto.randomUUID() : undefined,
      );
      const id = r.id || task?.id;
      view(body ? await request(db, "tasks/" + id) : r);
      await load();
    } catch {
      note(
        "Cannot confirm the result. The last confirmed status may be stale. Refresh before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  const applicable = routes.filter(
    (r) =>
      (!r.workspace || r.workspace === workspace) &&
      (r.privacy === "private" || privacy === "public"),
  );
  return (
    <>
      <p role="status">{busy ? "Checking task…" : msg}</p>
      {task && (
        <section>
          <strong>
            {task.state} · {task.checkpoint.reason}
          </strong>
          <p>Task {task.id}</p>
          <Inspector id={"task-" + task.id} title="Task details">
            <h3>Last confirmed status</h3>
            <p>
              {task.state} · {task.checkpoint.reason}
            </p>
            <p>
              Task {task.id} · v{task.version}
            </p>
            <p>Operation {task.operation}</p>
            {task.output && <p>{task.output}</p>}
          </Inspector>{" "}
          {["quota", "provider_quota"].includes(task.checkpoint.reason) && (
            <p role="status">
              Free quota reached. Retry time unknown. Wait for capacity or start
              a new task with an eligible free route.
            </p>
          )}
          <button
            className="quiet"
            disabled={busy}
            onClick={() => void run("tasks/" + task.id)}
          >
            Refresh status
          </button>
          {task.checkpoint.route && (
            <p>
              Route{" "}
              {routes.find((r) => r.id === task.checkpoint.route)?.model ||
                task.checkpoint.route}
            </p>
          )}
          {task.output && <p className="whitespace-pre-wrap">{task.output}</p>}
          {task.state === "queued" && (
            <button
              disabled={busy}
              onClick={() =>
                run("tasks/" + task.id + "/recover", {
                  operation: task.operation,
                })
              }
            >
              Recover unsent task
            </button>
          )}
          {task.state === "paused" &&
            task.checkpoint.reason !== "revision_changed" && (
              <button
                disabled={busy}
                onClick={() =>
                  run("tasks/" + task.id + "/resume", { version: task.version })
                }
              >
                Resume with original permissions
              </button>
            )}
          {task.checkpoint.reason === "uncertain" && owner && (
            <button
              disabled={busy}
              onClick={() => {
                const evidence = prompt(
                  "Enter a verified provider reference (8+ characters). This closes the task and counts the reserved request without resending.",
                );
                if (evidence && evidence.trim().length >= 8)
                  void run("tasks/" + task.id + "/resolve", {
                    operation: task.operation,
                    evidence,
                  });
              }}
            >
              Close after review
            </button>
          )}
        </section>
      )}
      <h2 className="text-xl font-semibold">Task requests</h2>
      <p>
        Only the prompt goes to a selected provider. No files or previous
        messages are attached. A response is unverified text.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          if (!fd.getAll("route").length) {
            note("Select at least one permitted route.");
            return;
          }
          void run(path, {
            goal: fd.get("goal"),
            workspace,
            privacy,
            approved: fd.getAll("route"),
          });
        }}
      >
        <label>
          Workspace
          <select
            value={workspace}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {names.map((n, i) => (
              <option key={n} value={i + 1}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Prompt
          <textarea required name="goal" maxLength={3000} />
        </label>
        <label>
          Prompt sensitivity
          <select value={privacy} onChange={(e) => select(e.target.value)}>
            <option value="private">Private</option>
            <option value="public">Public</option>
          </select>
        </label>
        <fieldset key={workspace + privacy}>
          <legend>
            Allow these routes for this request, including fallback
          </legend>
          {applicable.map((r) => (
            <label key={r.id} className="consent">
              <input
                type="checkbox"
                name="route"
                value={r.id}
                disabled={!r.eligible}
              />
              {describe(r)}
            </label>
          ))}
          {!applicable.some((r) => r.eligible) && (
            <p>No eligible route. Configure a verified route first.</p>
          )}
        </fieldset>
        {workspace > 2 && ready && !handoff && (
          <p>
            <Link to="?view=Design">Approve the design to continue</Link>
          </p>
        )}
        {workspace > 1 && !ready && (
          <p>
            <Link to="?view=Documents">
              Review documents before starting this workspace
            </Link>
          </p>
        )}
        <button
          disabled={
            busy ||
            (workspace > 1 && !ready) ||
            (workspace > 2 && !handoff) ||
            !applicable.some((r) => r.eligible)
          }
        >
          Submit task
        </button>
      </form>
      <h2>Recent requests</h2>
      {!tasks.length && <p>No recent requests to show.</p>}
      <button
        disabled={busy}
        className="quiet"
        onClick={() =>
          void load()
            .then(() => note("Task history refreshed."))
            .catch(() => note("Task history unavailable."))
        }
      >
        Refresh history
      </button>
      {tasks.map((t) => (
        <button
          key={t.id}
          className="history"
          disabled={busy}
          onClick={() => run("tasks/" + t.id)}
        >
          {t.id.slice(0, 8)} · {t.state}
        </button>
      ))}
    </>
  );
}
