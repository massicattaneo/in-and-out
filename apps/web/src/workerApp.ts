import type { Hono } from "hono";
import { createStaticSpaApp } from "./staticSpaApp.js";

/** Public mount path of the worker SPA (must match `base` in apps/worker/vite.config.ts). */
export const WORKER_BASE_PATH = "/worker";

export interface WorkerStaticAppOptions {
  /** Absolute path of the worker Vite build output (contains `index.html` and `assets/`). */
  distRoot: string;
  basePath?: string;
}

/** Serves the client-only worker SPA (Vite build) as static assets under `basePath`. */
export function createWorkerStaticApp({
  distRoot,
  basePath = WORKER_BASE_PATH,
}: WorkerStaticAppOptions): Promise<Hono> {
  return createStaticSpaApp({
    distRoot,
    basePath,
    appName: "worker",
    packageName: "@in-and-out/worker",
  });
}
