import { Stock } from "./stock";
import { Frame, Activity, preference } from "./navigation";
import { retainDrafts, warnOnExit, hasDrafts } from "./drafts";
import { External } from "./external";
import { Coordinator } from "./coordinator";
import { Providers } from "./providers";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useLocation,
} from "react-router";
import { createClient } from "@supabase/supabase-js";
import { captureInvite, safeReturn } from "./access";
import { Preview } from "./preview";
import "./style.css";

type Project = { id: string; name: string; access: string };
type Member = { id: string; subject: string; state: string; role: string };
type Reply = {
  status: string;
  subject?: string;
  role?: string;
  create?: boolean;
  projects?: Project[];
  items?: Member[];
  id?: string;
  token?: string;
  inviter?: string;
  project?: string;
  expires?: string;
};
const url = new URL(location.href);
const token = captureInvite(url);
const storage = sessionStorage;
if (
  !token &&
  url.pathname.startsWith("/invite/") &&
  url.pathname !== "/invite/accept"
)
  storage.removeItem("invite");
if (token) {
  storage.setItem("invite", token);
  history.replaceState(null, "", "/invite/accept");
}
const endpoint = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const db =
  endpoint && key
    ? createClient(endpoint, key, {
        auth: { flowType: "pkce", detectSessionInUrl: false },
      })
    : null;
async function rpc(
  cmd: string,
  args: Record<string, unknown> = {},
): Promise<Reply> {
  if (!db) throw Error();
  const { data, error } = await db.rpc("akai_access", { cmd, args });
  if (error || !data) throw Error();
  return data;
}
const callback = url.pathname === "/auth/callback";
const code = url.searchParams.get("code");
if (callback) history.replaceState(null, "", "/auth/callback");
const exchange =
  callback && code && db ? db.auth.exchangeCodeForSession(code) : null;
