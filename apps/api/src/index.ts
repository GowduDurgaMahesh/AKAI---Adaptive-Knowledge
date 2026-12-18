import { routing } from "./routing";
import type { Env } from "./dispatch";
import { Hono } from "hono";
import { zeroOnly } from "@akai/core";
import { health, type ApiError } from "@akai/contracts";
const app = new Hono<{ Bindings: Env }>();
function error(code: ApiError["code"], message: string): ApiError {
  return { code, message, requestId: crypto.randomUUID() };
}
app.use("*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
  const origin = c.req.header("Origin");
  if (origin && origin === c.env?.ALLOWED_ORIGIN)
    c.header("Access-Control-Allow-Origin", origin);
  c.header("Vary", "Origin");
});
// The external studio Worker has a separate switch from generated project sites.
app.use("*", async (c, next) => {
  const env = c.env;
  if (
    env?.AKAI_STAGE !== undefined ||
    env?.AKAI_ACCESS !== undefined ||
    env?.AKAI_REVISION !== undefined
  ) {
    const origin = env.ALLOWED_ORIGIN;
    const revision = env.AKAI_REVISION || "";
    if (
      !["preview", "production"].includes(env.AKAI_STAGE || "") ||
      env.AKAI_ACCESS !== "enabled" ||
      !zeroOnly(env.COST_MODE) ||
      !/^[a-f0-9]{40}$/.test(revision) ||
      !origin ||
      !/^https:\/\/[a-z0-9.-]+$/.test(origin) ||
      !URL.canParse(origin) ||
      new URL(origin).origin !== origin
    ) {
      c.header("Retry-After", "300");
      return c.json(error("MAINTENANCE", "Studio access paused."), 503);
    }
    c.header("X-AKAI-Revision", revision);
    if (c.req.header("Origin") && c.req.header("Origin") !== origin)
      return c.json(error("NOT_FOUND", "Route unavailable."), 403);
  }
  await next();
});
app.get("/api/v1/health", (c) =>
  zeroOnly(c.env?.COST_MODE)
    ? c.json(health.parse({ service: "akai", status: "ok", mode: "zero-only" }))
    : c.json(
        error("COST_MODE_BLOCKED", "Zero-cost mode must be configured."),
        503,
      ),
);
app.route("/api/v1", routing);
app.notFound((c) => c.json(error("NOT_FOUND", "Route unavailable."), 404));
app.onError((_, c) =>
  c.json(error("INTERNAL", "Request could not be processed."), 500),
);
export default app;
