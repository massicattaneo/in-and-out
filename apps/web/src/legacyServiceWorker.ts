import type { Hono } from "hono";

/**
 * Legacy PWA Service Worker URLs from the previous `in-and-out-belleza` app
 * (`vite-plugin-pwa` mounted `/sw.js` for the customer site and `/admin/sw.js`
 * for the admin app, plus common fallback names).
 */
export const LEGACY_SERVICE_WORKER_PATHS = [
  "/sw.js",
  "/service-worker.js",
  "/admin/sw.js",
  "/admin/service-worker.js",
] as const;

/**
 * Self-destructing Service Worker served on legacy SW URLs so returning browsers
 * immediately evict old Workbox caches, unregister the legacy SW, and reload
 * controlled tabs onto the new application.
 */
export const LEGACY_SERVICE_WORKER_CLEANUP_SCRIPT = `self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      } catch {
        // Ignore cache cleanup errors.
      }
      try {
        await self.registration.unregister();
      } catch {
        // Ignore unregister errors.
      }
      try {
        const windowClients = await self.clients.matchAll({ type: "window" });
        for (const client of windowClients) {
          if ("navigate" in client) {
            await client.navigate(client.url);
          }
        }
      } catch {
        // Ignore client navigation errors.
      }
    })(),
  );
});
`;

/** Registers no-cache self-unregistering Service Worker endpoints for legacy PWA paths. */
export function registerLegacyServiceWorkerCleanupRoutes(app: Hono): void {
  for (const swPath of LEGACY_SERVICE_WORKER_PATHS) {
    app.get(swPath, (c) =>
      c.body(LEGACY_SERVICE_WORKER_CLEANUP_SCRIPT, 200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
      }),
    );
  }
}
