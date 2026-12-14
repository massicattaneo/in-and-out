import {
  createWafEngine,
  extractClientIp,
  parseWafTrustProxyMode,
  type WafConfig,
} from "@in-and-out/domain";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";

function parseCsvList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function getSocketRemoteAddress(env: unknown): string | undefined {
  if (!env || typeof env !== "object") return undefined;
  const incoming = (env as { incoming?: { socket?: { remoteAddress?: unknown } } }).incoming;
  const addr = incoming?.socket?.remoteAddress;
  return typeof addr === "string" && addr.trim() ? addr : undefined;
}

/** Registers security headers, probe filtering, and rate limiting on the SSR web server. */
export function registerWebWafMiddleware(app: Hono, overrides: Partial<WafConfig> = {}) {
  const engine = createWafEngine({
    enabled: process.env.WAF_ENABLED !== "false",
    trustProxy: parseWafTrustProxyMode(process.env.WAF_TRUST_PROXY),
    allowlistIps: parseCsvList(process.env.WAF_ALLOWLIST_IPS),
    blocklistIps: parseCsvList(process.env.WAF_BLOCKLIST_IPS),
    ...overrides,
  });

  app.use(
    "*",
    secureHeaders({
      xFrameOptions: "SAMEORIGIN",
      referrerPolicy: "strict-origin-when-cross-origin",
      xContentTypeOptions: "nosniff",
    }),
  );

  app.use("*", async (c, next) => {
    await next();
    if (!c.res.headers.has("Content-Security-Policy")) {
      c.header("Content-Security-Policy", "frame-ancestors 'self'");
    }
  });

  app.use(
    "*",
    bodyLimit({
      maxSize: engine.config.maxBodyBytes,
      onError: (c) => {
        const ip = extractClientIp(
          c.req.raw.headers,
          getSocketRemoteAddress(c.env),
          engine.config.trustProxy,
        );
        console.warn(
          `[web-waf] Blocked oversized payload on ${c.req.method} ${c.req.path} from ${ip}`,
        );
        return c.text("Payload too large", 413);
      },
    }),
  );

  app.use("*", async (c, next) => {
    const reqUrl = new URL(c.req.url);
    const ip = extractClientIp(
      c.req.raw.headers,
      getSocketRemoteAddress(c.env),
      engine.config.trustProxy,
    );
    const isHealth = reqUrl.pathname === "/health";
    const contentLengthHeader = c.req.header("content-length");
    const contentLength =
      contentLengthHeader !== undefined && Number.isFinite(Number(contentLengthHeader))
        ? Number(contentLengthHeader)
        : undefined;

    const verdict = engine.evaluate({
      ip,
      method: c.req.method,
      path: reqUrl.pathname,
      queryString: reqUrl.search ? reqUrl.search.slice(1) : "",
      userAgent: c.req.header("user-agent"),
      contentLength,
      skipRateLimit: isHealth,
    });

    if (verdict.rateLimit) {
      c.header("X-RateLimit-Limit", String(verdict.rateLimit.limit));
      c.header("X-RateLimit-Remaining", String(verdict.rateLimit.remaining));
      c.header("X-RateLimit-Reset", String(verdict.rateLimit.resetSeconds));
    }

    if (verdict.blocked) {
      if (verdict.retryAfterSeconds !== undefined) {
        c.header("Retry-After", String(verdict.retryAfterSeconds));
      }
      console.warn(
        `[web-waf] Blocked ${c.req.method} ${reqUrl.pathname} from ${ip} (${verdict.status} ${verdict.ruleId})`,
      );
      return c.text(verdict.reason ?? "Request blocked", verdict.status);
    }

    await next();
  });

  return engine;
}
