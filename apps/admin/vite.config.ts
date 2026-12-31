import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import { serveBrandFontsPlugin } from "../../scripts/viteBrandFontsPlugin";

/** Public mount path of the admin app on the unified server (see apps/web/src/adminApp.ts). */
const ADMIN_BASE_PATH = "/admin/";

/**
 * In dev the app calls its own origin (same as production on the unified server), so API
 * paths are proxied to the backend. Override with ADMIN_API_PROXY_TARGET if needed.
 */
const API_PROXY_TARGET = process.env.ADMIN_API_PROXY_TARGET ?? "http://localhost:4000";
const API_PATHS = ["/trpc-admin", "/trpc", "/api", "/google/drive", "/uploads", "/wp-uploads"];

export default defineConfig({
  base: ADMIN_BASE_PATH,
  plugins: [solidPlugin(), tailwindcss(), serveBrandFontsPlugin()],
  clearScreen: false,
  server: {
    port: 5177,
    strictPort: true,
    proxy: Object.fromEntries(
      API_PATHS.map((apiPath) => [apiPath, { target: API_PROXY_TARGET, changeOrigin: true }]),
    ),
  },
});
