export type WafBucket = "auth" | "checkout" | "pdf" | "trpc" | "api" | "web" | "static";

export type WafTrustProxyMode = "cloudflare" | "single-proxy" | "none";

export function parseWafTrustProxyMode(value: string | undefined): WafTrustProxyMode {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "cloudflare" || normalized === "none" || normalized === "single-proxy") {
    return normalized;
  }
  return "single-proxy";
}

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
  /** Controls which proxy headers are trusted when resolving client IPs. */
  trustProxy: WafTrustProxyMode;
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
    burstMax: 15,
    burstWindowMs: 10_000,
    sustainedMax: 45,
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
    burstMax: 45,
    burstWindowMs: 10_000,
    sustainedMax: 180,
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
    burstMax: 40,
    burstWindowMs: 10_000,
    sustainedMax: 150,
    sustainedWindowMs: 60_000,
  },
  static: {
    id: "rate-static",
    burstMax: 150,
    burstWindowMs: 10_000,
    sustainedMax: 500,
    sustainedWindowMs: 60_000,
  },
};

export const DEFAULT_WAF_CONFIG: WafConfig = {
  enabled: true,
  trustProxy: "single-proxy",
  allowlistIps: [],
  blocklistIps: [],
  maxUrlLength: 2048,
  maxQueryParams: 40,
  maxJsonDepth: 12,
  maxBodyBytes: 256 * 1024,
  maxUploadBytes: 6 * 1024 * 1024,
  strikeThreshold: 6,
  strikeWindowMs: 5 * 60_000,
  banDurationMs: 15 * 60_000,
  maxTrackedKeys: 10_000,
  rules: DEFAULT_WAF_RULES,
};

export function mergeWafConfig(overrides: Partial<WafConfig>): WafConfig {
  return {
    ...DEFAULT_WAF_CONFIG,
    ...overrides,
    rules: {
      ...DEFAULT_WAF_RULES,
      ...(overrides.rules ?? {}),
    },
  };
}
