import {
  createWafEngine,
  DEFAULT_WAF_CONFIG,
  extractClientIp,
  MAX_CAREERS_UPLOAD_REQUEST_BYTES,
  type getPinoLogger,
  type WafConfig,
} from "@in-and-out/domain";
import type { Context, Hono, Next } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { resolveDesktopSessionFromRequest } from "../auth/desktopSessionCookie.js";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";

export interface RegisterWafMiddlewareOptions {
  logger: ReturnType<typeof getPinoLogger>;
  corsOrigins: string[];
  wafConfig?: Partial<WafConfig>;
  /** Skip rate-limiting on internal health probe paths while keeping header/method checks. */
  skipRateLimitPaths?: readonly string[];
  /** Used to verify signed admin session tokens so authenticated admin batch workflows bypass burst rate limits. */
  desktopSessionTokens?: DesktopSessionTokenService;
}

type WafEngineInstance = ReturnType<typeof createWafEngine>;
type WafEvaluationVerdict = ReturnType<WafEngineInstance["evaluate"]>;
type WafLogger = ReturnType<typeof getPinoLogger>;

interface WafBodyLimits {
  maxBodyBytes: number;
  maxUploadBytes: number;
}

const UPLOAD_BODY_LIMITS_MB: Readonly<Record<string, number>> = {
  "/api/careers/apply": 6,
  "/api/admin/media/upload": 6,
  "/api/admin/workers/photo": 6,
  "/api/admin/gallery/upload": 12,
  "/api/admin/finance/supplier-invoices/upload": 25,
  "/api/admin/finance/bbva-upload": 50,
  "/api/admin/worker-documents/preview": 50,
  "/api/admin/worker-documents/send": 50,
};

const CROSS_ORIGIN_MEDIA_PREFIXES = [
  "/google/drive/",
  "/uploads/",
  "/wp-uploads/",
  "/api/qr-code/",
] as const;

const EMBEDDABLE_PDF_PREFIXES = [
  "/api/gift-pdf",
  "/api/order-pdf",
  "/api/pdf/",
  "/api/bills/cash/",
] as const;

function getSocketRemoteAddress(env: unknown): string | undefined {
  if (!env || typeof env !== "object") return undefined;
  const incoming = (env as { incoming?: { socket?: { remoteAddress?: unknown } } }).incoming;
  const addr = incoming?.socket?.remoteAddress;
  return typeof addr === "string" && addr.trim() ? addr : undefined;
}

/** Registers security headers, payload size bounds, signature inspection, and burst/sustained rate limiting. */
export function registerWafMiddleware(app: Hono, options: RegisterWafMiddlewareOptions) {
  const engine = createWafEngine(options.wafConfig);
  const bodyLimits: WafBodyLimits = {
    maxBodyBytes: engine.config.maxBodyBytes ?? DEFAULT_WAF_CONFIG.maxBodyBytes,
    maxUploadBytes:
      engine.config.maxUploadBytes ??
      DEFAULT_WAF_CONFIG.maxUploadBytes ??
      MAX_CAREERS_UPLOAD_REQUEST_BYTES,
  };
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
    applyResponseSecurityHeaders(c, allowedFrameAncestors);
  });

  app.use("*", async (c, next) => {
    const effectiveLimit = resolveEffectiveMaxBodyBytes(c.req.path, c.req.method, bodyLimits);
    return bodyLimit({
      maxSize: effectiveLimit,
      onError: (ctx) =>
        buildOversizedPayloadResponse(ctx, options.logger, engine.config.trustProxy),
    })(c, next);
  });

  app.use("*", (c, next) =>
    inspectRequestWithWaf({
      c,
      next,
      engine,
      logger: options.logger,
      bodyLimits,
      skipRatePaths,
      desktopSessionTokens: options.desktopSessionTokens,
    }),
  );

  return engine;
}

function resolveEffectiveMaxBodyBytes(path: string, method: string, limits: WafBodyLimits): number {
  if (method.toUpperCase() !== "POST") return limits.maxBodyBytes;
  if (path === "/api/careers/apply") return limits.maxUploadBytes;
  const mb = UPLOAD_BODY_LIMITS_MB[path];
  return mb !== undefined ? mb * 1024 * 1024 : limits.maxBodyBytes;
}

function applyResponseSecurityHeaders(c: Context, allowedFrameAncestors: string): void {
  const isCrossOriginMedia = CROSS_ORIGIN_MEDIA_PREFIXES.some((prefix) =>
    c.req.path.startsWith(prefix),
  );
  c.header("Cross-Origin-Resource-Policy", isCrossOriginMedia ? "cross-origin" : "same-origin");

  const isEmbeddablePdf =
    EMBEDDABLE_PDF_PREFIXES.some((prefix) => c.req.path.startsWith(prefix)) ||
    (c.req.path.startsWith("/api/admin/finance/supplier-invoices/") && c.req.path.endsWith("/pdf"));
  if (isEmbeddablePdf) {
    c.header("Content-Security-Policy", `frame-ancestors ${allowedFrameAncestors}`);
    return;
  }

  c.header("X-Frame-Options", "DENY");
  c.header("Content-Security-Policy", "frame-ancestors 'none'");
}

function buildOversizedPayloadResponse(
  c: Context,
  logger: WafLogger,
  trustProxy: WafEngineInstance["config"]["trustProxy"],
): Response {
  const ip = extractClientIp(c.req.raw.headers, getSocketRemoteAddress(c.env), trustProxy);
  logger.warn(
    { ip, path: c.req.path, method: c.req.method, status: 413, ruleId: "payload-too-large" },
    "WAF blocked oversized payload",
  );
  return c.json({ error: "Payload too large", ruleId: "payload-too-large" }, 413);
}

