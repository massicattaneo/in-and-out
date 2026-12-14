import { stripTrailingSlashes } from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import type { Binary, Db } from "mongodb";
import { MEDIA_ASSETS_COLLECTION } from "./adminWorkerPhoto.js";

const DEFAULT_LEGACY_MEDIA_ORIGIN = "http://photos.inandoutbelleza.es"; // NOSONAR — legacy media host serves plain HTTP only
const ALLOWED_MEDIA_PREFIXES = ["/google/drive/", "/uploads/", "/wp-uploads/"] as const;

export interface MediaProxyOptions {
  db?: Db;
  legacyMediaOrigin?: string;
  fetchImpl?: typeof fetch;
}

function extractBinaryBytes(data: unknown): Uint8Array | null {
  if (data instanceof Uint8Array) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (
    data !== null &&
    typeof data === "object" &&
    "buffer" in data &&
    (data as Binary).buffer instanceof Uint8Array
  ) {
    const bin = data as Binary;
    const len = typeof bin.length === "function" ? bin.length() : bin.buffer.byteLength;
    return new Uint8Array(bin.buffer.buffer, bin.buffer.byteOffset, len);
  }
  return null;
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
  const origin = stripTrailingSlashes(
    options.legacyMediaOrigin ?? process.env.LEGACY_MEDIA_ORIGIN ?? DEFAULT_LEGACY_MEDIA_ORIGIN,
  );
  const fetchFn = options.fetchImpl ?? fetch;

  const handler = async (c: Context) => {
    const requestPath = c.req.path;
    if (!isSafeMediaPath(requestPath)) {
      return c.notFound();
    }

    if (options.db) {
      try {
        const asset = await options.db
          .collection(MEDIA_ASSETS_COLLECTION)
          .findOne({ path: requestPath });
        if (asset) {
          const bytes = extractBinaryBytes((asset as { data?: unknown }).data);
          if (bytes) {
            const rawContentType = (asset as { contentType?: unknown }).contentType;
            const contentType =
              typeof rawContentType === "string" ? rawContentType : "application/octet-stream";
            return new Response(new Uint8Array(bytes), {
              status: 200,
              headers: {
                "content-type": contentType,
                "cache-control": "public, max-age=31536000, immutable",
                "cross-origin-resource-policy": "cross-origin",
              },
            });
          }
        }
      } catch {
        // Fall through to legacy media origin on DB lookup errors.
      }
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
