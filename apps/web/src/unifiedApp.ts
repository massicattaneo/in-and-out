import { Hono } from "hono";
import { CENTER_BASE_PATH } from "./centerApp.js";
import { WORKER_BASE_PATH } from "./workerApp.js";

export interface UnifiedAppOptions {
  apiApp: Hono;
  webHono: Hono;
  /** Optional static center SPA app, mounted under `/center`. */
  centerHono?: Hono;
  /** Optional static worker SPA app, mounted under `/worker`. */
  workerHono?: Hono;
}

/** Composes the backend API, the center/worker SPAs and the SSR web Hono app behind one process/port dispatcher. */
export function createUnifiedApp({
  apiApp,
  webHono,
  centerHono,
  workerHono,
}: UnifiedAppOptions): Hono {
  const root = new Hono();

  root.get("/health", (c) => {
    return c.json({ ok: true, service: "in-and-out-unified" });
  });

  root.all("/trpc/*", (c) => apiApp.fetch(c.req.raw));
  root.all("/trpc-desktop/*", (c) => apiApp.fetch(c.req.raw));
  root.all("/api/*", (c) => apiApp.fetch(c.req.raw));
  root.get("/google/drive/*", (c) => apiApp.fetch(c.req.raw));
  root.get("/uploads/*", (c) => apiApp.fetch(c.req.raw));
  root.get("/wp-uploads/*", (c) => apiApp.fetch(c.req.raw));

  if (centerHono) {
    root.all(CENTER_BASE_PATH, (c) => centerHono.fetch(c.req.raw));
    root.all(`${CENTER_BASE_PATH}/*`, (c) => centerHono.fetch(c.req.raw));
  }

  if (workerHono) {
    root.all(WORKER_BASE_PATH, (c) => workerHono.fetch(c.req.raw));
    root.all(`${WORKER_BASE_PATH}/*`, (c) => workerHono.fetch(c.req.raw));
  }

  root.all("*", (c) => webHono.fetch(c.req.raw));

  return root;
}