function isVerifiedAdminRateLimitBypass(
  c: Context,
  pathname: string,
  desktopSessionTokens?: DesktopSessionTokenService,
): boolean {
  if (!desktopSessionTokens) return false;
  const isAdminPath =
    pathname.startsWith("/api/admin/") ||
    pathname === "/trpc-admin" ||
    pathname.startsWith("/trpc-admin/");
  if (!isAdminPath) return false;
  const session = resolveDesktopSessionFromRequest(c.req.raw.headers, desktopSessionTokens, "admin");
  return session?.kind === "admin";
}

async function inspectRequestWithWaf(params: {
  c: Context;
  next: Next;
  engine: WafEngineInstance;
  logger: WafLogger;
  bodyLimits: WafBodyLimits;
  skipRatePaths: ReadonlySet<string>;
  desktopSessionTokens?: DesktopSessionTokenService;
}): Promise<Response | void> {
  const { c, next, engine, logger, bodyLimits, skipRatePaths, desktopSessionTokens } = params;
  const reqUrl = new URL(c.req.url);
  const ip = extractClientIp(
    c.req.raw.headers,
    getSocketRemoteAddress(c.env),
    engine.config.trustProxy,
  );
  const method = c.req.method.toUpperCase();
  const effectiveMaxBodyBytes = resolveEffectiveMaxBodyBytes(reqUrl.pathname, method, bodyLimits);

  const jsonBodyResult = await parseInspectableJsonBody({
    c,
    ip,
    method,
    effectiveMaxBodyBytes,
    logger,
  });
  if (!jsonBodyResult.ok) {
    return jsonBodyResult.response;
  }

  const skipRateLimit =
    skipRatePaths.has(c.req.path) ||
    isVerifiedAdminRateLimitBypass(c, reqUrl.pathname, desktopSessionTokens);

  const verdict = engine.evaluate({
    ip,
    method,
    path: reqUrl.pathname,
    queryString: reqUrl.search ? reqUrl.search.slice(1) : "",
    userAgent: c.req.header("user-agent"),
    contentLength: parseContentLengthHeader(c.req.header("content-length")),
    ...(effectiveMaxBodyBytes !== bodyLimits.maxBodyBytes
      ? { maxBodyBytesOverride: effectiveMaxBodyBytes }
      : {}),
    body: jsonBodyResult.parsedBody,
    skipRateLimit,
  });

  applyRateLimitHeaders(c, verdict);
  if (verdict.blocked) {
    return buildBlockedWafResponse({ c, ip, path: reqUrl.pathname, method, verdict, logger });
  }

  await next();
}

function parseContentLengthHeader(headerValue: string | undefined): number | undefined {
  if (headerValue === undefined) return undefined;
  const numericLength = Number(headerValue);
  return Number.isFinite(numericLength) ? numericLength : undefined;
}

function isJsonWriteRequest(method: string, contentType: string): boolean {
  const isWriteMethod = method === "POST" || method === "PUT" || method === "PATCH";
  return isWriteMethod && contentType.includes("application/json");
}

async function parseInspectableJsonBody(params: {
  c: Context;
  ip: string;
  method: string;
  effectiveMaxBodyBytes: number;
  logger: WafLogger;
}): Promise<{ ok: true; parsedBody: unknown } | { ok: false; response: Response }> {
  const { c, ip, method, effectiveMaxBodyBytes, logger } = params;
  const contentType = c.req.header("content-type")?.toLowerCase() ?? "";
  if (!isJsonWriteRequest(method, contentType)) {
    return { ok: true, parsedBody: undefined };
  }

  try {
    const rawText = await c.req.raw.clone().text();
    if (Buffer.byteLength(rawText, "utf8") > effectiveMaxBodyBytes) {
      logger.warn(
        { ip, path: c.req.path, method, status: 413, ruleId: "payload-too-large" },
        "WAF blocked oversized JSON body",
      );
      return {
        ok: false,
        response: c.json({ error: "Payload too large", ruleId: "payload-too-large" }, 413),
      };
    }

    const parsedBody = rawText.trim().length > 0 ? JSON.parse(rawText) : undefined;
    return { ok: true, parsedBody };
  } catch {
    logger.warn(
      { ip, path: c.req.path, method, status: 400, ruleId: "malformed-json" },
      "WAF blocked malformed JSON body",
    );
    return {
      ok: false,
      response: c.json({ error: "Malformed JSON payload", ruleId: "malformed-json" }, 400),
    };
  }
}

function applyRateLimitHeaders(c: Context, verdict: WafEvaluationVerdict): void {
  if (!verdict.rateLimit) return;
  c.header("X-RateLimit-Limit", String(verdict.rateLimit.limit));
  c.header("X-RateLimit-Remaining", String(verdict.rateLimit.remaining));
  c.header("X-RateLimit-Reset", String(verdict.rateLimit.resetSeconds));
}

function buildBlockedWafResponse(params: {
  c: Context;
  ip: string;
  path: string;
  method: string;
  verdict: WafEvaluationVerdict;
  logger: WafLogger;
}): Response {
  const { c, ip, path, method, verdict, logger } = params;
  if (verdict.retryAfterSeconds !== undefined) {
    c.header("Retry-After", String(verdict.retryAfterSeconds));
  }
  logger.warn(
    {
      ip,
      path,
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
