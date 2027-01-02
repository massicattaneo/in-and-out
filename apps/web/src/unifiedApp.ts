import { Hono } from "hono";
import { ADMIN_BASE_PATH } from "./adminApp.js";
import { CENTER_BASE_PATH } from "./centerApp.js";
import { registerLegacyServiceWorkerCleanupRoutes } from "./legacyServiceWorker.js";
import { WORKER_BASE_PATH } from "./workerApp.js";

export interface UnifiedAppOptions {
  apiApp: Hono;
  webHono: Hono;
  /** Optional static center SPA app, mounted under `/center`. */
  centerHono?: Hono;
  /** Optional static worker SPA app, mounted under `/worker`. */
  workerHono?: Hono;
  /** Optional static admin SPA app, mounted under `/admin`. */
  adminHono?: Hono;
}

/** Composes the backend API, the center/worker/admin SPAs and the SSR web Hono app behind one process/port dispatcher. */
export function createUnifiedApp({
  apiApp,
  webHono,
  centerHono,
  workerHono,
  adminHono,
}: UnifiedAppOptions): Hono {
  const root = new Hono();

  root.get("/health", (c) => {
    return c.json({ ok: true, service: "in-and-out-unified" });
  });

  // Must run before SPA/SSR catch-alls so legacy `/sw.js` and `/admin/sw.js`
  // always return JavaScript (never HTML) and force-evict old Workbox caches.
  registerLegacyServiceWorkerCleanupRoutes(root);

  root.all("/trpc/*", (c) => apiApp.fetch(c.req.raw));
  root.all("/trpc-desktop/*", (c) => apiApp.fetch(c.req.raw));
  root.all("/trpc-admin/*", (c) => apiApp.fetch(c.req.raw));
  root.all("/trpc-worker/*", (c) => apiApp.fetch(c.req.raw));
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

  if (adminHono) {
    root.all(ADMIN_BASE_PATH, (c) => adminHono.fetch(c.req.raw));
    root.all(`${ADMIN_BASE_PATH}/*`, (c) => adminHono.fetch(c.req.raw));
  }

  root.all("*", (c) => webHono.fetch(c.req.raw));

  return root;
}
