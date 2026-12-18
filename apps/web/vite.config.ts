import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import api from "../api/src/index";
export default defineConfig(({ mode }) => ({
  esbuild: { jsx: "automatic" },
  plugins: [
    tailwindcss(),
    {
      name: "local-worker",
      configureServer(server) {
        const env = loadEnv(mode, process.cwd(), "");
        server.middlewares.use("/api", async (req, res, next) => {
          try {
            const chunks: Buffer[] = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 65536) {
                res.writeHead(413);
                res.end();
                return;
              }
              chunks.push(chunk);
            }
            const r = await api.request(
              "http://localhost/api" + req.url,
              {
                method: req.method,
                headers: req.headers as HeadersInit,
                body: size ? Buffer.concat(chunks).toString() : undefined,
              },
              {
                COST_MODE: env.COST_MODE || "zero-only",
                CLIENT_KEY_PEPPER: env.CLIENT_KEY_PEPPER,
                INTEGRATION_TARGETS: env.INTEGRATION_TARGETS,
                QUALITY_PUBLIC_KEY: env.QUALITY_PUBLIC_KEY,
                RELEASE_SETTINGS: env.RELEASE_SETTINGS,
                SITE_PROOF: env.SITE_PROOF,
                ALLOWED_ORIGIN: env.ALLOWED_ORIGIN || "http://localhost:5173",
                SUPABASE_URL: env.SUPABASE_URL,
                SUPABASE_PUBLISHABLE_KEY: env.SUPABASE_PUBLISHABLE_KEY,
                WORKER_PROOF: env.WORKER_PROOF,
                KEY_WRAP_SECRET: env.KEY_WRAP_SECRET,
                FREE_ROUTES: env.FREE_ROUTES,
                FIGMA_PROJECT_ID: env.FIGMA_PROJECT_ID,
                FIGMA_FILE_KEY: env.FIGMA_FILE_KEY,
                FIGMA_READ_TOKEN: env.FIGMA_READ_TOKEN,
                GITHUB_APP_ID: env.GITHUB_APP_ID,
                GITHUB_APP_PRIVATE_KEY: env.GITHUB_APP_PRIVATE_KEY,
                GITHUB_TARGETS: env.GITHUB_TARGETS,
              },
            );
            res.writeHead(r.status, Object.fromEntries(r.headers));
            res.end(await r.text());
          } catch (e) {
            next(e);
          }
        });
      },
    },
  ],
}));
