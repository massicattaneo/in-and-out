import { describe, expect, it, vi } from "vitest";
import {
  createAnonymousSsrHeaders,
  createSsrMicroCache,
  isPublicCacheablePath,
  resolveSsrCacheKey,
} from "./ssrCache.js";

describe("ssrCache", () => {
  it("only allows public catalog/marketing routes and bypasses private/auth/query requests", () => {
    expect(isPublicCacheablePath("/es")).toBe(true);
    expect(isPublicCacheablePath("/en/")).toBe(true);
    expect(isPublicCacheablePath("/es/tratamientos")).toBe(true);
    expect(isPublicCacheablePath("/es/tratamientos/faciales")).toBe(true);
    expect(isPublicCacheablePath("/en/products/crema")).toBe(true);

    expect(isPublicCacheablePath("/es/mi-cuenta")).toBe(false);
    expect(isPublicCacheablePath("/en/account")).toBe(false);
    expect(isPublicCacheablePath("/es/checkout")).toBe(false);
    expect(isPublicCacheablePath("/es/reservar")).toBe(false);
    expect(isPublicCacheablePath("/center")).toBe(false);

    const anonHeaders = new Headers();
    expect(resolveSsrCacheKey("https://inandoutbelleza.es/es/productos", anonHeaders)).toBe(
      "https://inandoutbelleza.es|/es/productos",
    );
    expect(
      resolveSsrCacheKey("https://inandoutbelleza.es/es/productos?centro=salitre", anonHeaders),
    ).toBeNull();

    const authCookieHeaders = new Headers({
      cookie: "better-auth.session_token=secret123; in_and_out_locale=es",
    });
    expect(resolveSsrCacheKey("https://inandoutbelleza.es/es", authCookieHeaders)).toBeNull();

    const localeOnlyCookieHeaders = new Headers({ cookie: "in_and_out_locale=es" });
    expect(resolveSsrCacheKey("https://inandoutbelleza.es/es", localeOnlyCookieHeaders)).toBe(
      "https://inandoutbelleza.es|/es",
    );
  });

  it("strips cookies and authorization from anonymous render headers", () => {
    const raw = new Headers({
      cookie: "in_and_out_locale=es",
      authorization: "Bearer secret",
      "accept-language": "es-ES",
      host: "inandoutbelleza.es",
    });
    const clean = createAnonymousSsrHeaders(raw);
    expect(clean.get("cookie")).toBeNull();
    expect(clean.get("authorization")).toBeNull();
    expect(clean.get("accept-language")).toBe("es-ES");
    expect(clean.get("host")).toBe("inandoutbelleza.es");
  });

  it("coalesces concurrent cold requests via single-flight and serves fresh hits", async () => {
    let nowMs = 1_000;
    const cache = createSsrMicroCache({
      freshTtlMs: 30_000,
      staleTtlMs: 90_000,
      now: () => nowMs,
    });

    const producer = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      return "<html>v1</html>";
    });

    const [a, b, c] = await Promise.all([
      cache.getOrRender("k1", producer),
      cache.getOrRender("k1", producer),
      cache.getOrRender("k1", producer),
    ]);

    expect(producer).toHaveBeenCalledTimes(1);
    expect(a.html).toBe("<html>v1</html>");
    expect(b.html).toBe("<html>v1</html>");
    expect(c.html).toBe("<html>v1</html>");
    expect(a.status).toBe("MISS");

    nowMs += 5_000;
    const hit = await cache.getOrRender("k1", producer);
    expect(hit.status).toBe("HIT");
    expect(hit.html).toBe("<html>v1</html>");
    expect(producer).toHaveBeenCalledTimes(1);
  });

  it("serves stale immediately and refreshes in background, and enforces LRU maxEntries", async () => {
    let nowMs = 1_000;
    let version = 1;
    const cache = createSsrMicroCache({
      freshTtlMs: 10_000,
      staleTtlMs: 40_000,
      maxEntries: 2,
      now: () => nowMs,
    });

    const producer = vi.fn(async () => `<html>v${version++}</html>`);

    const miss = await cache.getOrRender("k1", producer);
    expect(miss).toEqual({ html: "<html>v1</html>", status: "MISS" });

    // Enter stale window
    nowMs += 15_000;
    const stale = await cache.getOrRender("k1", producer);
    expect(stale).toEqual({ html: "<html>v1</html>", status: "STALE" });

    // Wait a tick for background refresh to complete
    await new Promise((resolve) => setTimeout(resolve, 10));
    const refreshed = await cache.getOrRender("k1", producer);
    expect(refreshed).toEqual({ html: "<html>v2</html>", status: "HIT" });

    // Test LRU eviction (maxEntries = 2)
    await cache.getOrRender("k2", async () => "<html>k2</html>");
    await cache.getOrRender("k3", async () => "<html>k3</html>");
    expect(cache.size).toBe(2);
    // k1 was oldest and should be evicted
    const k1Again = await cache.getOrRender("k1", async () => "<html>v3</html>");
    expect(k1Again.status).toBe("MISS");
  });
});
