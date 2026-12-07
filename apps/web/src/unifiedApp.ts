import { Hono } from "hono";

export interface UnifiedAppOptions {
  apiApp: Hono;
  webHono: Hono;
}

/** Composes the backend API Hono app and SSR web Hono app behind one process/port dispatcher. */
export function createUnifiedApp({ apiApp, webHono }: UnifiedAppOptions): Hono {
  const root = new Hono();

  root.get("/health", (c) => {
    return c.json({ ok: true, service: "in-and-out-unified" });
  });

  root.all("/trpc/*", (c) => apiApp.fetch(c.req.raw));
  root.all("/api/*", (c) => apiApp.fetch(c.req.raw));
  root.get("/google/drive/*", (c) => apiApp.fetch(c.req.raw));
  root.get("/uploads/*", (c) => apiApp.fetch(c.req.raw));
  root.get("/wp-uploads/*", (c) => apiApp.fetch(c.req.raw));

  root.all("*", (c) => webHono.fetch(c.req.raw));

  return root;
}
