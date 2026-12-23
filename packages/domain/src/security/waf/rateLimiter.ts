import type { RateLimitRule, WafBucket, WafConfig, WafVerdict } from "./config.js";

interface BucketWindowEntry {
  burstTimestamps: number[];
  sustainedTimestamps: number[];
}

interface StrikeEntry {
  timestamps: number[];
  bannedUntil: number;
}

interface RateLimitExceededSpec {
  ruleId: string;
  reason: string;
  limit: number;
  oldestBlockingMs: number;
  nowMs: number;
}

export interface WafRateLimiter {
  checkTemporaryBan(ip: string, nowMs: number): WafVerdict | null;
  recordStrike(ip: string, nowMs: number): StrikeEntry;
  evaluateRateLimit(ip: string, bucket: WafBucket, nowMs: number): WafVerdict;
  reset(): void;
}

function pruneOldMapEntries<T>(map: Map<string, T>, maxTrackedKeys: number): void {
  while (map.size > maxTrackedKeys) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function pruneStrikeEntries(
  strikes: Map<string, StrikeEntry>,
  maxTrackedKeys: number,
  nowMs: number,
): void {
  if (strikes.size <= maxTrackedKeys) return;
  // Evict expired strike entries first so active bans are not evicted by floods.
  for (const [key, entry] of strikes.entries()) {
    if (strikes.size <= maxTrackedKeys) return;
    if (entry.bannedUntil <= nowMs) {
      strikes.delete(key);
    }
  }
  pruneOldMapEntries(strikes, maxTrackedKeys);
}

function buildRateLimitExceededVerdict(spec: RateLimitExceededSpec): WafVerdict {
  const retryAfterSeconds = Math.max(1, Math.ceil((spec.oldestBlockingMs - spec.nowMs) / 1000));
  return {
    blocked: true,
    status: 429,
    ruleId: spec.ruleId,
    reason: spec.reason,
    retryAfterSeconds,
    rateLimit: {
      limit: spec.limit,
      remaining: 0,
      resetSeconds: retryAfterSeconds,
    },
  };
}

function buildAllowedRateLimitVerdict(
  rule: RateLimitRule,
  sustainedTimestamps: readonly number[],
  nowMs: number,
): WafVerdict {
  const sustainedRemaining = Math.max(0, rule.sustainedMax - sustainedTimestamps.length);
  const oldestSustained = sustainedTimestamps[0] ?? nowMs;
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

function refreshBucketWindow(
  entry: BucketWindowEntry,
  rule: RateLimitRule,
  nowMs: number,
): BucketWindowEntry {
  const burstCutoff = nowMs - rule.burstWindowMs;
  const sustainedCutoff = nowMs - rule.sustainedWindowMs;
  entry.burstTimestamps = entry.burstTimestamps.filter((ts) => ts > burstCutoff);
  entry.sustainedTimestamps = entry.sustainedTimestamps.filter((ts) => ts > sustainedCutoff);
  return entry;
}

function checkBucketQuotaExceeded(
  rule: RateLimitRule,
  entry: BucketWindowEntry,
  nowMs: number,
): WafVerdict | null {
  if (entry.burstTimestamps.length >= rule.burstMax) {
    return buildRateLimitExceededVerdict({
      ruleId: `${rule.id}-burst`,
      reason: "Too many consecutive requests in a short burst",
      limit: rule.burstMax,
      oldestBlockingMs: (entry.burstTimestamps[0] ?? nowMs) + rule.burstWindowMs,
      nowMs,
    });
  }
  if (entry.sustainedTimestamps.length >= rule.sustainedMax) {
    return buildRateLimitExceededVerdict({
      ruleId: `${rule.id}-sustained`,
      reason: "Rate limit exceeded for this endpoint",
      limit: rule.sustainedMax,
      oldestBlockingMs: (entry.sustainedTimestamps[0] ?? nowMs) + rule.sustainedWindowMs,
      nowMs,
    });
  }
  return null;
}

function createTemporaryBanVerdict(bannedUntil: number, nowMs: number): WafVerdict {
  const retryAfterSeconds = Math.max(1, Math.ceil((bannedUntil - nowMs) / 1000));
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

export function createWafRateLimiter(config: WafConfig): WafRateLimiter {
  const rateBuckets = new Map<string, BucketWindowEntry>();
  const strikes = new Map<string, StrikeEntry>();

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
    pruneStrikeEntries(strikes, config.maxTrackedKeys, nowMs);
    return existing;
  }

  return {
    checkTemporaryBan(ip, nowMs) {
      const strike = strikes.get(ip);
      if (!strike || strike.bannedUntil <= nowMs) return null;
      return createTemporaryBanVerdict(strike.bannedUntil, nowMs);
    },
    recordStrike,
    evaluateRateLimit(ip, bucket, nowMs) {
      const rule = config.rules[bucket];
      const key = `${ip}:${bucket}`;
      const existing = rateBuckets.get(key) ?? { burstTimestamps: [], sustainedTimestamps: [] };
      const entry = refreshBucketWindow(existing, rule, nowMs);

      const exceededVerdict = checkBucketQuotaExceeded(rule, entry, nowMs);
      if (exceededVerdict) {
        recordStrike(ip, nowMs);
        return exceededVerdict;
      }

      entry.burstTimestamps.push(nowMs);
      entry.sustainedTimestamps.push(nowMs);
      rateBuckets.delete(key);
      rateBuckets.set(key, entry);
      pruneOldMapEntries(rateBuckets, config.maxTrackedKeys);

      return buildAllowedRateLimitVerdict(rule, entry.sustainedTimestamps, nowMs);
    },
    reset() {
      rateBuckets.clear();
      strikes.clear();
    },
  };
}
