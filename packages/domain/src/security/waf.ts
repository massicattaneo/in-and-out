export type WafBucket = "auth" | "checkout" | "pdf" | "trpc" | "api" | "web" | "static";

export interface RateLimitRule {
  id: string;
  /** Short burst limit to stop rapid back-to-back calls. */
  burstMax: number;
  burstWindowMs: number;
  /** Sustained limit over a longer window. */
  sustainedMax: number;
  sustainedWindowMs: number;
}

export interface WafConfig {
  enabled: boolean;
  allowlistIps: string[];
  blocklistIps: string[];
  maxUrlLength: number;
  maxQueryParams: number;
  maxJsonDepth: number;
  maxBodyBytes: number;
  maxUploadBytes?: number;
  /** Number of violations within `strikeWindowMs` before temporary IP ban triggers. */
  strikeThreshold: number;
  strikeWindowMs: number;
  banDurationMs: number;
  maxTrackedKeys: number;
  rules: Record<WafBucket, RateLimitRule>;
}

export interface WafInspectionInput {
  method: string;
  path: string;
  queryString?: string;
  userAgent?: string;
  contentLength?: number;
  maxBodyBytesOverride?: number;
  body?: unknown;
}

export interface WafVerdict {
  blocked: boolean;
  status: 200 | 400 | 403 | 405 | 413 | 414 | 429;
  reason?: string;
  ruleId?: string;
  retryAfterSeconds?: number;
  rateLimit?: {
    limit: number;
    remaining: number;
    resetSeconds: number;
  };
}

export const DEFAULT_WAF_RULES: Record<WafBucket, RateLimitRule> = {
  auth: {
    id: "rate-auth",
    burstMax: 5,
    burstWindowMs: 10_000,
    sustainedMax: 15,
    sustainedWindowMs: 60_000,
  },
  checkout: {
    id: "rate-checkout",
    burstMax: 8,
    burstWindowMs: 10_000,
    sustainedMax: 25,
    sustainedWindowMs: 60_000,
  },
  pdf: {
    id: "rate-pdf",
    burstMax: 5,
    burstWindowMs: 10_000,
    sustainedMax: 20,
    sustainedWindowMs: 60_000,
  },
  trpc: {
    id: "rate-trpc",
    burstMax: 30,
    burstWindowMs: 10_000,
    sustainedMax: 120,
    sustainedWindowMs: 60_000,
  },
  api: {
    id: "rate-api",
    burstMax: 40,
    burstWindowMs: 10_000,
    sustainedMax: 200,
    sustainedWindowMs: 60_000,
  },
  web: {
    id: "rate-web",
    burstMax: 35,
    burstWindowMs: 10_000,
    sustainedMax: 120,
    sustainedWindowMs: 60_000,
  },
  static: {
    id: "rate-static",
    burstMax: 120,
    burstWindowMs: 10_000,
    sustainedMax: 400,
    sustainedWindowMs: 60_000,
  },
};

export const DEFAULT_WAF_CONFIG: WafConfig = {
  enabled: true,
  allowlistIps: [],
  blocklistIps: [],
  maxUrlLength: 2048,
  maxQueryParams: 40,
  maxJsonDepth: 12,
  maxBodyBytes: 256 * 1024,
  maxUploadBytes: 6 * 1024 * 1024,
  strikeThreshold: 4,
  strikeWindowMs: 5 * 60_000,
  banDurationMs: 15 * 60_000,
  maxTrackedKeys: 10_000,
  rules: DEFAULT_WAF_RULES,
};

const ALLOWED_HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

const SCANNER_USER_AGENT_PATTERNS: readonly RegExp[] = [
  /\bsqlmap\b/i,
  /\bnikto\b/i,
  /\bnuclei\b/i,
  /\bmasscan\b/i,
  /\bzgrab\b/i,
  /\bgobuster\b/i,
  /\bdirbuster\b/i,
  /\bacunetix\b/i,
  /\bnessus\b/i,
  /\bwpscan\b/i,
];

const MALICIOUS_PATH_PATTERNS: readonly RegExp[] = [
  /(^|\/)\.(env|git|svn|hg|htaccess|htpasswd|ds_store)(\/|$|\.)/i,
  /\.(php|asp|aspx|jsp|cgi|pl|sh|bak|sql|swp)$/i,
  /\/(wp-admin|wp-login|wp-content|xmlrpc\.php|phpmyadmin|adminer|cgi-bin)(\/|$)/i,
  /(\.\.\/|\.\.\\|%2e%2e%2f|%2e%2e\/|\.\.%2f|%2e%2e%5c)/i,
  /\/etc\/(passwd|shadow)|\/proc\/self/i,
];

