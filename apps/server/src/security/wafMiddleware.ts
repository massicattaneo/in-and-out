import {
  createWafEngine,
  DEFAULT_WAF_CONFIG,
  extractClientIp,
  MAX_CAREERS_UPLOAD_REQUEST_BYTES,
  type getPinoLogger,
  type WafConfig,
} from "@in-and-out/domain";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";

export interface RegisterWafMiddlewareOptions {
  logger: ReturnType<typeof getPinoLogger>;
  corsOrigins: string[];
  wafConfig?: Partial<WafConfig>;
  /** Skip rate-limiting on internal health probe paths while keeping header/method checks. */
  skipRateLimitPaths?: readonly string[];
}

/** Registers security headers, payload size bounds, signature inspection, and burst/sustained rate limiting. */
export function registerWafMiddleware(app: Hono, options: RegisterWafMiddlewareOptions) {
  const engine = createWafEngine(options.wafConfig);
  const maxBodyBytes = engine.config.maxBodyBytes ?? DEFAULT_WAF_CONFIG.maxBodyBytes;
  const maxUploadBytes =
    engine.config.maxUploadBytes ??
    DEFAULT_WAF_CONFIG.maxUploadBytes ??
    MAX_CAREERS_UPLOAD_REQUEST_BYTES;
  const isCareersUploadPath = (path: string, method: string) =>
    path === "/api/careers/apply" && method.toUpperCase() === "POST";
  const skipRatePaths = new Set(options.skipRateLimitPaths ?? ["/health"]);
  const allowedFrameAncestors = ["'self'", ...options.corsOrigins].join(" ");

  app.use(
    "*",
    secureHeaders({
      xFrameOptions: false,
      crossOriginResourcePolicy: false,
      referrerPolicy: "strict-origin-when-cross-origin",
      xContentTypeOptions: "nosniff",
    }),
  );

  app.use("*", async (c, next) => {
    await next();
    const isCrossOriginMedia =
      c.req.path.startsWith("/google/drive/") ||
      c.req.path.startsWith("/uploads/") ||
      c.req.path.startsWith("/wp-uploads/") ||
      c.req.path.startsWith("/api/qr-code/");
    c.header("Cross-Origin-Resource-Policy", isCrossOriginMedia ? "cross-origin" : "same-origin");
    if (
      c.req.path.startsWith("/api/gift-pdf") ||
      c.req.path.startsWith("/api/order-pdf") ||
      c.req.path.startsWith("/api/pdf/")
    ) {
      c.header("Content-Security-Policy", `frame-ancestors ${allowedFrameAncestors}`);
    } else {
      c.header("X-Frame-Options", "DENY");
      c.header("Content-Security-Policy", "frame-ancestors 'none'");
    }
  });

  const handleBodyLimitError = (c: Parameters<Parameters<Hono["use"]>[1]>[0]) => {
    const ip = extractClientIp(c.req.raw.headers);
    options.logger.warn(
      { ip, path: c.req.path, method: c.req.method, status: 413, ruleId: "payload-too-large" },
      "WAF blocked oversized payload",
    );
    return c.json({ error: "Payload too large", ruleId: "payload-too-large" }, 413);
  };

  app.use(
    "/api/careers/apply",
    bodyLimit({ maxSize: maxUploadBytes, onError: handleBodyLimitError }),
  );

  app.use("*", async (c, next) => {
    if (isCareersUploadPath(c.req.path, c.req.method)) {
      await next();
      return;
    }
    return bodyLimit({ maxSize: maxBodyBytes, onError: handleBodyLimitError })(c, next);
  });

  app.use("*", async (c, next) => {
    const reqUrl = new URL(c.req.url);
    const ip = extractClientIp(c.req.raw.headers);
    const method = c.req.method.toUpperCase();
    const contentLengthHeader = c.req.header("content-length");
    const contentLength =
      contentLengthHeader !== undefined && Number.isFinite(Number(contentLengthHeader))
        ? Number(contentLengthHeader)
        : undefined;

    let parsedBody: unknown;
    const contentType = c.req.header("content-type")?.toLowerCase() ?? "";
    if (
      (method === "POST" || method === "PUT" || method === "PATCH") &&
      contentType.includes("application/json")
    ) {
      try {
        const rawText = await c.req.raw.clone().text();
        if (Buffer.byteLength(rawText, "utf8") > maxBodyBytes) {
          options.logger.warn(
            { ip, path: c.req.path, method, status: 413, ruleId: "payload-too-large" },
            "WAF blocked oversized JSON body",
          );
          return c.json({ error: "Payload too large", ruleId: "payload-too-large" }, 413);
        }
        if (rawText.trim().length > 0) {
          parsedBody = JSON.parse(rawText);
        }
      } catch {
        options.logger.warn(
          { ip, path: c.req.path, method, status: 400, ruleId: "malformed-json" },
          "WAF blocked malformed JSON body",
        );
        return c.json({ error: "Malformed JSON payload", ruleId: "malformed-json" }, 400);
      }
    }

    const isHealthSkip = skipRatePaths.has(c.req.path);
    const verdict = engine.evaluate({
      ip: isHealthSkip ? "__health_skip__" : ip,
      method,
      path: reqUrl.pathname,
      queryString: reqUrl.search ? reqUrl.search.slice(1) : "",
      userAgent: c.req.header("user-agent"),
      contentLength,
      ...(isCareersUploadPath(reqUrl.pathname, method)
        ? { maxBodyBytesOverride: maxUploadBytes }
        : {}),
      body: parsedBody,
    });

    if (isHealthSkip && verdict.blocked && verdict.status === 429) {
      await next();
      return;
    }

    if (verdict.rateLimit) {
      c.header("X-RateLimit-Limit", String(verdict.rateLimit.limit));
      c.header("X-RateLimit-Remaining", String(verdict.rateLimit.remaining));
      c.header("X-RateLimit-Reset", String(verdict.rateLimit.resetSeconds));
    }

    if (verdict.blocked) {
      if (verdict.retryAfterSeconds !== undefined) {
        c.header("Retry-After", String(verdict.retryAfterSeconds));
      }
      options.logger.warn(
        {
          ip,
          path: reqUrl.pathname,
          method,
          status: verdict.status,
          ruleId: verdict.ruleId,
          reason: verdict.reason,
        },
        "WAF blocked request",
      );
      return c.json(
        {
          error: verdict.reason ?? "Request blocked by WAF",
          ruleId: verdict.ruleId,
          retryAfterSeconds: verdict.retryAfterSeconds,
        },
        verdict.status,
      );
    }

    await next();
  });

  return engine;
}
