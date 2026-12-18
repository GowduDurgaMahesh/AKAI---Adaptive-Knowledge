import { afterEach, expect, it, vi } from "vitest";
import {
  candidates,
  seal,
  unseal,
  invoke,
  type Env,
} from "../apps/api/src/dispatch";
import api from "../apps/api/src/index";
import type { RouteInfo } from "@akai/contracts";
const secret = "ab".repeat(32);
const sample = "placeholder-provider-key";
const route: RouteInfo = {
  id: crypto.randomUUID(),
  slot: "workspace",
  workspace: 1,
  priority: 0,
  provider: "groq",
  model: "fixture",
  privacy: "private",
};
const proof = {
  provider: route.provider,
  model: route.model,
  free: true,
  hardStop: true,
  expires: "2099-01-01T00:00:00.000Z",
  privacy: "private",
  limit: 1,
};
const env: Env = {
  COST_MODE: "zero-only",
  KEY_WRAP_SECRET: secret,
  WORKER_PROOF: "cd".repeat(32),
  SUPABASE_URL: "https://test.invalid",
  SUPABASE_PUBLISHABLE_KEY: "test",
  FREE_ROUTES: JSON.stringify([proof]),
};
const box = () => seal(secret, route.id, route.provider, route.model, sample);
afterEach(() => vi.unstubAllGlobals());
it("binds encrypted keys to a route and uses fresh nonces", async () => {
  const first = await box();
  expect(first.nonce).not.toEqual((await box()).nonce);
  expect(first.cipher).not.toContain(sample);
  const claim = { ...route, ...first, goal: "demo" };
  expect(await unseal(secret, claim)).toEqual(sample);
  await expect(
    unseal(secret, { ...claim, id: crypto.randomUUID() }),
  ).rejects.toThrow();
  await expect(
    unseal(secret, { ...claim, cipher: first.cipher + "ab" }),
  ).rejects.toThrow();
});
it("orders overrides before primary, gateway and backups", () => {
  const all: RouteInfo[] = [
    { ...route, id: "B", slot: "backup" },
    { ...route, id: "G", slot: "gateway" },
    { ...route, id: "P", slot: "primary" },
    route,
  ];
  expect(candidates(all, env).map((x) => x.id)).toEqual([
    route.id,
    "P",
    "G",
    "B",
  ]);
});
it("blocks unknown, expired, paid and privacy-incompatible settings", () => {
  for (const patch of [
    { free: false },
    { hardStop: false },
    { limit: 0 },
    { privacy: "public" },
    { expires: "2000-01-01T00:00:00.000Z" },
  ]) {
    expect(
      candidates([route], {
        ...env,
        FREE_ROUTES: JSON.stringify([{ ...proof, ...patch }]),
      }),
    ).toEqual([]);
  }
  for (const patch of [
    { COST_MODE: "paid" },
    { FREE_ROUTES: "bad" },
    { FREE_ROUTES: undefined },
  ]) {
    expect(candidates([route], { ...env, ...patch })).toEqual([]);
  }
});
it("does not pass echoed credentials to users", async () => {
  await expect(
    invoke({ ...route, ...(await box()), goal: "test" }, secret, async () =>
      Response.json({ choices: [{ message: { content: sample } }] }),
    ),
  ).rejects.toThrow();
});
const pid = crypto.randomUUID(),
  task = crypto.randomUUID(),
  operation = crypto.randomUUID();
const submit = () =>
  api.request(
    "/api/v1/projects/" + pid + "/tasks",
    {
      method: "POST",
      headers: {
        authorization: "Bearer example",
        "Idempotency-Key": "test-request-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        goal: "sample",
        workspace: 1,
        privacy: "private",
        approved: [route.id],
      }),
    },
    env,
  );
for (const outcome of [
  "timeout",
  "success",
  "exhausted",
  "conflict",
  "replay",
  "rate",
]) {
  it("handles " + outcome + " without duplicate dispatch", async () => {
    const claim = { ...route, ...(await box()), goal: "sample" };
    const commands: string[] = [];
    let calls = 0;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.startsWith("https://test.invalid/")) {
        const { cmd, args } = JSON.parse(init.body as string);
        commands.push(cmd);
        if (cmd === "submit")
          return Response.json(
            outcome === "conflict"
              ? { error: 409 }
              : { id: task, operation, replay: outcome === "replay" },
          );
        if (cmd === "status")
          return Response.json({
            state: outcome === "replay" ? "complete" : "queued",
          });
        if (cmd === "routes") return Response.json({ routes: [route] });
        if (cmd === "claim")
          return Response.json(
            outcome === "exhausted" ? { pause: "quota" } : claim,
          );
        if (cmd === "finish" && outcome === "success")
          expect(args.output).toBe("ok");
        return Response.json({ ok: true });
      }
      calls++;
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      if (outcome === "timeout") throw Error("timeout");
      if (outcome === "rate") return new Response("", { status: 429 });
      return Response.json({ choices: [{ message: { content: "ok" } }] });
    });
    const res = await submit();
    expect(res.status).toBe(
      outcome === "conflict"
        ? 409
        : ["exhausted", "rate"].includes(outcome)
          ? 429
          : 202,
    );
    expect(await res.text()).not.toContain(sample);
    expect(calls).toBe(
      ["conflict", "replay", "exhausted"].includes(outcome) ? 0 : 1,
    );
    if (outcome === "timeout") expect(commands.at(-1)).toBe("unknown");
    if (outcome === "success" || outcome === "rate")
      expect(commands.at(-1)).toBe("finish");
  });
}
it("rejects unauthenticated calls", async () => {
  const response = await api.request("/api/v1/providers", {}, env);
  expect(response.status).toBe(401);
});