const SUSPICIOUS_QUERY_PATTERNS: readonly RegExp[] = [
  /\0|%00/i,
  /<\s*script\b|javascript\s*:|on(error|load|mouseover|focus)\s*=/i,
  /\bunion\s+(all\s+)?select\b|\b(sleep|benchmark)\s*\(/i,
  /(^|[&?])[^=&]*\[(\$where|\$ne|\$gt|\$gte|\$lt|\$lte|\$regex|\$expr|\$function|\$in|\$nin)\]/i,
  /(^|[&?])(\$where|\$expr|\$function)=/i,
];

const PROTOTYPE_POLLUTION_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Normalizes an IPv4/IPv6 client address (stripping IPv4-mapped IPv6 prefix). */
export function normalizeIp(rawIp: string): string {
  const trimmed = rawIp.trim();
  if (!trimmed) return "unknown";
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  return trimmed;
}

/** Resolves the client IP address from common reverse-proxy headers. */
export function extractClientIp(
  headers: Headers | Readonly<Record<string, string | undefined>>,
  fallbackIp = "unknown",
): string {
  const getHeader = (name: string): string | undefined => {
    if (headers instanceof Headers) {
      return headers.get(name) ?? undefined;
    }
    const lower = name.toLowerCase();
    for (const [key, val] of Object.entries(headers)) {
      if (key.toLowerCase() === lower) return val;
    }
    return undefined;
  };

  const cfIp = getHeader("cf-connecting-ip");
  if (cfIp?.trim()) return normalizeIp(cfIp);

  const realIp = getHeader("x-real-ip");
  if (realIp?.trim()) return normalizeIp(realIp);

  const forwardedFor = getHeader("x-forwarded-for");
  if (forwardedFor?.trim()) {
    const first = forwardedFor.split(",")[0];
    if (first?.trim()) return normalizeIp(first);
  }

  return normalizeIp(fallbackIp);
}

/** Checks parsed JSON/object values for NoSQL `$`-operator injection, prototype pollution, or excessive nesting. */
export function inspectObjectPayload(
  value: unknown,
  maxDepth = DEFAULT_WAF_CONFIG.maxJsonDepth,
  depth = 0,
): { ruleId: string; reason: string } | null {
  if (depth > maxDepth) {
    return { ruleId: "payload-depth", reason: "Payload nesting depth exceeded" };
  }
  if (value === null || typeof value !== "object") {
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = inspectObjectPayload(item, maxDepth, depth + 1);
      if (hit) return hit;
    }
    return null;
  }

  for (const key of Object.keys(value)) {
    if (PROTOTYPE_POLLUTION_KEYS.has(key)) {
      return { ruleId: "prototype-pollution", reason: `Forbidden payload key: ${key}` };
    }
    if (key.startsWith("$")) {
      return { ruleId: "nosql-injection", reason: `Forbidden operator key: ${key}` };
    }
    const hit = inspectObjectPayload((value as Record<string, unknown>)[key], maxDepth, depth + 1);
    if (hit) return hit;
  }

  return null;
}

