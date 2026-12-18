import { archive, digest } from "@akai/contracts";
type Settings = {
  SITE_ORIGIN: string;
  SITE_PROOF: string;
  SITE_VISIBILITY: string;
  SITE_PASSWORD?: string;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  COST_MODE: string;
};
const paths = {
  "/": "index.html",
  "/index.html": "index.html",
  "/styles.css": "styles.css",
  "/app.js": "app.js",
};
export default {
  async fetch(req: Request, env: Settings) {
    const u = new URL(req.url);
    const headers = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'self'; script-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    const stop = (status = 404) => new Response(null, { status, headers });
    try {
      if (
        !["GET", "HEAD"].includes(req.method) ||
        u.origin !== env.SITE_ORIGIN ||
        !Object.hasOwn(paths, u.pathname) ||
        env.COST_MODE !== "zero-only" ||
        !["private", "public"].includes(env.SITE_VISIBILITY) ||
        !/^[0-9a-f]{64}$/.test(env.SITE_PROOF) ||
        !env.SUPABASE_URL.startsWith("https://")
      )
        return stop();
      if (env.SITE_VISIBILITY === "private") {
        if (!env.SITE_PASSWORD || !/^[a-f0-9]{64}$/.test(env.SITE_PASSWORD))
          return stop();
        if (
          req.headers.get("Authorization") !==
          "Basic " + btoa("viewer:" + env.SITE_PASSWORD)
        ) {
          headers.set("WWW-Authenticate", 'Basic realm="Project"');
          return stop(401);
        }
      }
      const result = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/akai_site", {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          apikey: env.SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          origin: u.origin,
          visibility: env.SITE_VISIBILITY,
          proof: env.SITE_PROOF,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok) return stop(503);
      const data = (await result.json()) as {
        files: Record<string, string>;
        sha256: string;
        release: string;
      };
      if (!data.release) return stop();
      if ((await digest(archive(data.files))) !== data.sha256) return stop(503);
      const name = paths[u.pathname as keyof typeof paths];
      headers.set(
        "Content-Type",
        (
          {
            "index.html": "text/html",
            "app.js": "text/javascript",
            "styles.css": "text/css",
          } as Record<string, string>
        )[name] + "; charset=utf-8",
      );
      headers.set("X-AKAI-Release", data.release);
      headers.set("X-AKAI-SHA256", data.sha256);
      return new Response(req.method === "HEAD" ? null : data.files[name], {
        headers,
      });
    } catch {
      return stop(503);
    }
  },
};
