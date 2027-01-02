import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createUnifiedApp } from "./unifiedApp.js";

describe("createUnifiedApp", () => {
  it("routes API and media paths to apiApp and SSR/static routes to webHono", async () => {
    const apiApp = new Hono();
    apiApp.all("/trpc/*", (c) => c.json({ target: "api", path: c.req.path }));
    apiApp.all("/trpc-desktop/*", (c) => c.json({ target: "api", path: c.req.path }));
    apiApp.all("/trpc-admin/*", (c) => c.json({ target: "api", path: c.req.path }));
    apiApp.all("/trpc-worker/*", (c) => c.json({ target: "api", path: c.req.path }));
    apiApp.all("/api/*", (c) => c.json({ target: "api", path: c.req.path }));
    apiApp.get("/google/drive/*", (c) => c.json({ target: "api", path: c.req.path }));
    apiApp.get("/uploads/*", (c) => c.json({ target: "api", path: c.req.path }));

    const webHono = new Hono();
    webHono.all("*", (c) => c.json({ target: "web", path: c.req.path }));

    const centerHono = new Hono();
    centerHono.all("*", (c) => c.json({ target: "center", path: c.req.path }));

    const workerHono = new Hono();
    workerHono.all("*", (c) => c.json({ target: "worker", path: c.req.path }));

    const adminHono = new Hono();
    adminHono.all("*", (c) => c.json({ target: "admin", path: c.req.path }));

    const unified = createUnifiedApp({ apiApp, webHono, centerHono, workerHono, adminHono });

    const healthRes = await unified.request("http://localhost:3000/health");
    expect(healthRes.status).toBe(200);
    await expect(healthRes.json()).resolves.toEqual({ ok: true, service: "in-and-out-unified" });

    for (const apiPath of [
      "/trpc/health.check",
      "/trpc-desktop/auth.me",
      "/trpc-admin/auth.me",
      "/trpc-worker/health",
      "/api/auth/session",
      "/api/careers/apply",
      "/google/drive/treatments/cejas.jpg",
      "/uploads/photo.jpg",
    ]) {
      const res = await unified.request(`http://localhost:3000${apiPath}`);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ target: "api", path: apiPath });
    }

    for (const webPath of [
      "/es",
      "/en/privacy",
      "/favicon.ico",
      "/assets/index.js",
      "/robots.txt",
    ]) {
      const res = await unified.request(`http://localhost:3000${webPath}`);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ target: "web", path: webPath });
    }

    for (const centerPath of ["/center", "/center/", "/center/citas", "/center/assets/a.js"]) {
      const res = await unified.request(`http://localhost:3000${centerPath}`);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ target: "center", path: centerPath });
    }

    const lookalike = await unified.request("http://localhost:3000/centers");
    await expect(lookalike.json()).resolves.toEqual({ target: "web", path: "/centers" });

    for (const workerPath of ["/worker", "/worker/", "/worker/agenda", "/worker/assets/a.js"]) {
      const res = await unified.request(`http://localhost:3000${workerPath}`);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ target: "worker", path: workerPath });
    }

    const workerLookalike = await unified.request("http://localhost:3000/workers");
    await expect(workerLookalike.json()).resolves.toEqual({ target: "web", path: "/workers" });

    for (const adminPath of ["/admin", "/admin/", "/admin/settings", "/admin/assets/a.js"]) {
      const res = await unified.request(`http://localhost:3000${adminPath}`);
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ target: "admin", path: adminPath });
    }

    const adminLookalike = await unified.request("http://localhost:3000/admins");
    await expect(adminLookalike.json()).resolves.toEqual({ target: "web", path: "/admins" });

    for (const swPath of [
      "/sw.js",
      "/service-worker.js",
      "/admin/sw.js",
      "/admin/service-worker.js",
    ]) {
      const swRes = await unified.request(`http://localhost:3000${swPath}`);
      expect(swRes.status).toBe(200);
      expect(swRes.headers.get("content-type")).toContain("application/javascript");
      expect(swRes.headers.get("cache-control")).toContain("no-store");
      const swBody = await swRes.text();
      expect(swBody).toContain("self.skipWaiting()");
      expect(swBody).toContain("self.registration.unregister()");
      expect(swBody).toContain("caches.delete");
    }
  });
});
