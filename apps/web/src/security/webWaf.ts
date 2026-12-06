import {
  createWafEngine,
  extractClientIp,
  type WafConfig,
} from "@in-and-out/domain";
import type { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";

function parseCsvList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** Registers security headers, probe filtering, and rate limiting on the SSR web server. */
export function registerWebWafMiddleware(
  app: Hono,
  overrides: Partial<WafConfig> = {},
) {
  const engine = createWafEngine({
    enabled: process.env.WAF_ENABLED !== "false",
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
    const reqUrl = new URL(c.req.url);
    const ip = extractClientIp(c.req.raw.headers);
    const isHealth = reqUrl.pathname === "/health";

    const verdict = engine.evaluate({
      ip: isHealth ? "__health_skip__" : ip,
      method: c.req.method,
      path: reqUrl.pathname,
      queryString: reqUrl.search ? reqUrl.search.slice(1) : "",
      userAgent: c.req.header("user-agent"),
    });

    if (isHealth && verdict.blocked && verdict.status === 429) {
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
      console.warn(
        `[web-waf] Blocked ${c.req.method} ${reqUrl.pathname} from ${ip} (${verdict.status} ${verdict.ruleId})`,
      );
      return c.text(verdict.reason ?? "Request blocked", verdict.status);
    }

    await next();
  });

  return engine;
}
