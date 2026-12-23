import { stripTrailingSlashes } from "@in-and-out/domain";

export type SsrCacheStatus = "HIT" | "STALE" | "MISS" | "BYPASS";

export interface SsrMicroCacheOptions {
  freshTtlMs?: number;
  staleTtlMs?: number;
  maxEntries?: number;
  now?: () => number;
}

interface CacheEntry {
  html: string;
  freshUntil: number;
  staleUntil: number;
}

const PUBLIC_EXACT_ROUTES = new Set(["/es", "/en"]);

const PUBLIC_PREFIX_ROUTES = [
  "/es/tratamientos",
  "/es/productos",
  "/es/bonos",
  "/es/beauty-parties",
  "/es/novedades",
  "/es/galeria",
  "/es/centros",
  "/es/comentarios",
  "/es/trabaja-con-nosotros",
  "/es/aviso-legal",
  "/es/privacidad",
  "/es/cookies",
  "/es/condiciones",
  "/en/treatments",
  "/en/products",
  "/en/packs",
  "/en/beauty-parties",
  "/en/news",
  "/en/gallery",
  "/en/centers",
  "/en/comments",
  "/en/careers",
  "/en/legal",
  "/en/privacy",
  "/en/cookies",
  "/en/terms",
] as const;

const SESSION_COOKIE_MARKERS = [
  "better-auth.session_token",
  "__secure-better-auth.session_token",
  "in_and_out_desktop_session",
  "session_token",
];

function hasAuthCredentials(headers: Headers): boolean {
  if (headers.get("authorization")) return true;
  const cookie = headers.get("cookie");
  if (!cookie) return false;
  const lower = cookie.toLowerCase();
  return SESSION_COOKIE_MARKERS.some((marker) => lower.includes(marker));
}

export function isPublicCacheablePath(pathname: string): boolean {
  const normalized = stripTrailingSlashes(pathname) || "/";
  if (PUBLIC_EXACT_ROUTES.has(normalized)) return true;
  return PUBLIC_PREFIX_ROUTES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

export function resolveSsrCacheKey(
  requestUrl: string,
  headers: Headers,
  originOverride?: string,
): string | null {
  if (hasAuthCredentials(headers)) return null;
  let parsed: URL;
  try {
    parsed = new URL(requestUrl, "http://localhost");
  } catch {
    return null;
  }
  if (parsed.search !== "") return null;
  if (!isPublicCacheablePath(parsed.pathname)) return null;
  const normalizedPath = stripTrailingSlashes(parsed.pathname) || "/";
  const origin = originOverride ? stripTrailingSlashes(originOverride) : parsed.origin;
  return `${origin}|${normalizedPath}`;
}

export function createAnonymousSsrHeaders(headers: Headers): Headers {
  const clean = new Headers();
  const acceptLanguage = headers.get("accept-language");
  if (acceptLanguage) clean.set("accept-language", acceptLanguage);
  const host = headers.get("host");
  if (host) clean.set("host", host);
  const forwardedHost = headers.get("x-forwarded-host");
  if (forwardedHost) clean.set("x-forwarded-host", forwardedHost);
  const forwardedProto = headers.get("x-forwarded-proto");
  if (forwardedProto) clean.set("x-forwarded-proto", forwardedProto);
  return clean;
}

export interface SsrMicroCache {
  getOrRender: (
    key: string,
    producer: () => Promise<string>,
  ) => Promise<{ html: string; status: Exclude<SsrCacheStatus, "BYPASS"> }>;
  clear: () => void;
  readonly size: number;
  readonly freshTtlSec: number;
  readonly staleWindowSec: number;
}

interface SsrCacheState {
  store: Map<string, CacheEntry>;
  inFlight: Map<string, Promise<string>>;
  freshTtlMs: number;
  staleTtlMs: number;
  maxEntries: number;
  now: () => number;
}

function writeLruCacheEntry(state: SsrCacheState, key: string, html: string): void {
  const ts = state.now();
  if (state.store.has(key)) {
    state.store.delete(key);
  } else if (state.store.size >= state.maxEntries) {
    const oldestKey = state.store.keys().next().value;
    if (oldestKey !== undefined) {
      state.store.delete(oldestKey);
    }
  }
  state.store.set(key, {
    html,
    freshUntil: ts + state.freshTtlMs,
    staleUntil: ts + state.staleTtlMs,
  });
}

function coalesceSingleFlightRender(
  state: SsrCacheState,
  key: string,
  producer: () => Promise<string>,
): Promise<string> {
  const existing = state.inFlight.get(key);
  if (existing) return existing;

  const promise = producer()
    .then((html) => {
      writeLruCacheEntry(state, key, html);
      return html;
    })
    .finally(() => {
      state.inFlight.delete(key);
    });

  state.inFlight.set(key, promise);
  return promise;
}

/**
 * Bounded in-memory LRU SSR micro-cache with stale-while-revalidate and single-flight coalescing.
 * Prevents CPU/Event Loop saturation during public SSR traffic spikes while bounding RAM usage.
 */
export function createSsrMicroCache(options: SsrMicroCacheOptions = {}): SsrMicroCache {
  const freshTtlMs = Math.max(1_000, options.freshTtlMs ?? 30_000);
  const staleTtlMs = Math.max(freshTtlMs, options.staleTtlMs ?? freshTtlMs + 60_000);
  const state: SsrCacheState = {
    store: new Map<string, CacheEntry>(),
    inFlight: new Map<string, Promise<string>>(),
    freshTtlMs,
    staleTtlMs,
    maxEntries: Math.max(1, options.maxEntries ?? 100),
    now: options.now ?? (() => Date.now()),
  };

  return {
    async getOrRender(key, producer) {
      const ts = state.now();
      const entry = state.store.get(key);

      if (entry && ts < entry.freshUntil) {
        // Refresh LRU order on hit.
        state.store.delete(key);
        state.store.set(key, entry);
        return { html: entry.html, status: "HIT" };
      }

      if (entry && ts < entry.staleUntil) {
        // Serve stale immediately and trigger at most one background refresh.
        void coalesceSingleFlightRender(state, key, producer).catch((err: unknown) => {
          console.warn(
            `[ssr-cache] Background stale-while-revalidate refresh failed for ${key}`,
            err,
          );
        });
        return { html: entry.html, status: "STALE" };
      }

      if (entry) {
        state.store.delete(key);
      }

      const html = await coalesceSingleFlightRender(state, key, producer);
      return { html, status: "MISS" };
    },
    clear() {
      state.store.clear();
      state.inFlight.clear();
    },
    get size() {
      return state.store.size;
    },
    freshTtlSec: Math.round(freshTtlMs / 1000),
    staleWindowSec: Math.max(0, Math.round((staleTtlMs - freshTtlMs) / 1000)),
  };
}
