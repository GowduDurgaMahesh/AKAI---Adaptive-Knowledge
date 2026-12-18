import { expect, it, vi } from "vitest";
import {
  connectors,
  mint,
  fingerprint,
  management,
} from "../apps/api/src/external";
const project = crypto.randomUUID();
const config = {
  project,
  url: "https://test.invalid/check",
  expires: "2099-01-01T00:00:00Z",
  zero: true,
  token: "private-server-token",
};
it("keeps client and master purposes distinct and requires a separate pepper", async () => {
  const env = { CLIENT_KEY_PEPPER: "b".repeat(64) };
  const key = mint(false);
  expect(key).toMatch(/^akai_c_[a-f0-9]{64}$/);
  expect(await fingerprint(env, key)).not.toEqual(
    await fingerprint(env, key.replace("_c_", "_m_")),
  );
  await expect(
    fingerprint({ ...env, WORKER_PROOF: env.CLIENT_KEY_PEPPER }, key),
  ).rejects.toThrow();
});
it("rejects approval scopes and connection without consent", () => {
  expect(
    management.safeParse({
      action: "issueKey",
      workspace: 6,
      limit: 1,
      days: 1,
      scopes: ["approve"],
      connection: null,
    }).success,
  ).toBe(false);
  expect(
    management.safeParse({
      action: "connect",
      kind: "github",
      binding: "0".repeat(64),
      consent: false,
    }).success,
  ).toBe(false);
});
it("blocks expired, misdirected, paid and ambiguous endpoints", async () => {
  for (const changes of [
    { url: "http://test.invalid" },
    { url: "https://test.invalid/?secret=x" },
    { project: crypto.randomUUID() },
    { zero: false },
    { expires: "2020-01-01T00:00:00Z" },
    { token: undefined },
  ]) {
    const c = await connectors(
      {
        INTEGRATION_TARGETS: JSON.stringify([
          { ...config, kind: "oauth", ...changes },
        ]),
      },
      project,
    );
    expect(c.configured.oauth).toBeUndefined();
  }
  const entry = { ...config, kind: "rest" };
  expect(
    (
      await connectors(
        { INTEGRATION_TARGETS: JSON.stringify([entry, entry]) },
        project,
      )
    ).configured.rest,
  ).toBeUndefined();
});
it("checks OAuth, REST, local health, MCP initialize and Figma without exposing tokens", async () => {
  const mock = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.redirect).toBe("error");
    if (url.startsWith("https://api.figma.com/"))
      return Response.json({ document: {} });
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer " + config.token,
    );
    if (init.method === "POST") {
      expect(JSON.parse(init.body as string).method).toBe("initialize");
      return Response.json({
        id: 1,
        result: { protocolVersion: "2025-03-26" },
      });
    }
    return Response.json({ ok: true });
  });
  vi.stubGlobal("fetch", mock);
  try {
    const env = {
      FIGMA_PROJECT_ID: project,
      FIGMA_FILE_KEY: "sample",
      FIGMA_READ_TOKEN: config.token,
      INTEGRATION_TARGETS: JSON.stringify(
        ["rest", "oauth", "mcp", "local"].map((kind) => ({ ...config, kind })),
      ),
    };
    const c = await connectors(env, project);
    expect(JSON.stringify(c)).not.toContain(config.token);
    for (const test of Object.values(c.configured)) await test.test();
    expect(mock).toHaveBeenCalledTimes(5);
  } finally {
    vi.unstubAllGlobals();
  }
});
