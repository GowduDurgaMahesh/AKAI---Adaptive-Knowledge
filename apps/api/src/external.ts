import { z } from "zod";
import { digest } from "@akai/contracts";
import { github, targets } from "./github";
import type { Env } from "./dispatch";
const kinds = ["github", "figma", "rest", "oauth", "mcp", "local"] as const;
const kind = z.enum(kinds);
export type Kind = z.infer<typeof kind>;
export const management = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("issueKey"),
    workspace: z.number().int().min(1).max(6),
    days: z.number().int().min(1).max(90),
    limit: z.number().int().min(1).max(10000),
    scopes: z
      .array(z.enum(["submit", "resume", "status", "knowledge"]))
      .min(1)
      .max(4),
    connection: z.uuid().nullable(),
  }),
  z.strictObject({ action: z.literal("revokeKey"), id: z.uuid() }),
  z.strictObject({ action: z.enum(["rotateMaster", "revokeMaster"]) }),
  z.strictObject({
    action: z.literal("checkMaster"),
    key: z.string().regex(/^akai_m_[a-f0-9]{64}$/),
  }),
  z.strictObject({
    action: z.literal("connect"),
    kind,
    consent: z.literal(true),
    binding: z.string().length(64),
  }),
  z.strictObject({ action: z.literal("disconnect"), kind }),
]);
const utf = new TextEncoder();
const hex = (a: Uint8Array) =>
  Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
export function mint(master: boolean) {
  return (
    (master ? "akai_m_" : "akai_c_") +
    hex(crypto.getRandomValues(new Uint8Array(32)))
  );
}
export async function fingerprint(env: Env, key: string) {
  const p = env.CLIENT_KEY_PEPPER;
  if (
    !p ||
    !/^[a-f0-9]{64}$/.test(p) ||
    [env.WORKER_PROOF, env.KEY_WRAP_SECRET, env.SITE_PROOF].includes(p)
  )
    throw Error();
  const h = await crypto.subtle.importKey(
    "raw",
    utf.encode(p),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(
    new Uint8Array(
      await crypto.subtle.sign("HMAC", h, utf.encode("AKAI/v1/" + key)),
    ),
  );
}
const endpoint = z.strictObject({
  project: z.uuid(),
  kind: z.enum(["rest", "oauth", "mcp", "local"]),
  url: z.string().url(),
  token: z.string().min(12).max(4000).optional(),
  zero: z.literal(true),
  expires: z.iso.datetime(),
});
export async function connectors(env: Env, project: string) {
  const configured: Partial<
    Record<Kind, { label: string; binding: string; test: () => Promise<void> }>
  > = {};
  async function add(
    k: Kind,
    label: string,
    config: unknown,
    test: () => Promise<void>,
  ) {
    configured[k] = {
      label,
      binding: await digest(utf.encode(JSON.stringify([project, k, config]))),
      test,
    };
  }
  const repos = targets(env, project);
  if (repos.length)
    await add(
      "github",
      repos.map((r) => r.repo).join(", "),
      [repos, env.GITHUB_APP_ID],
      async () => {
        for (const r of repos) await github(env, project, r.repo, false);
      },
    );
  const file = env.FIGMA_FILE_KEY;
  if (
    env.FIGMA_PROJECT_ID === project &&
    file &&
    /^[a-zA-Z0-9]+$/.test(file) &&
    env.FIGMA_READ_TOKEN
  )
    await add("figma", "Figma file " + file, file, async () => {
      const res = await fetch(
        "https://api.figma.com/v1/files/" + file + "?depth=1",
        {
          headers: { "X-Figma-Token": env.FIGMA_READ_TOKEN! },
          redirect: "error",
          signal: AbortSignal.timeout(6000),
        },
      );
      if (!res.ok || !((await res.json()) as { document?: unknown }).document)
        throw Error();
    });
  let entries: z.infer<typeof endpoint>[] = [];
  try {
    entries = z
      .array(endpoint)
      .max(30)
      .parse(JSON.parse(env.INTEGRATION_TARGETS || "[]"));
  } catch {}
  for (const e of entries) {
    const u = new URL(e.url);
    if (
      e.project !== project ||
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !u.hostname.includes(".") ||
      /^[\d.]+$/.test(u.hostname) ||
      Date.parse(e.expires) <= Date.now() ||
      (!e.token && e.kind !== "rest") ||
      entries.filter((x) => x.project === project && x.kind === e.kind)
        .length !== 1
    )
      continue;
    await add(e.kind, u.origin, [e.url, e.expires], async () => {
      const mcp = e.kind === "mcp";
      const res = await fetch(u.href, {
        method: mcp ? "POST" : "GET",
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        headers: {
          Accept: mcp
            ? "application/json, text/event-stream"
            : "application/json",
          ...(e.token ? { Authorization: "Bearer " + e.token } : {}),
          ...(mcp ? { "Content-Type": "application/json" } : {}),
        },
        body: mcp
          ? JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "initialize",
              params: {
                protocolVersion: "2025-03-26",
                clientInfo: { name: "AKAI", version: "1" },
                capabilities: {},
              },
            })
          : undefined,
      });
      if (
        !res.ok ||
        !res.headers.get("content-type")?.includes("application/json")
      )
        throw Error();
      const data = (await res.json()) as {
        id?: number;
        result?: { protocolVersion?: string };
        ok?: boolean;
      };
      if (
        mcp
          ? !(data.id === 1 && data.result?.protocolVersion)
          : e.kind === "local"
            ? data.ok !== true
            : !data || typeof data !== "object"
      )
        throw Error();
    });
  }
  const bindings = Object.fromEntries(
    Object.entries(configured).map(([k, v]) => [k, v.binding]),
  );
  return {
    configured,
    bindings,
    options: kinds.map((kind) => ({
      kind,
      label: configured[kind]?.label,
      binding: bindings[kind],
    })),
  };
}
