import { defineConfig } from "vite";
export default defineConfig({
  build: {
    outDir: "apps/api/site-dist",
    lib: {
      entry: "apps/api/src/site.ts",
      formats: ["es"],
      fileName: () => "site.js",
    },
  },
});