/** Validates request method, URL, path, query string, User-Agent, and payload structure against WAF signatures. */
export function inspectWafRequest(
  input: WafInspectionInput,
  config: Pick<
    WafConfig,
    "maxUrlLength" | "maxQueryParams" | "maxJsonDepth" | "maxBodyBytes"
  > = DEFAULT_WAF_CONFIG,
): WafVerdict {
  const method = input.method.toUpperCase();
  if (!ALLOWED_HTTP_METHODS.has(method)) {
    return {
      blocked: true,
      status: 405,
      ruleId: "http-method",
      reason: `HTTP method ${method} is not allowed`,
    };
  }

  const effectiveMaxBodyBytes = input.maxBodyBytesOverride ?? config.maxBodyBytes;
  if (input.contentLength !== undefined && input.contentLength > effectiveMaxBodyBytes) {
    return {
      blocked: true,
      status: 413,
      ruleId: "payload-too-large",
      reason: "Request payload exceeds maximum allowed size",
    };
  }

  const query = input.queryString ?? "";
  const fullLength = input.path.length + (query ? query.length + 1 : 0);
  if (fullLength > config.maxUrlLength) {
    return {
      blocked: true,
      status: 414,
      ruleId: "uri-too-long",
      reason: "Request URI exceeds maximum allowed length",
    };
  }

  if (query) {
    const paramCount = query.replace(/^\?/, "").split("&").filter(Boolean).length;
    if (paramCount > config.maxQueryParams) {
      return {
        blocked: true,
        status: 400,
        ruleId: "query-complexity",
        reason: "Too many query parameters",
      };
    }
  }

  let decodedPath: string;
  let decodedQuery: string;
  try {
    decodedPath = decodeURIComponent(input.path);
  } catch {
    return {
      blocked: true,
      status: 400,
      ruleId: "malformed-uri",
      reason: "Malformed URI encoding in path",
    };
  }
  try {
    decodedQuery = query ? decodeURIComponent(query) : "";
  } catch {
    return {
      blocked: true,
      status: 400,
      ruleId: "malformed-uri",
      reason: "Malformed URI encoding in query",
    };
  }

  for (const pattern of MALICIOUS_PATH_PATTERNS) {
    if (pattern.test(input.path) || pattern.test(decodedPath)) {
      return {
        blocked: true,
        status: 403,
        ruleId: "path-probe",
        reason: "Blocked suspicious path probe",
      };
    }
  }

  if (query) {
    for (const pattern of SUSPICIOUS_QUERY_PATTERNS) {
      if (pattern.test(query) || pattern.test(decodedQuery)) {
        return {
          blocked: true,
          status: 403,
          ruleId: "query-injection",
          reason: "Blocked suspicious query pattern",
        };
      }
    }
  }

  if (input.userAgent) {
    for (const pattern of SCANNER_USER_AGENT_PATTERNS) {
      if (pattern.test(input.userAgent)) {
        return {
          blocked: true,
          status: 403,
          ruleId: "scanner-ua",
          reason: "Blocked automated vulnerability scanner",
        };
      }
    }
  }

  if (input.body !== undefined) {
    const bodyHit = inspectObjectPayload(input.body, config.maxJsonDepth);
    if (bodyHit) {
      return {
        blocked: true,
        status: 403,
        ruleId: bodyHit.ruleId,
        reason: bodyHit.reason,
      };
    }
  }

  return { blocked: false, status: 200 };
}

/** Resolves which rate-limit bucket applies to an incoming request path. */
export function resolveWafBucket(path: string): WafBucket {
  if (path.startsWith("/api/auth")) return "auth";
  if (path.startsWith("/api/sabadell")) return "checkout";
  if (path.startsWith("/api/gift-pdf") || path.startsWith("/api/careers/apply")) return "pdf";
  if (path.startsWith("/trpc")) return "trpc";
  if (path.startsWith("/api/")) return "api";
  if (
    path.startsWith("/assets/") ||
    path.startsWith("/public-fonts/") ||
    path.startsWith("/icons/")
  ) {
    return "static";
  }
  return "web";
}

interface BucketWindowEntry {
  burstTimestamps: number[];
  sustainedTimestamps: number[];
}

interface StrikeEntry {
  timestamps: number[];
  bannedUntil: number;
}

