import type { Context, Hono } from "hono";

const DEFAULT_LEGACY_MEDIA_ORIGIN = "http://photos.inandoutbelleza.es";
const ALLOWED_MEDIA_PREFIXES = ["/google/drive/", "/uploads/", "/wp-uploads/"] as const;

export interface MediaProxyOptions {
  legacyMediaOrigin?: string;
  fetchImpl?: typeof fetch;
}

function isSafeMediaPath(requestPath: string): boolean {
  if (!ALLOWED_MEDIA_PREFIXES.some((prefix) => requestPath.startsWith(prefix))) {
    return false;
  }
  const decoded = decodeURIComponent(requestPath);
  return !decoded.includes("..") && !decoded.includes("\\");
}

/** Registers legacy media proxy routes (`/google/drive/*`, `/uploads/*`, `/wp-uploads/*`) for database photo paths. */
export function registerMediaProxyRoutes(app: Hono, options: MediaProxyOptions = {}): void {
  const origin = (
    options.legacyMediaOrigin ??
    process.env.LEGACY_MEDIA_ORIGIN ??
    DEFAULT_LEGACY_MEDIA_ORIGIN
  ).replace(/\/+$/, "");
  const fetchFn = options.fetchImpl ?? fetch;

  const handler = async (c: Context) => {
    const requestPath = c.req.path;
    if (!isSafeMediaPath(requestPath)) {
      return c.notFound();
    }

    try {
      const upstream = await fetchFn(`${origin}${requestPath}`);
      if (!upstream.ok || !upstream.body) {
        return c.notFound();
      }
      const contentType = upstream.headers.get("content-type") ?? "image/jpeg";
      return new Response(upstream.body, {
        status: 200,
        headers: {
          "content-type": contentType,
          "cache-control": "public, max-age=604800, stale-while-revalidate=86400",
          "cross-origin-resource-policy": "cross-origin",
        },
      });
    } catch {
      return c.notFound();
    }
  };

  app.get("/google/drive/*", handler);
  app.get("/uploads/*", handler);
  app.get("/wp-uploads/*", handler);
}
