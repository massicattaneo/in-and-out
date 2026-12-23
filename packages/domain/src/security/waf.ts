import { normalizeIp } from "./waf/clientIp.js";
import {
  mergeWafConfig,
  type WafBucket,
  type WafConfig,
  type WafInspectionInput,
  type WafVerdict,
} from "./waf/config.js";
import { createWafRateLimiter } from "./waf/rateLimiter.js";
import { inspectWafRequest, resolveWafBucket } from "./waf/requestInspection.js";

export type {
  RateLimitRule,
  WafBucket,
  WafConfig,
  WafInspectionInput,
  WafTrustProxyMode,
  WafVerdict,
} from "./waf/config.js";
export { DEFAULT_WAF_CONFIG, DEFAULT_WAF_RULES, parseWafTrustProxyMode } from "./waf/config.js";
export { extractClientIp, normalizeIp } from "./waf/clientIp.js";
export {
  inspectObjectPayload,
  inspectWafRequest,
  resolveWafBucket,
} from "./waf/requestInspection.js";

function buildBlocklistVerdict(): WafVerdict {
  return {
    blocked: true,
    status: 403,
    ruleId: "ip-blocklist",
    reason: "IP address is blocked",
  };
}

/** Creates an in-memory bounded WAF engine with burst + sustained rate limits and progressive IP bans. */
export function createWafEngine(overrides: Partial<WafConfig> = {}) {
  const config = mergeWafConfig(overrides);
  const allowlist = new Set(config.allowlistIps.map(normalizeIp));
  const blocklist = new Set(config.blocklistIps.map(normalizeIp));
  const rateLimiter = createWafRateLimiter(config);

  return {
    config,
    /** Evaluates static blocklist, temporary ban, request signatures, and tiered rate limits. */
    evaluate(
      input: WafInspectionInput & {
        ip: string;
        bucket?: WafBucket;
        nowMs?: number;
        skipRateLimit?: boolean;
      },
    ): WafVerdict {
      if (!config.enabled) {
        return { blocked: false, status: 200 };
      }

      const ip = normalizeIp(input.ip);
      const nowMs = input.nowMs ?? Date.now();

      if (blocklist.has(ip)) {
        return buildBlocklistVerdict();
      }

      const isAllowlisted = allowlist.has(ip);
      const enforceRateLimit = !isAllowlisted && !input.skipRateLimit;

      if (enforceRateLimit) {
        const banVerdict = rateLimiter.checkTemporaryBan(ip, nowMs);
        if (banVerdict) return banVerdict;
      }

      const inspection = inspectWafRequest(input, config);
      if (inspection.blocked) {
        if (!isAllowlisted) {
          rateLimiter.recordStrike(ip, nowMs);
        }
        return inspection;
      }

      if (!enforceRateLimit) {
        return { blocked: false, status: 200 };
      }

      const bucket = input.bucket ?? resolveWafBucket(input.path);
      return rateLimiter.evaluateRateLimit(ip, bucket, nowMs);
    },
    /** Resets all in-memory counters and bans (useful in tests). */
    reset() {
      rateLimiter.reset();
    },
  };
}
