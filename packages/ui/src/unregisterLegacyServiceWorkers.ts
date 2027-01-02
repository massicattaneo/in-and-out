/**
 * Unregisters any leftover legacy PWA Service Workers (e.g. `/sw.js`, `/admin/sw.js`
 * from the previous app) and clears stale Cache Storage entries in the browser.
 * Safe to import in SSR environments (no-op when `window` or `navigator` is unavailable).
 */
export function unregisterLegacyServiceWorkers(): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return;
  }

  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((reg) => reg.unregister())))
      .catch(() => undefined);
  }

  if ("caches" in window) {
    void caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .catch(() => undefined);
  }
}
