import { it, expect, vi } from "vitest";
import { targetFor, liveCheck } from "../apps/api/src/release";
import site from "../apps/api/src/site";
import type { Publication } from "@akai/contracts";
const project = crypto.randomUUID(),
  origin = "https://site.invalid",
  proof = "a".repeat(64);
const settings = {
  origin,
  project,
  visibility: "private",
  zero: true,
  isolated: true,
  expires: "2099-01-01T00:00:00Z",
};
const env = {
  SITE_PROOF: proof,
  QUALITY_PUBLIC_KEY: "pub",
  RELEASE_SETTINGS: JSON.stringify(settings),
};
it("requires an isolated, current, zero-cost target bound to this project", async () => {
  expect(await targetFor(env, project)).toMatchObject(settings);
  for (const change of [
    { zero: false },
    { isolated: false },
    { project: crypto.randomUUID() },
    { origin: "http://site.invalid" },
    { expires: "2025-01-01T00:00:00Z" },
  ]) {
    expect(
      await targetFor(
        {
          ...env,
          RELEASE_SETTINGS: JSON.stringify({ ...settings, ...change }),
        },
        project,
      ),
    ).toBeNull();
  }
  for (const change of [
    { ALLOWED_ORIGIN: origin },
    { SITE_PROOF: "" },
    { WORKER_PROOF: proof },
    { QUALITY_PUBLIC_KEY: "" },
  ])
    expect(await targetFor({ ...env, ...change }, project)).toBeNull();
});
it("refuses forged receipts", async () => {
  await expect(
    liveCheck(
      { payload: btoa("{}"), signature: btoa("a".repeat(64)) },
      btoa("b".repeat(32)),
      {} as Publication,
    ),
  ).rejects.toThrow();
});
it("checks private access before retrieval and blocks mismatched content", async () => {
  const config = {
    SITE_ORIGIN: origin,
    SITE_PROOF: proof,
    SITE_PASSWORD: "b".repeat(64),
    SITE_VISIBILITY: "private",
    SUPABASE_URL: "https://db.invalid",
    SUPABASE_PUBLISHABLE_KEY: "fixture",
    COST_MODE: "zero-only",
  };
  const get = async (path: string, password = "") =>
    (
      await site.fetch(
        new Request(origin + path, {
          headers: { Authorization: "Basic " + btoa("viewer:" + password) },
        }),
        config,
      )
    ).status;
  const fetcher = vi.fn(async () =>
    Response.json({
      release: project,
      files: { "index.html": "changed" },
      sha256: proof,
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  try {
    expect(await get("/")).toBe(401);
    expect(await get("/", proof)).toBe(401);
    expect(await get("/.env", config.SITE_PASSWORD)).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
    expect(await get("/", config.SITE_PASSWORD)).toBe(503);
    expect(fetcher).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