/** Creates an in-memory bounded WAF engine with burst + sustained rate limits and progressive IP bans. */
export function createWafEngine(overrides: Partial<WafConfig> = {}) {
  const config: WafConfig = {
    ...DEFAULT_WAF_CONFIG,
    ...overrides,
    rules: {
      ...DEFAULT_WAF_RULES,
      ...(overrides.rules ?? {}),
    },
  };

  const allowlist = new Set(config.allowlistIps.map(normalizeIp));
  const blocklist = new Set(config.blocklistIps.map(normalizeIp));
  const rateBuckets = new Map<string, BucketWindowEntry>();
  const strikes = new Map<string, StrikeEntry>();

  function pruneOldMapEntries<T>(map: Map<string, T>) {
    while (map.size > config.maxTrackedKeys) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) break;
      map.delete(oldestKey);
    }
  }

  function recordStrike(ip: string, nowMs: number): StrikeEntry {
    const existing = strikes.get(ip) ?? { timestamps: [], bannedUntil: 0 };
    const cutoff = nowMs - config.strikeWindowMs;
    existing.timestamps = existing.timestamps.filter((ts) => ts > cutoff);
    existing.timestamps.push(nowMs);
    if (existing.timestamps.length >= config.strikeThreshold) {
      existing.bannedUntil = Math.max(existing.bannedUntil, nowMs + config.banDurationMs);
    }
    strikes.delete(ip);
    strikes.set(ip, existing);
    pruneOldMapEntries(strikes);
    return existing;
  }

  function evaluateRateLimit(ip: string, bucket: WafBucket, nowMs: number): WafVerdict {
    const rule = config.rules[bucket];
    const key = `${ip}:${bucket}`;
    const entry = rateBuckets.get(key) ?? { burstTimestamps: [], sustainedTimestamps: [] };

    const burstCutoff = nowMs - rule.burstWindowMs;
    const sustainedCutoff = nowMs - rule.sustainedWindowMs;

    entry.burstTimestamps = entry.burstTimestamps.filter((ts) => ts > burstCutoff);
    entry.sustainedTimestamps = entry.sustainedTimestamps.filter((ts) => ts > sustainedCutoff);

    const burstExceeded = entry.burstTimestamps.length >= rule.burstMax;
    const sustainedExceeded = entry.sustainedTimestamps.length >= rule.sustainedMax;

    if (burstExceeded || sustainedExceeded) {
      const oldestBlocking = burstExceeded
        ? (entry.burstTimestamps[0] ?? nowMs) + rule.burstWindowMs
        : (entry.sustainedTimestamps[0] ?? nowMs) + rule.sustainedWindowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestBlocking - nowMs) / 1000));

      recordStrike(ip, nowMs);

      return {
        blocked: true,
        status: 429,
        ruleId: burstExceeded ? `${rule.id}-burst` : `${rule.id}-sustained`,
        reason: burstExceeded
          ? "Too many consecutive requests in a short burst"
          : "Rate limit exceeded for this endpoint",
        retryAfterSeconds,
        rateLimit: {
          limit: burstExceeded ? rule.burstMax : rule.sustainedMax,
          remaining: 0,
          resetSeconds: retryAfterSeconds,
        },
      };
    }

    entry.burstTimestamps.push(nowMs);
    entry.sustainedTimestamps.push(nowMs);
    rateBuckets.delete(key);
    rateBuckets.set(key, entry);
    pruneOldMapEntries(rateBuckets);

    const sustainedRemaining = Math.max(0, rule.sustainedMax - entry.sustainedTimestamps.length);
    const oldestSustained = entry.sustainedTimestamps[0] ?? nowMs;
    const resetSeconds = Math.max(
      1,
      Math.ceil((oldestSustained + rule.sustainedWindowMs - nowMs) / 1000),
    );

    return {
      blocked: false,
      status: 200,
      rateLimit: {
        limit: rule.sustainedMax,
        remaining: sustainedRemaining,
        resetSeconds,
      },
    };
  }

  return {
    config,
    /** Evaluates static blocklist, temporary ban, request signatures, and tiered rate limits. */
    evaluate(
      input: WafInspectionInput & { ip: string; bucket?: WafBucket; nowMs?: number },
    ): WafVerdict {
      if (!config.enabled) {
        return { blocked: false, status: 200 };
      }

      const ip = normalizeIp(input.ip);
      const nowMs = input.nowMs ?? Date.now();

      if (blocklist.has(ip)) {
        return {
          blocked: true,
          status: 403,
          ruleId: "ip-blocklist",
          reason: "IP address is blocked",
        };
      }

      const isAllowlisted = allowlist.has(ip);

      if (!isAllowlisted) {
        const strike = strikes.get(ip);
        if (strike && strike.bannedUntil > nowMs) {
          const retryAfterSeconds = Math.max(1, Math.ceil((strike.bannedUntil - nowMs) / 1000));
          return {
            blocked: true,
            status: 429,
            ruleId: "ip-temp-ban",
            reason: "IP temporarily blocked due to repeated violations",
            retryAfterSeconds,
            rateLimit: {
              limit: 0,
              remaining: 0,
              resetSeconds: retryAfterSeconds,
            },
          };
        }
      }

      const inspection = inspectWafRequest(input, config);
      if (inspection.blocked) {
        if (!isAllowlisted) {
          recordStrike(ip, nowMs);
        }
        return inspection;
      }

      if (isAllowlisted) {
        return { blocked: false, status: 200 };
      }

      const bucket = input.bucket ?? resolveWafBucket(input.path);
      return evaluateRateLimit(ip, bucket, nowMs);
    },
    /** Resets all in-memory counters and bans (useful in tests). */
    reset() {
      rateBuckets.clear();
      strikes.clear();
    },
  };
}
