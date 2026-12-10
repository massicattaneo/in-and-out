import { Hono } from "hono";
import { CENTER_BASE_PATH } from "./centerApp.js";

export interface UnifiedAppOptions {
  apiApp: Hono;
  webHono: Hono;
  /** Optional static center SPA app, mounted under `/center`. */
  centerHono?: Hono;
}

/** Composes the backend API, the center SPA and the SSR web Hono app behind one process/port dispatcher. */
export function createUnifiedApp({ apiApp, webHono, centerHono }: UnifiedAppOptions): Hono {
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

  root.all("*", (c) => webHono.fetch(c.req.raw));

  return root;
}
