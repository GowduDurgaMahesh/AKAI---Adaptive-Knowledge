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

import { freeNemotron, routeSpec } from "@akai/contracts";
const publicRoute = {
  ...route,
  provider: "openrouter",
  model: freeNemotron,
  privacy: "public",
} as const;
async function fictional() {
  return {
    ...publicRoute,
    ...(await seal(secret, route.id, "openrouter", freeNemotron, sample)),
    goal: "Fictional inventory",
  };
}
it.each([
  freeNemotron.replace(":free", ""),
  "sample:free",
  "vendor/model:paid:free",
  "vendor/a/b:free",
])("blocks invalid or paid model %s before network access", async (model) => {
  const send = vi.fn();
  expect(await invoke({ ...(await fictional()), model }, secret, send)).toEqual(
    { rejected: 403 },
  );
  expect(send).not.toHaveBeenCalled();
});
it("excludes NVIDIA free routes from private work", async () => {
  const r = { ...publicRoute, privacy: "private" } as const;
  expect(routeSpec.safeParse({ ...r, key: sample }).success).toBe(false);
  expect(
    candidates([r], {
      ...env,
      FREE_ROUTES: JSON.stringify([
        { ...proof, provider: r.provider, model: r.model },
      ]),
    }),
  ).toEqual([]);
  const send = vi.fn();
  expect(
    await invoke({ ...(await fictional()), privacy: "private" }, secret, send),
  ).toEqual({ rejected: 403 });
  expect(send).not.toHaveBeenCalled();
});
it.each([
  [{}, 403],
  [{ is_free_tier: false }, 403],
  [{ is_free_tier: true }, 429],
  [{ is_free_tier: true, free_model_daily_requests: { remaining: 0 } }, 429],
  [{ is_free_tier: true, free_model_daily_requests: {} }, 429],
] as const)(
  "withholds prompt on unavailable free access %j",
  async (data, rejected) => {
    const send = vi.fn(async () => Response.json({ data }));
    expect(await invoke(await fictional(), secret, send)).toEqual({ rejected });
    expect(send.mock.calls).toHaveLength(1);
  },
);
it("checks the account without prompt and caps prices on one completion", async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        data: {
          is_free_tier: true,
          free_model_daily_requests: { remaining: 1 },
        },
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        usage: { cost: 0 },
        choices: [{ message: { content: "AKAI_OK" } }],
      }),
    );
  expect(await invoke(await fictional(), secret, send)).toEqual({
    output: "AKAI_OK",
  });
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0][0]).toBe("https://openrouter.ai/api/v1/key");
  expect(send.mock.calls[0][1]?.body).toBeUndefined();
  expect(JSON.parse(String(send.mock.calls[1][1]?.body))).toMatchObject({
    model: freeNemotron,
    provider: {
      allow_fallbacks: false,
      max_price: { prompt: 0, completion: 0, request: 0 },
    },
  });
});
