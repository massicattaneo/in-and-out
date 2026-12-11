import type { Hono } from "hono";
import { createStaticSpaApp } from "./staticSpaApp.js";

/** Public mount path of the admin SPA (must match `base` in apps/admin/vite.config.ts). */
export const ADMIN_BASE_PATH = "/admin";

export interface AdminStaticAppOptions {
  /** Absolute path of the admin Vite build output (contains `index.html` and `assets/`). */
  distRoot: string;
  basePath?: string;
}

/** Serves the client-only admin SPA (Vite build) as static assets under `basePath`. */
export function createAdminStaticApp({
  distRoot,
  basePath = ADMIN_BASE_PATH,
}: AdminStaticAppOptions): Promise<Hono> {
  return createStaticSpaApp({
    distRoot,
    basePath,
    appName: "admin",
    packageName: "@in-and-out/admin",
  });
}
