import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import { serveBrandFontsPlugin } from "../../scripts/viteBrandFontsPlugin";

/** Public mount path of the worker app on the unified server (see apps/web/src/workerApp.ts). */
const WORKER_BASE_PATH = "/worker/";

/**
 * In dev the app calls its own origin (same as production on the unified server), so API
 * paths are proxied to the backend. Override with WORKER_API_PROXY_TARGET if needed.
 */
const API_PROXY_TARGET = process.env.WORKER_API_PROXY_TARGET ?? "http://localhost:4000";
const API_PATHS = ["/trpc-desktop", "/trpc", "/api", "/google/drive", "/uploads", "/wp-uploads"];

export default defineConfig({
  base: WORKER_BASE_PATH,
  plugins: [solidPlugin(), tailwindcss(), serveBrandFontsPlugin()],
  clearScreen: false,
  server: {
    port: 5176,
    strictPort: true,
    proxy: Object.fromEntries(
      API_PATHS.map((apiPath) => [apiPath, { target: API_PROXY_TARGET, changeOrigin: true }]),
    ),
  },
});