function Login() {
  const [err, set] = useState(
    callback ? "Sign-in did not finish. Please try again." : "",
  );
  async function login() {
    try {
      const result = await db!.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo: location.origin + "/auth/callback",
          scopes: "read:user user:email",
          queryParams: { prompt: "select_account" },
        },
      });
      if (result.error) throw result.error;
    } catch {
      set("Could not start GitHub sign-in. Try again.");
    }
  }
  return (
    <section className="entry">
      <small>PRIVATE WORKSPACE</small>
      <h1>Welcome to AKAI</h1>
      <p>Sign in with the GitHub account your project owner invited.</p>
      {db ? (
        <button onClick={login}>Continue with GitHub</button>
      ) : (
        <p role="status">
          Sign-in needs a configured Supabase project. This build has no live
          connection.
        </p>
      )}
      {err && <p role="alert">{err}</p>}
      <p className="hint">
        Signing in does not grant access to your repositories.
      </p>
      {!db && <Link to="/preview">Open the local preview →</Link>}
    </section>
  );
}
function Members({ projects }: { projects: Project[] }) {
  const [project, select] = useState(projects[0]?.id || "");
  const [items, list] = useState<Member[]>([]),
    [link, show] = useState(""),
    [notice, note] = useState("");
  const [busy, lock] = useState(false),
    [version, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    list([]);
    if (project)
      rpc("members", { project })
        .then((r) => {
          if (active) list(r.items || []);
        })
        .catch(() => {
          if (active) note("Cannot load members.");
        });
    return () => {
      active = false;
    };
  }, [project, version]);
  async function act(cmd: string, args: Record<string, unknown>) {
    if (busy) return;
    lock(true);
    note("");
    show("");
    try {
      const r = await rpc(cmd, { project, ...args });
      if (r.status === "issued" && r.token)
        show(location.origin + "/invite/accept#" + r.token);
      else
        note(
          r.status === "revoked"
            ? "Access removed."
            : r.status === "already_active"
              ? "Already assigned."
              : "Check permissions and inputs.",
        );
      refresh((x) => x + 1);
    } catch {
      note("Result unknown. Refresh the list before retrying.");
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <Link to="/projects">← Projects</Link>
      <h1>Members</h1>
      {!projects.length ? (
        <p>Create a project before inviting someone.</p>
      ) : (
        <>
          <label>
            Project
            <select
              value={project}
              disabled={busy}
              onChange={(e) => {
                select(e.target.value);
                show("");
                note("");
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(
                "invite",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <label>
              Numeric GitHub user ID
              <input
                name="subject"
                required
                inputMode="numeric"
                pattern="[1-9][0-9]{0,19}"
              />
            </label>
            <label>
              Access
              <select name="role">
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
              </select>
            </label>
            <label>
              Link expiry
              <select name="hours" defaultValue="24">
                {[1, 24, 72].map((n) => (
                  <option key={n} value={n}>
                    {n} hours
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              A new invitation replaces any pending link for this account and
              project.
            </p>
            <button disabled={busy}>Generate private link</button>
          </form>
          {link && (
            <section>
              <label>
                Copy now and share privately
                <input
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button onClick={() => show("")}>Hide link</button>
            </section>
          )}
          <p role="status">{notice}</p>
          {items.map((m) => (
            <section key={m.id}>
              GitHub {m.subject} · {m.role} · {m.state}{" "}
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Remove " +
                        m.state +
                        " access for GitHub " +
                        m.subject +
                        " on this project?",
                    )
                  )
                    void act(m.state === "pending" ? "cancel" : "revoke", {
                      id: m.id,
                    });
                }}
              >
                Revoke
              </button>
            </section>
          ))}
        </>
      )}
    </>
  );
}
function Create({ reload }: { reload: (path: string) => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [busy, set] = useState(false),
    [err, note] = useState("");
  return (
    <>
      <Link to="/projects">← Projects</Link>
      <h1>Create a project</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          set(true);
          try {
            const r = await rpc("create", {
              ...Object.fromEntries(new FormData(e.currentTarget)),
              key: id,
            });
            if (r.status === "created") reload("/projects/" + r.id);
            else note("Check the project details and permissions.");
          } catch {
            note(
              "Could not confirm the result. Check Projects before retrying.",
            );
          } finally {
            set(false);
          }
        }}
      >
        <label>
          Project name
          <input name="name" required maxLength={100} />
        </label>
        <label>
          Goal
          <textarea name="goal" required maxLength={3000} />
        </label>
        <button disabled={busy}>Create project</button>
        <p role="alert">{err}</p>
      </form>
    </>
  );
}
function Access() {
  const nav = useNavigate(),
    { pathname } = useLocation();
  const [state, set] = useState<Reply>({ status: "checking" });
  const [retry, tick] = useState(0),
    [busy, lock] = useState(false);
  const [dark, toggle] = useState(false);
  const [interrupted, interrupt] = useState(false);
  useEffect(() => {
    window.addEventListener("beforeunload", warnOnExit);
    return () => window.removeEventListener("beforeunload", warnOnExit);
  }, []);

  function reload(path: string) {
    set({ status: "checking" });
    nav(path, { replace: true });
    tick((x) => x + 1);
  }
  useEffect(() => {
    if (!db) return;
    const client = db;
    let active = true,
      seq = 0;
    async function update() {
      const id = ++seq;
      function put(v: Reply) {
        if (!active || seq !== id) return;
        if (v.status === "error") {
          interrupt(true);
          set((old) => (old.status === "active" ? old : v));
          return;
        }
        interrupt(false);
        const who = v.status === "active" ? v.subject || "" : "";
        retainDrafts(
          who,
          (v.projects || [])
            .filter((p) => p.access !== "viewer")
            .map((p) => p.id),
        );
        toggle(!!who && preference(who, "theme") === "dark");
        set(v);
      }
      try {
        if (exchange) await exchange;
        const session = (await client.auth.getSession()).data.session;
        if (!session) {
          if (safeReturn(pathname) === pathname)
            storage.setItem("return", pathname);
          put({ status: "out" });
          return;
        }
        if (pathname === "/access" && storage.getItem("declined")) {
          put({ status: "declined" });
          return;
        }
        storage.removeItem("declined");
        const invite = storage.getItem("invite");
        const result = invite
          ? await rpc("inspect", { token: invite })
          : await rpc("session");
        put(result);
      } catch {
        put({ status: "error" });
      }
    }
    void update();
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        seq++;
        retainDrafts("", []);
        toggle(false);
        set({ status: "out" });
      }
      if (event === "SIGNED_IN")
        set((old) => (old.status === "active" ? old : { status: "checking" }));
      if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN")
        setTimeout(() => {
          if (active) void update();
        }, 0);
    });
    const timer = setInterval(update, 30000);
    const focus = () => {
      void update();
    };
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    return () => {
      active = false;
      clearInterval(timer);
      data.subscription.unsubscribe();
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
    };
  }, [pathname, retry]);
  async function logout(keep = false) {
    if (
      !keep &&
      hasDrafts() &&
      !confirm("Signing out clears unsaved edits in this tab. Sign out?")
    )
      return;
    lock(true);
    set({ status: "checking" });
    retainDrafts("", []);
    if (!keep) storage.removeItem("invite");
    storage.removeItem("return");
    storage.removeItem("declined");
    try {
      const result = await db!.auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
      location.replace("/login");
    } catch {
      set({ status: "logout_failed" });
      lock(false);
    }
  }
  async function decide(cmd: string) {
    lock(true);
    try {
      const r = await rpc(cmd, { token: storage.getItem("invite") });
      storage.removeItem("invite");
      if (r.status === "declined") {
        storage.setItem("declined", "yes");
        reload("/access");
        return;
      }
      reload(r.status === "accepted" ? "/projects/" + r.id : "/access");
    } catch {
      set({ status: "error" });
    } finally {
      lock(false);
    }
  }
  const projects = state.projects || [];
  const selected = projects.find((p) => pathname === "/projects/" + p.id);
  function screen() {
    if (!db || state.status === "out")
      return pathname === "/login" ? (
        <Login />
      ) : (
        <Navigate replace to="/login" />
      );
    if (state.status === "checking")
      return <p role="status">Checking access…</p>;
    if (state.status === "logout_failed")
      return <button onClick={() => logout()}>Retry sign out</button>;
    if (state.status === "error")
      return (
        <>
          <p>Access could not be verified.</p>
          <button onClick={() => reload(pathname)}>Retry</button>
        </>
      );
    if (state.status === "pending")
      return pathname !== "/invite/accept" ? (
        <Navigate to="/invite/accept" replace />
      ) : (
        <section>
          <small>PRIVATE INVITATION</small>
          <h1>{state.project}</h1>
          <p>
            {state.inviter} invited GitHub {state.subject} as {state.role}.
            Expires {new Date(state.expires!).toLocaleString()}.
          </p>
          <button disabled={busy} onClick={() => decide("accept")}>
            Accept invitation
          </button>{" "}
          <button disabled={busy} onClick={() => decide("decline")}>
            Decline
          </button>
        </section>
      );
    if (state.status !== "active")
      return pathname !== "/access" && state.status !== "declined" ? (
        <Navigate to="/access" replace />
      ) : (
        <section>
          <h1>Access required</h1>
          <p>
            {state.status === "wrong_account"
              ? "This link belongs to another GitHub account."
              : state.status === "invalid"
                ? "This link expired, was revoked or was already used. Ask for a new link."
                : state.status === "declined"
                  ? "Invitation declined."
                  : "Ask the owner for a private invitation."}
          </p>
          <button onClick={() => logout(true)}>Switch account</button>{" "}
          {storage.getItem("invite") && (
            <button
              onClick={() => {
                storage.removeItem("invite");
                reload("/projects");
              }}
            >
              Dismiss link
            </button>
          )}
        </section>
      );
    if (
      ["/", "/login", "/auth/callback", "/access", "/invite/accept"].includes(
        pathname,
      )
    ) {
      const next = safeReturn(storage.getItem("return"));
      storage.removeItem("return");
      return <Navigate replace to={next} />;
    }
    if (
      state.role === "owner" &&
      ["/settings/keys", "/settings/integrations"].includes(pathname)
    )
      return (
        <External
          db={db}
          projects={projects}
          tools={pathname.endsWith("/integrations")}
        />
      );
    if (pathname === "/activity")
      return (
        <Activity
          db={db}
          projects={projects.filter((p) => p.access !== "viewer")}
        />
      );
    if (pathname === "/settings/providers" && state.role === "owner")
      return <Providers db={db} />;
    if (pathname === "/admin/members" && state.role === "owner")
      return <Members projects={projects} />;
    if (pathname === "/projects/new" && state.create)
      return <Create reload={reload} />;
    if (pathname === "/projects")
      return (
        <>
          <small>
            GITHUB {state.subject} / {state.role}
          </small>
          <h1>Projects</h1>
          <div className="flex gap-5 flex-wrap">
            {state.create && <Link to="/projects/new">+ Create project</Link>}
            {state.role === "owner" && (
              <>
                <Link to="/admin/members">Manage members</Link>
                <Link to="/settings/providers">AI providers</Link>
                <Link to="/settings/keys">API keys</Link>
                <Link to="/settings/integrations">Integrations</Link>
              </>
            )}
          </div>
          {!projects.length && (
            <p>
              {state.create
                ? "Create your first project."
                : "No projects assigned. Contact the owner."}
            </p>
          )}
          {projects.map((p) => (
            <section className="project-tile" key={p.id}>
              <Link to={"/projects/" + p.id}>{p.name} →</Link>
              <span>　{p.access}</span>
            </section>
          ))}
        </>
      );
    return (
      <>
        <Link to="/projects">← Projects</Link>
        <h1>{selected?.name || "Project unavailable"}</h1>
        {selected && db && selected.id === import.meta.env.VITE_SHARED_STOCK_PROJECT_ID && <Stock key={selected.id + state.subject} db={db} pid={selected.id} />}
        {selected && selected.access !== "viewer" && (
          <Coordinator
            key={selected.id}
            project={selected.id}
            db={db}
            owner={state.role === "owner"}
          />
        )}
      </>
    );
  }
  return (
    <div className={dark ? "shell dark" : "shell"}>
      <header>
        <b>◩　AKAI</b>
        <div>
          <button
            className="theme"
            onClick={() => {
              toggle(!dark);
              if (state.subject)
                preference(state.subject, "theme", dark ? "light" : "dark");
            }}
          >
            {dark ? "Light" : "Dark"} mode
          </button>{" "}
          {db && !["out", "checking"].includes(state.status) && (
            <button className="theme" onClick={() => logout()}>
              Sign out
            </button>
          )}
        </div>
      </header>
      {state.status === "active" && state.subject ? (
        <Frame
          key={state.subject}
          projects={projects}
          account={state.subject}
          owner={state.role === "owner"}
        >
          {interrupted && (
            <p role="alert" className="offline">
              Access check interrupted. Showing the last confirmed view.{" "}
              <button onClick={() => tick((n) => n + 1)}>Recheck access</button>
            </p>
          )}
          <div
            key={
              pathname +
              projects
                .map((x) => x.id + x.access)
                .sort()
                .join()
            }
          >
            {screen()}
          </div>
        </Frame>
      ) : (
        <main className="auth">{screen()}</main>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Routes>
      {!db && <Route path="/preview/*" element={<Preview />} />}
      <Route path="*" element={<Access />} />
    </Routes>
  </BrowserRouter>,
);
