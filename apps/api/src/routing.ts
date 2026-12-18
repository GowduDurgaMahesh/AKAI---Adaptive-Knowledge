import { management, connectors, fingerprint, mint } from "./external";
import { Hono } from "hono";
import {
  job,
  deployCommand,
  type Publication,
  type CodeState,
  type Memory,
  archive,
  digest,
  qualityCommand,
  codeCommand,
  type Bundle,
  designCommand,
  documentCommand,
  knowledgeCommand,
  specs,
  type Edition,
  editBrief,
  consult,
  retry,
  review,
  requestKey,
  routeSpec,
  uuid,
  type RouteInfo,
} from "@akai/contracts";
import { candidates, invoke, seal, type Env } from "./dispatch";
import { present, promptFor } from "./coordinator";
import { generate, inspect, chunks } from "./documents";
import { verifyFile } from "./figma";
import { generateSource } from "./generator";
import { github, deliver, Conflict, targets } from "./github";
import { verifyReport, sharedScope } from "./quality";
import { targetFor, liveCheck } from "./release";
export const routing = new Hono<{ Bindings: Env }>();
type Params = Record<string, unknown>;
class Refusal extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 409 | 429 | 503) {
    super();
  }
}
function check<T>(v: { success: true; data: T } | { success: false }) {
  if (!v.success) throw new Refusal(400);
  return v.data;
}
routing.onError((e, c) => {
  const status = e instanceof Refusal ? e.status : 503;
  return c.json(
    {
      code: "REQUEST_" + status,
      requestId: crypto.randomUUID(),
      message: {
        400: "Check request fields and request key.",
        401: "Sign in again.",
        403: "Access denied.",
        404: "Unavailable.",
        409: "Refresh task status before retrying.",
        429: "Client request limit reached.",
        503: "Service unavailable. Check the saved task before retrying.",
      }[status],
    },
    status,
  );
});
routing.options("*", (c) => {
  if (!c.env?.ALLOWED_ORIGIN || c.req.header("Origin") !== c.env.ALLOWED_ORIGIN)
    return c.body(null, 403);
  c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  c.header(
    "Access-Control-Allow-Headers",
    "Authorization, Content-Type, Idempotency-Key",
  );
  return c.body(null, 204);
});
routing.on(
  ["GET", "POST"],
  [
    "/projects/:project/access",
    "/external/:pid/tasks",
    "/external/:pid/knowledge",
    "/external/:pid/tasks/:task",
    "/external/:pid/tasks/:task/resume",
    "/providers",
    "/providers/disable",
    "/projects/:project/tasks",
    "/projects/:project/brief",
    "/projects/:project/chat",
    "/projects/:project/documents",
    "/projects/:project/design",
    "/projects/:project/code",
    "/projects/:project/quality",
    "/projects/:project/deploy",
    "/projects/:project/memory",
    "/projects/:project/knowledge",
    "/tasks/:task",
    "/tasks/:task/resume",
    "/tasks/:task/resolve",
    "/tasks/:task/recover",
  ],
  async (c) => {
    const env = c.env;
    const auth = c.req.header("Authorization");
    if (!auth?.startsWith("Bearer ")) throw new Refusal(401);
    if (
      env?.COST_MODE !== "zero-only" ||
      !env.SUPABASE_URL?.startsWith("https://") ||
      !env.SUPABASE_PUBLISHABLE_KEY ||
      !env.WORKER_PROOF ||
      !/^[a-f0-9]{64}$/.test(env.WORKER_PROOF) ||
      env.WORKER_PROOF === env.KEY_WRAP_SECRET ||
      !env.KEY_WRAP_SECRET ||
      !/^[a-f0-9]{64}$/.test(env.KEY_WRAP_SECRET)
    )
      throw new Refusal(503);
    const origin = c.req.header("Origin");
    if (origin && origin !== env.ALLOWED_ORIGIN) throw new Refusal(403);
    const client = c.req.param("pid");
    let external: Params | undefined;
    const write = c.req.method === "POST",
      path = c.req.path;
    if (client) {
      check(uuid.safeParse(client));
      if (!/^Bearer akai_c_[a-f0-9]{64}$/.test(auth)) throw new Refusal(401);
      const scope = path.endsWith("/knowledge")
        ? "knowledge"
        : path.endsWith("/resume")
          ? "resume"
          : path.endsWith("/tasks")
            ? "submit"
            : "status";
      if (write !== (scope === "submit" || scope === "resume"))
        throw new Refusal(400);
      external = {
        pid: client,
        scope,
        digest: await fingerprint(env, auth.slice(7)),
        bindings: (await connectors(env, client)).bindings,
      };
    } else if (auth.startsWith("Bearer akai_")) throw new Refusal(403);
    const call = async (cmd: string, args: Params) => {
      const res = await fetch(
        env.SUPABASE_URL +
          "/rest/v1/rpc/" +
          (client ? "akai_client" : "akai_routing"),
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          headers: {
            apikey: env.SUPABASE_PUBLISHABLE_KEY!,
            ...(client ? {} : { Authorization: auth }),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            cmd,
            args: external ? { ...external, body: args } : args,
            proof: env.WORKER_PROOF,
          }),
        },
      );
      if (res.status === 401) throw new Refusal(401);
      if (!res.ok) throw new Refusal(503);
      const result = await res.json();
      if (result.error) throw new Refusal(result.error);
      return result;
    };

    const data = write ? await c.req.json().catch(() => null) : null;
    const routes = async (project?: string) =>
      (await call("routes", { project })).routes as RouteInfo[];
    if (path.endsWith("/providers")) {
      if (!write) {
        const all = await routes(c.req.query("project"));
        const ready = candidates(all, env);
        return c.json({
          routes: all.map((r) => ({
            ...r,
            eligible: ready.some((x) => x.id === r.id),
            limit: ready.find((x) => x.id === r.id)?.limit,
          })),
        });
      }
      const { key, ...route } = check(routeSpec.safeParse(data));
      const id = crypto.randomUUID();
      const box = await seal(
        env.KEY_WRAP_SECRET,
        id,
        route.provider,
        route.model,
        key,
      );
      return c.json(await call("save", { ...route, route: id, ...box }), 201);
    }
    if (path.endsWith("/disable") && write)
      return c.json(
        await call("disable", { route: check(uuid.safeParse(data?.route)) }),
      );
    if (client && path.endsWith("/knowledge"))
      return c.json(await call("knowledge", {}));
    const project =
        client && path.endsWith("/tasks") ? client : c.req.param("project"),
      task = c.req.param("task");
    if (project) check(uuid.safeParse(project));
    else check(uuid.safeParse(task));
    if (project && path.endsWith("/access")) {
      const links = await connectors(env, project);
      if (!write)
        return c.json({
          ...(await call("accessPanel", { project })),
          options: links.options,
        });
      const input = check(management.safeParse(data));
      const action = input.action;
      if (input.action === "issueKey" || input.action === "rotateMaster") {
        const key = mint(input.action === "rotateMaster");
        const saved = await call(action, {
          project,
          ...input,
          prefix: key.slice(0, 18),
          digest: await fingerprint(env, key),
        });
        return c.json({ ...saved, key });
      }
      if (input.action === "checkMaster")
        return c.json(
          await call(action, {
            project,
            digest: await fingerprint(env, input.key),
          }),
        );
      if (input.action === "connect") {
        const { kind, binding } = input,
          target = links.configured[kind];
        if (!target || target.binding !== binding) throw new Refusal(409);
        const old = await call("linkState", { project, kind });
        await target.test().catch(() => {
          throw new Refusal(503);
        });
        return c.json(
          await call("connect", {
            project,
            kind,
            binding,
            version: old.version,
          }),
        );
      }
      return c.json(await call(action, { project, ...input }));
    }
    const connected = async (kind: "github" | "figma") => {
      if (!project) return false;
      const binding = (await connectors(env, project)).bindings[kind];
      if (!binding) return false;
      const x = await call("linkState", { project, kind });
      return x.state === "connected" && x.binding === binding;
    };
    if (project && path.endsWith("/memory")) {
      if (write) throw new Refusal(400);
      return c.json(await call("memory", { project }));
    }
    if (project && path.endsWith("/deploy")) {
      const target = await targetFor(env, project);
      const inbox = await call("inbox", { project });
      const releases: Publication[] = inbox.releases;
      if (!write) {
        const code: CodeState = await call("code", { project });
        const candidates = code.items.filter(
          (b) => b.revision === code.base && !b.manualOnly,
        );
        const eligible = [];
        for (const b of candidates)
          if ((await call("quality", { project, artifact: b.id })).ready)
            eligible.push({
              id: b.id,
              revision: b.revision,
              sha256: b.sha256,
              delivery: b.delivery,
            });
        return c.json({
          ...inbox,
          eligible,
          target: target
            ? { origin: target.origin, visibility: target.visibility }
            : null,
        });
      }
      const q = check(deployCommand.safeParse(data));
      if (q.action === "prepare") {
        if (
          !target ||
          q.origin !== target.origin ||
          q.visibility !== target.visibility
        )
          throw new Refusal(409);
        return c.json(
          await call("prepare", {
            project,
            target,
            artifact: q.artifact,
            cleanup: q.cleanup,
          }),
        );
      }
      if (!inbox.owner) throw new Refusal(403);
      if (q.action === "decide") {
        if (q.decision === "deny" && !q.reason) throw new Refusal(400);
        return c.json(await call("decide", { project, target, ...q }));
      }
      const rel = releases.find((x) => x.id === q.release);
      if (!rel) throw new Refusal(404);
      const info = { project, release: q.release };
      if (q.action === "activate" || q.action === "revert")
        return c.json(await call(q.action, { ...info, target }));
      if (q.action === "cleanup")
        return c.json(
          await call("cleanup", {
            ...info,
            sha256: (await call("memory", { project })).sha256,
          }),
        );
      if (q.action === "verify") {
        if (!env.QUALITY_PUBLIC_KEY) throw new Refusal(503);
        const result = await liveCheck(
          q.report,
          env.QUALITY_PUBLIC_KEY,
          rel,
        ).catch(() => {
          throw new Refusal(400);
        });
        const status = await call("confirmLive", {
          ...info,
          target,
          ...result,
        });
        if (status.state !== "verified") return c.json(status);
      }
      const doc: Memory = await call("memory", { project });
      if (
        !doc.body ||
        (await digest(new TextEncoder().encode(doc.body))) !== doc.sha256
      )
        throw new Refusal(409);
      return c.json(await call("readback", { ...info, sha256: doc.sha256 }));
    }
    if (project && path.endsWith("/quality")) {
      const key = env.QUALITY_PUBLIC_KEY;
      if (!write) {
        const artifact = check(uuid.safeParse(c.req.query("artifact")));
        return c.json({
          ...(await call("quality", { project, artifact })),
          configured: !!key,
        });
      }
      const q = check(qualityCommand.safeParse(data));
      const args = { project, artifact: q.artifact };
      if (q.action === "refer")
        return c.json(
          await call("referQuality", { ...args, finding: q.finding }),
        );
      if (!key) throw new Refusal(503);
      if (q.action === "start")
        return c.json(
          await call("beginQuality", { ...args, repair: q.repair }),
        );
      const report = await verifyReport(q.report, key).catch(() => {
        throw new Refusal(400);
      });
      if (
        report.ticket.project !== project ||
        report.ticket.artifact !== q.artifact
      )
        throw new Refusal(409);
      const current = await call("code", { project });
      const item = current.items.find((x: Bundle) => x.id === q.artifact);
      if (!current.owner) throw new Refusal(403);
      if (
        !item ||
        item.revision !== report.ticket.revision ||
        (await digest(archive(item.files))) !== report.ticket.sha256
      )
        throw new Refusal(409);
      const { data: brief } = await call("brief", { project });
      const unsupported =
        sharedScope(
          [brief.goal, brief.limits, brief.facts, brief.answers].join(" "),
        ) ||
        (/\bportfolio\b/i.test(brief.goal) &&
          !item.files["app.js"]?.trimStart().startsWith("const portfolio="));
      return c.json(
        await call("reportQuality", {
          ...args,
          ...report,
          checks: {
            ...report.checks,
            permissions: q.permissions,
            assumptions: unsupported ? "failed" : q.assumptions,
          },
        }),
      );
    }
    if (project && path.endsWith("/code")) {
      const current = await call("code", { project });
      const repos =
        current.owner && (await connected("github"))
          ? targets(env, project).map((t) => t.repo)
          : [];
      if (!write) return c.json({ ...current, repos });
      const command = check(codeCommand.safeParse(data));
      if (!current.ready || command.base !== current.base)
        throw new Refusal(409);
      if (command.action === "build") {
        let output: string | undefined;
        if (command.task) {
          const t = await call("status", { task: command.task });
          if (
            t.workspace !== 3 ||
            t.project !== project ||
            t.state !== "complete" ||
            t.checkpoint.revision !== current.base ||
            !t.output
          )
            throw new Refusal(409);
          output = t.output;
        }
        const built = await generateSource(
          current.layout,
          current.base,
          output,
        ).catch(() => {
          throw new Refusal(400);
        });
        return c.json(
          await call("bundle", { project, base: current.base, ...built }),
        );
      }
      if (!repos.includes(command.repo)) throw new Refusal(403);
      const item = current.items.find((i: Bundle) => i.id === command.artifact);
      if (!item || item.manualOnly || item.revision !== current.base)
        throw new Refusal(409);
      const args = { project, ...command };
      try {
        if (command.action === "preview")
          return c.json(
            await deliver(
              await github(env, project, command.repo, false),
              command.repo,
              item,
            ),
          );
        if (item.delivery)
          return c.json((await call("reserveDelivery", args)).prior);
        const api = await github(env, project, command.repo, true);
        const preview = await deliver(api, command.repo, item);
        if (!("expected" in preview) || preview.expected !== command.expected)
          throw new Conflict();
        const lock = await call("reserveDelivery", args);
        if (lock.prior) return c.json(lock.prior);
        const guard = async () => {
          await call("checkDelivery", { ...args, lease: lock.lease });
        };
        const result = await deliver(
          api,
          command.repo,
          item,
          command.expected,
          guard,
        );
        return c.json(
          await call("finishDelivery", { ...args, lease: lock.lease, result }),
        );
      } catch (err) {
        if (err instanceof Conflict) throw new Refusal(409);
        throw err;
      }
    }
    if (project && path.endsWith("/design")) {
      const current = await call("design", { project });
      const configured = !!(
        current.canVerify &&
        (await connected("figma")) &&
        env.FIGMA_PROJECT_ID === project &&
        env.FIGMA_FILE_KEY &&
        env.FIGMA_READ_TOKEN
      );
      if (!write) return c.json({ ...current, configured });
      const command = check(designCommand.safeParse(data));
      if (!current.ready || current.base !== command.base)
        throw new Refusal(409);
      if (command.action === "figma") {
        if (!configured || !current.design) throw new Refusal(403);
        const result = await verifyFile(
          env.FIGMA_FILE_KEY!,
          env.FIGMA_READ_TOKEN!,
          command.url,
          command.ids,
          command.base,
          current.design.layout,
        ).catch(() => {
          throw new Refusal(409);
        });
        await call("changeDesign", {
          project,
          action: "figma",
          base: command.base,
          ...result,
        });
      } else await call("changeDesign", { project, ...command });
      return c.json({ ...(await call("design", { project })), configured });
    }
    const draftSet = async (pid: string, base: string | null) => {
      const edition = await call("docs", { project: pid });
      const s = present(await call("brief", { project: pid }));
      const bodies = generate(s, edition.name);
      if (!bodies || edition.base !== base) throw new Refusal(409);
      return call("writeDocs", {
        project: pid,
        base,
        action: "generate",
        brief: s.version,
        task: s.history[0].id,
        docs: inspect(bodies),
      });
    };
    if (project && path.endsWith("/documents")) {
      if (!write) {
        const revision = c.req.query("revision");
        if (revision !== undefined) check(uuid.safeParse(revision));
        return c.json(await call("docs", { project, revision }));
      }
      const command = check(documentCommand.safeParse(data));
      if (command.action === "generate") await draftSet(project, command.base);
      else {
        const edition: Edition = await call("docs", { project });
        if (
          edition.base !== command.base ||
          !edition.current ||
          edition.docs.length !== 6
        )
          throw new Refusal(409);
        const bodies = edition.docs.map((x) => x.body);
        if (command.action === "edit") bodies[command.index] = command.body;
        await call("writeDocs", {
          project,
          base: command.base,
          action: command.action,
          brief: edition.brief,
          docs: inspect(bodies),
        });
      }
      return c.json(await call("docs", { project }));
    }
    if (project && path.endsWith("/knowledge")) {
      if (!write) {
        const q = c.req.query("q")?.trim() || "",
          offset = Number(c.req.query("offset") || 0);
        if (
          q.length > 150 ||
          !Number.isSafeInteger(offset) ||
          offset < 0 ||
          offset > 1000000
        )
          throw new Refusal(400);
        return c.json(await call("search", { project, q, offset }));
      }
      const input = check(knowledgeCommand.safeParse(data));
      return c.json(
        await call("knowledge", {
          project,
          ...input,
          ...(input.action === "import"
            ? { topic: specs[input.index].kind, parts: chunks(input.text) }
            : {}),
        }),
      );
    }
    if (project && path.endsWith("/brief")) {
      const raw = write
        ? await call("editBrief", {
            project,
            ...check(editBrief.safeParse(data)),
          })
        : await call("brief", { project });
      return c.json(present(raw));
    }
    const chat = project && path.endsWith("/chat");
    if (chat && !write) throw new Refusal(400);
    if (!write) {
      if (
        path.endsWith("/recover") ||
        path.endsWith("/resume") ||
        path.endsWith("/resolve")
      )
        throw new Refusal(400);
      return c.json(
        project
          ? await call("list", { project })
          : await call("status", { task }),
      );
    }
    if (path.endsWith("/recover"))
      return c.json(
        await call("recover", {
          task,
          operation: check(uuid.safeParse(data?.operation)),
        }),
      );
    if (path.endsWith("/resolve"))
      return c.json(
        await call("resolve", { task, ...check(review.safeParse(data)) }),
      );
    if (!project && !path.endsWith("/resume")) throw new Refusal(400);
    const key = check(requestKey.safeParse(c.req.header("Idempotency-Key")));
    let submission;
    if (chat) {
      const input = check(consult.safeParse(data));
      const snapshot = await call("brief", { project });
      if (snapshot.version !== input.briefVersion) throw new Refusal(409);
      submission = {
        ...input,
        workspace: 1,
        mode: "manual",
        privacy: "private",
        goal: promptFor(snapshot.data, input.message),
      };
    }
    const saved = project
      ? await call("submit", {
          project,
          key,
          ...(submission ?? check(job.safeParse(data))),
        })
      : await call("resume", { task, key, ...check(retry.safeParse(data)) });
    const ref = { task: saved.id, operation: saved.operation };
    const reply = {
      ...saved,
      statusUrl:
        "/api/v1/" +
        (client ? "external/" + client + "/" : "") +
        "tasks/" +
        saved.id,
    };
    const current = await call(client ? "poll" : "status", { task: saved.id });
    if (saved.replay && current.state !== "queued") return c.json(reply, 202);
    const allowed = await routes(project || current.project);
    const claim = await call("claim", {
      ...ref,
      candidates: candidates(allowed, env),
    });
    if (claim.pause)
      return c.json(
        { ...reply, reason: claim.pause },
        claim.pause === "quota" ? 429 : 202,
      );
    try {
      const selected = allowed.find(
        (x) =>
          x.id === claim.id &&
          x.provider === claim.provider &&
          x.model === claim.model,
      );
      if (!selected || !candidates([selected], env).length) throw Error();
      const result = await invoke(
        { ...claim, privacy: selected.privacy },
        env.KEY_WRAP_SECRET,
      );
      await call("finish", { ...ref, ...result });
      if (result.rejected === 429)
        return c.json({ ...reply, reason: "provider_quota" }, 429);
    } catch {
      await call("unknown", ref);
    }
    if (chat && project) {
      try {
        const e = await call("docs", { project });
        if (!e.base) await draftSet(project, null);
      } catch {
        return c.json({ ...reply, documents: "pending" }, 202);
      }
    }
    return c.json(reply, 202);
  },
);
