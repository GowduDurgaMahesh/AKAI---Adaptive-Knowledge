import { it, expect } from "vitest";
import api from "../apps/api/src/index";
import { readFileSync } from "node:fs";
const path = "/api/v1/health",
  origin = "https://studio.example.invalid";
const ready = {
  AKAI_STAGE: "production",
  AKAI_ACCESS: "enabled",
  COST_MODE: "zero-only",
  AKAI_REVISION: "f".repeat(40),
  ALLOWED_ORIGIN: origin,
};
it("ships preview, default and production workers paused", async () => {
  const config = JSON.parse(readFileSync("apps/api/wrangler.jsonc", "utf8"));
  for (const settings of [config, config.env.preview, config.env.production]) {
    const response = await api.request(path, {}, settings.vars);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
});
it.each([
  { AKAI_ACCESS: "paused" },
  { AKAI_ACCESS: "" },
  { AKAI_REVISION: "HEAD" },
  { COST_MODE: "paid" },
  { AKAI_STAGE: "unrecognised" },
  { ALLOWED_ORIGIN: "https://studio.example.invalid/path" },
])("refuses misconfigured studio %j", async (delta) => {
  for (const [method, url] of [
    ["GET", path],
    ["POST", "/api/v1/projects/test/chat"],
  ]) {
    const r = await api.request(url, { method }, { ...ready, ...delta });
    expect(r.status).toBe(503);
    expect(r.headers.get("Retry-After")).toBe("300");
  }
});
it("reports the configured revision only for the allowed web origin", async () => {
  const ok = await api.request(path, { headers: { Origin: origin } }, ready);
  expect(ok.headers.get("X-AKAI-Revision")).toEqual(ready.AKAI_REVISION);
  expect(ok.status).toBe(200);
  expect(
    (
      await api.request(
        path,
        { headers: { Origin: origin + ".invalid" } },
        ready,
      )
    ).status,
  ).toBe(403);
});
it("keeps authentication mandatory even when the studio is enabled", async () => {
  expect(
    (await api.request("/api/v1/projects/test/chat", { method: "POST" }, ready))
      .status,
  ).toBe(401);
});
