import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
  useNavigationType,
} from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pages } from "./coordinator";
type Project = { id: string; name: string; access: string };
type Entry = {
  id: string;
  actor: string;
  kind: string;
  stamp: string;
  outcome: string;
};
export function preference(account: string, name: string, value?: string) {
  try {
    const key = "akai." + account + "." + name;
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
const scrolls = new Map<string, number>();
export function Frame({
  children,
  projects,
  owner,
  account,
}: {
  children: ReactNode;
  projects: Project[];
  owner: boolean;
  account: string;
}) {
  const loc = useLocation(),
    nav = useNavigate(),
    kind = useNavigationType();
  const selected = projects.find(
    (x) => loc.pathname === "/projects/" + x.id && x.access !== "viewer",
  );
  const page =
    pages.find((x) => x === new URLSearchParams(loc.search).get("view")) ||
    "Overview";
  const last =
    selected ||
    projects.find(
      (x) => x.id === preference(account, "project") && x.access !== "viewer",
    );
  const base = last ? "/projects/" + last.id : "/projects";
  const prev =
    last && pages.find((x) => x === preference(account, "view." + last.id));
  const work = last
    ? base + "?view=" + (selected ? page : prev || "Overview")
    : base;
  const drawer = useRef<HTMLDialogElement>(null);
  const open = loc.hash === "#menu";
  const menu = () =>
    nav(loc.pathname + loc.search + "#menu", {
      state: { drawer: true },
      preventScrollReset: true,
    });
  const close = () =>
    loc.state?.drawer
      ? nav(-1)
      : nav(loc.pathname + loc.search, { replace: true });
  const previous = useRef("");
  const main = useRef<HTMLElement>(null);
  const [online, onlineNow] = useState(navigator.onLine);
  useEffect(() => {
    const change = () => onlineNow(navigator.onLine);
    window.addEventListener("offline", change);
    window.addEventListener("online", change);
    return () => {
      window.removeEventListener("offline", change);
      window.removeEventListener("online", change);
    };
  }, []);
  useLayoutEffect(() => {
    if (selected) {
      preference(account, "project", selected.id);
      preference(account, "view." + selected.id, page);
    }
    if (open) {
      drawer.current?.showModal();
      return;
    }
    if (drawer.current?.open) {
      drawer.current.close();
      if (kind === "POP") return;
    }
  }, [open, selected?.id, page, account]);
  useLayoutEffect(() => {
    if (open) return;
    const id = account + loc.key;
    const route = loc.pathname + "?" + page,
      changed = previous.current !== route;
    previous.current = route;
    const offset =
      kind === "POP" ? scrolls.get(id) || 0 : changed ? 0 : window.scrollY;
    if (kind !== "POP" && changed) main.current?.focus({ preventScroll: true });
    window.scrollTo(0, offset);
    const observer = new ResizeObserver(() => {
      if (scrollY < offset) window.scrollTo(0, offset);
    });
    if (main.current && offset) observer.observe(main.current);
    const stop = () => observer.disconnect();
    const timer = setTimeout(stop, 1500);
    window.addEventListener("wheel", stop);
    window.addEventListener("touchstart", stop);
    return () => {
      clearTimeout(timer);
      stop();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      scrolls.set(id, window.scrollY);
      if (scrolls.size > 80) scrolls.delete(scrolls.keys().next().value!);
    };
  }, [loc.pathname, loc.search, account]);
  const links = (modal: boolean) => {
    const link = (text: string, to: string, active = false) => (
      <Link
        key={text}
        replace={modal}
        to={to}
        aria-current={active ? "page" : undefined}
      >
        {text}
      </Link>
    );
    return (
      <nav aria-label={modal ? "Workspace menu" : "Studio"}>
        <small>STUDIO</small>
        {link("Projects", "/projects", loc.pathname === "/projects")}
        {link(
          "Activity",
          "/activity" + (last ? "?project=" + last.id : ""),
          loc.pathname === "/activity",
        )}
        {last && (
          <>
            <small>{last.name}</small>
            {pages.map((x) =>
              link(x, base + "?view=" + x, !!selected && page === x),
            )}
          </>
        )}
        {owner && (
          <>
            <small>SETTINGS</small>
            {link("Members", "/admin/members")}
            {link("Providers", "/settings/providers")}
            {link("Client keys", "/settings/keys")}
            {link(
              "Connections",
              "/settings/integrations" +
                (last
                  ? "?project=" +
                    last.id +
                    "&view=" +
                    (selected ? page : prev || "Overview")
                  : ""),
            )}
          </>
        )}
      </nav>
    );
  };
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <div className="studio-grid">
        <aside className="rail">{links(false)}</aside>
        <main
          id="content"
          ref={main}
          tabIndex={-1}
          className="auth studio-main"
        >
          <div className="toolbar">
            <button
              type="button"
              className="switcher"
              aria-haspopup="dialog"
              aria-label={"Open workspace menu · " + (selected?.name || "Menu")}
              onClick={menu}
            >
              ☰　{selected?.name || "Menu"}
            </button>
            <span>{selected ? page : "AKAI Studio"}</span>
          </div>
          {!online && (
            <p className="offline" role="alert">
              Offline. Keep this tab open. Reconnect and check saved work before
              retrying.
            </p>
          )}
          {children}
        </main>
      </div>
      <nav className="dock" aria-label="Quick navigation">
        <Link
          to="/projects"
          aria-current={loc.pathname === "/projects" ? "page" : undefined}
        >
          Projects
        </Link>
        <Link
          to={work}
          aria-current={selected && page !== "Approvals" ? "page" : undefined}
        >
          Work
        </Link>
        <Link
          to={last ? base + "?view=Approvals" : base}
          aria-current={selected && page === "Approvals" ? "page" : undefined}
        >
          Approvals
        </Link>
        <button aria-haspopup="dialog" onClick={menu}>
          More
        </button>
      </nav>
      <dialog
        ref={drawer}
        aria-labelledby="menu-title"
        className="drawer"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === drawer.current) close();
        }}
      >
        <div>
          <div className="drawer-top">
            <h2 id="menu-title">Workspace menu</h2>
            <button onClick={close}>Close</button>
          </div>
          {open && links(true)}
        </div>
      </dialog>
    </>
  );
}
export function Activity({
  db,
  projects,
}: {
  db: SupabaseClient;
  projects: Project[];
}) {
  const [params, set] = useSearchParams();
  const selected =
    projects.find((x) => x.id === params.get("project")) || projects[0];
  const [items, show] = useState<Entry[]>(),
    [error, fail] = useState(false),
    [retry, refresh] = useState(0);
  const project = selected?.id;
  useEffect(() => {
    let alive = true;
    show(undefined);
    fail(false);
    if (project)
      void (async () => {
        try {
          const { data, error } = await db.rpc("akai_activity", {
            pid: project,
          });
          if (error || !Array.isArray(data?.items)) throw Error();
          if (alive) show(data.items);
        } catch {
          if (alive) fail(true);
        }
      })();
    return () => {
      alive = false;
    };
  }, [project, retry]);
  const field = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    set(p);
  };
  const results = items?.filter(
    (x) =>
      (!params.get("actor") || params.get("actor") === x.actor) &&
      (!params.get("result") || params.get("result") === x.outcome) &&
      (!params.get("date") || x.stamp.slice(0, 10) === params.get("date")),
  );
  return (
    <>
      <Link to="/projects">← Projects</Link>
      <h1>Activity</h1>
      {!project ? (
        <p>No accessible work yet.</p>
      ) : (
        <>
          <p>
            Latest 100 task, approval and release records you can view. Times
            are in UTC.
          </p>
          <div className="filters">
            <label>
              Project
              <select
                value={project}
                onChange={(e) => set({ project: e.target.value })}
              >
                {projects.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            {(["actor", "result"] as const).map((k) => (
              <label key={k}>
                {k === "actor" ? "Actor" : "Result"}
                <select
                  aria-label={k === "actor" ? "Actor" : "Result"}
                  value={params.get(k) || ""}
                  onChange={(e) => field(k, e.target.value)}
                >
                  <option value="">All</option>
                  {[
                    ...new Set(
                      items?.map((x) => (k === "actor" ? x.actor : x.outcome)),
                    ),
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Date
              <input
                type="date"
                value={params.get("date") || ""}
                onChange={(e) => field("date", e.target.value)}
              />
            </label>
          </div>
          <button onClick={() => set({ project })}>Clear filters</button>
          {error ? (
            <p role="alert">
              Activity unavailable.{" "}
              <button onClick={() => refresh((x) => x + 1)}>Retry</button>
            </p>
          ) : !items ? (
            <p role="status">Loading activity…</p>
          ) : (
            <>
              <p role="status">
                {!items.length
                  ? "No activity yet."
                  : !results?.length
                    ? "No matching activity."
                    : results.length === 1
                      ? "1 record"
                      : results.length + " records"}
              </p>
              {results?.map((x) => (
                <section key={x.id}>
                  <small>
                    {new Date(x.stamp)
                      .toISOString()
                      .slice(0, 16)
                      .replace("T", " ")}{" "}
                    UTC
                  </small>
                  <h2>
                    {x.kind} · {x.outcome}
                  </h2>
                  <span>{x.actor} · </span>
                  <Link
                    to={
                      "/projects/" +
                      project +
                      "?view=" +
                      (x.kind === "Task"
                        ? "Tasks&task="
                        : x.kind === "Approval"
                          ? "Approvals&record="
                          : "Deploy&record=") +
                      x.id
                    }
                  >
                    Open {x.kind.toLowerCase()} {x.id.slice(0, 8)} →
                  </Link>
                </section>
              ))}
            </>
          )}
        </>
      )}
    </>
  );
}
