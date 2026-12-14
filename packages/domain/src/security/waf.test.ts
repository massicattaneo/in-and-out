import { describe, expect, it } from "vitest";
import {
  createWafEngine,
  extractClientIp,
  inspectWafRequest,
  parseWafTrustProxyMode,
  resolveWafBucket,
} from "./waf.js";

describe("WAF security engine", () => {
  it("extracts and normalizes client IP according to trustProxy mode", () => {
    // Default single-proxy mode ignores spoofed cf-connecting-ip and uses rightmost x-forwarded-for hop
    expect(
      extractClientIp({
        "cf-connecting-ip": "203.0.113.10",
        "x-forwarded-for": "1.2.3.4, 198.51.100.1",
      }),
    ).toBe("198.51.100.1");

    // Cloudflare mode trusts cf-connecting-ip
    expect(
      extractClientIp(
        {
          "cf-connecting-ip": "203.0.113.10",
          "x-forwarded-for": "198.51.100.1",
        },
        "unknown",
        "cloudflare",
      ),
    ).toBe("203.0.113.10");

    // None mode ignores all proxy headers and uses socket fallback IP
    expect(
      extractClientIp(
        {
          "cf-connecting-ip": "203.0.113.10",
          "x-real-ip": "198.51.100.7",
          "x-forwarded-for": "198.51.100.1",
        },
        "::ffff:192.0.2.44",
        "none",
      ),
    ).toBe("192.0.2.44");

    expect(extractClientIp(new Headers({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(parseWafTrustProxyMode("cloudflare")).toBe("cloudflare");
    expect(parseWafTrustProxyMode("none")).toBe("none");
    expect(parseWafTrustProxyMode("invalid")).toBe("single-proxy");
  });

  it("blocks vulnerability scanner paths, traversal, XSS, SQLi, and NoSQL query probes", () => {
    expect(inspectWafRequest({ method: "GET", path: "/.env" })).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "path-probe",
    });

    expect(inspectWafRequest({ method: "GET", path: "/wp-login.php" })).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "path-probe",
    });

    expect(
      inspectWafRequest({ method: "GET", path: "/es/%2e%2e/%2e%2e/etc/passwd" }),
    ).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "path-probe",
    });

    expect(
      inspectWafRequest({
        method: "GET",
        path: "/api/gift-pdf/preview",
        queryString: "name=%3Cscript%3Ealert(1)%3C%2Fscript%3E",
      }),
    ).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "query-injection",
    });

    expect(
      inspectWafRequest({
        method: "GET",
        path: "/api/auth/session",
        queryString: "email[$ne]=admin",
      }),
    ).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "query-injection",
    });

    expect(
      inspectWafRequest({
        method: "GET",
        path: "/api/gift-pdf/preview",
        queryString: "name=Lucia&credit=80&lang=es&discount=20%25",
        userAgent: "Mozilla/5.0",
      }),
    ).toEqual({ blocked: false, status: 200 });

    // Double-encoded path traversal and + encoded SQLi / expanded XSS handlers
    expect(
      inspectWafRequest({ method: "GET", path: "/es/%252e%252e%252fetc/passwd" }),
    ).toMatchObject({ blocked: true, status: 403, ruleId: "path-probe" });

    expect(
      inspectWafRequest({
        method: "GET",
        path: "/trpc/treatments.list",
        queryString: "q=1+union+select+1,2",
      }),
    ).toMatchObject({ blocked: true, status: 403, ruleId: "query-injection" });

    expect(
      inspectWafRequest({
        method: "GET",
        path: "/es",
        queryString: "q=x+onclick=alert(1)",
      }),
    ).toMatchObject({ blocked: true, status: 403, ruleId: "query-injection" });
  });

  it("blocks NoSQL operator keys, prototype pollution, scanner User-Agents, and bad methods", () => {
    expect(
      inspectWafRequest({
        method: "POST",
        path: "/trpc/gifts.byId",
        body: { email: { $ne: null } },
      }),
    ).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "nosql-injection",
    });

    const polluted = JSON.parse('{"__proto__":{"admin":true}}');
    expect(
      inspectWafRequest({
        method: "POST",
        path: "/trpc/gifts.byId",
        body: polluted,
      }),
    ).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "prototype-pollution",
    });

    expect(
      inspectWafRequest({
        method: "GET",
        path: "/es",
        userAgent: "sqlmap/1.8",
      }),
    ).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "scanner-ua",
    });

    expect(inspectWafRequest({ method: "TRACE", path: "/es" })).toMatchObject({
      blocked: true,
      status: 405,
      ruleId: "http-method",
    });
  });

  it("enforces burst rate limits and escalates repeated violations to temporary IP ban", () => {
    const waf = createWafEngine({
      strikeThreshold: 3,
      strikeWindowMs: 60_000,
      banDurationMs: 120_000,
      rules: {
        ...createWafEngine().config.rules,
        pdf: {
          id: "rate-pdf",
          burstMax: 2,
          burstWindowMs: 10_000,
          sustainedMax: 10,
          sustainedWindowMs: 60_000,
        },
      },
    });

    const ip = "198.51.100.99";
    const t0 = 1_000_000;

    // 2 allowed burst calls
    expect(
      waf.evaluate({ ip, method: "GET", path: "/api/gift-pdf/preview", nowMs: t0 }).blocked,
    ).toBe(false);
    expect(
      waf.evaluate({ ip, method: "GET", path: "/api/gift-pdf/preview", nowMs: t0 + 100 }).blocked,
    ).toBe(false);

    // 3rd, 4th, 5th rapid calls hit burst limit -> 3 strikes trigger temporary ban
    const hit1 = waf.evaluate({
      ip,
      method: "GET",
      path: "/api/gift-pdf/preview",
      nowMs: t0 + 200,
    });
    expect(hit1).toMatchObject({ blocked: true, status: 429, ruleId: "rate-pdf-burst" });

    waf.evaluate({ ip, method: "GET", path: "/api/gift-pdf/preview", nowMs: t0 + 300 });
    waf.evaluate({ ip, method: "GET", path: "/api/gift-pdf/preview", nowMs: t0 + 400 });

    // Even after burst window expires (t0 + 15s), IP remains temporarily banned until banDurationMs passes
    const duringBan = waf.evaluate({
      ip,
      method: "GET",
      path: "/trpc/centers.list",
      nowMs: t0 + 15_000,
    });
    expect(duringBan).toMatchObject({ blocked: true, status: 429, ruleId: "ip-temp-ban" });

    // After ban expires, IP is allowed again
    const afterBan = waf.evaluate({
      ip,
      method: "GET",
      path: "/trpc/centers.list",
      nowMs: t0 + 125_000,
    });
    expect(afterBan.blocked).toBe(false);
  });

  it("respects IP allowlist/blocklist and resolves route buckets", () => {
    const waf = createWafEngine({
      allowlistIps: ["10.0.0.5"],
      blocklistIps: ["203.0.113.66"],
    });

    expect(waf.evaluate({ ip: "203.0.113.66", method: "GET", path: "/es" })).toMatchObject({
      blocked: true,
      status: 403,
      ruleId: "ip-blocklist",
    });

    for (let i = 0; i < 20; i += 1) {
      expect(
        waf.evaluate({ ip: "10.0.0.5", method: "GET", path: "/api/auth/session" }).blocked,
      ).toBe(false);
    }

    expect(resolveWafBucket("/api/auth/sign-in")).toBe("auth");
    expect(resolveWafBucket("/api/sabadell/checkout")).toBe("checkout");
    expect(resolveWafBucket("/api/sabadell/notify")).toBe("api");
    expect(resolveWafBucket("/api/gift-pdf/preview")).toBe("pdf");
    expect(resolveWafBucket("/api/order-pdf/ord_123")).toBe("pdf");
    expect(resolveWafBucket("/api/bills/cash/c1/2026-01-01")).toBe("pdf");
    expect(resolveWafBucket("/api/admin/finance/annual-report-pdf")).toBe("pdf");
    expect(resolveWafBucket("/trpc/treatments.list")).toBe("trpc");
    expect(resolveWafBucket("/trpc-admin/finance.list")).toBe("trpc");
    expect(resolveWafBucket("/assets/images/manzana.png")).toBe("static");
    expect(resolveWafBucket("/google/drive/file123")).toBe("static");
    expect(resolveWafBucket("/uploads/photo.jpg")).toBe("static");
    expect(resolveWafBucket("/wp-uploads/2024/img.webp")).toBe("static");
    expect(resolveWafBucket("/es/regala")).toBe("web");

    // skipRateLimit still enforces blocklist and signature inspection
    expect(
      waf.evaluate({
        ip: "203.0.113.66",
        method: "GET",
        path: "/health",
        skipRateLimit: true,
      }),
    ).toMatchObject({ blocked: true, status: 403, ruleId: "ip-blocklist" });

    expect(
      waf.evaluate({
        ip: "198.51.100.50",
        method: "GET",
        path: "/health",
        skipRateLimit: true,
      }),
    ).toEqual({ blocked: false, status: 200 });
  });
});
