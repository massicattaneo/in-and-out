import type { Hono } from "hono";
import { createStaticSpaApp } from "./staticSpaApp.js";

/** Public mount path of the center SPA (must match `base` in apps/center/vite.config.ts). */
export const CENTER_BASE_PATH = "/center";

export interface CenterStaticAppOptions {
  /** Absolute path of the center Vite build output (contains `index.html` and `assets/`). */
  distRoot: string;
  basePath?: string;
}

/** Serves the client-only center SPA (Vite build) as static assets under `basePath`. */
export function createCenterStaticApp({
  distRoot,
  basePath = CENTER_BASE_PATH,
}: CenterStaticAppOptions): Promise<Hono> {
  return createStaticSpaApp({
    distRoot,
    basePath,
    appName: "center",
    packageName: "@in-and-out/center",
  });
}
