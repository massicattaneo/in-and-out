import type { Db } from "mongodb";
import type { AiChatLogger } from "./contracts.js";

const COOLDOWN_COLLECTION = "ai_mode_state";
const COOLDOWN_DOC_ID = "gemini_quota_cooldown";
const DB_SYNC_TTL_MS = 30_000;
const MIN_COOLDOWN_MS = 15_000;
const MAX_COOLDOWN_MS = 48 * 60 * 60 * 1000;
const DEFAULT_MINUTE_COOLDOWN_MS = 65_000;
const DAILY_RESET_BUFFER_MS = 60_000;
const RELATIVE_DELAY_BUFFER_MS = 2_000;

interface GeminiErrorDetail {
  "@type"?: string;
  retryDelay?: string;
  violations?: Array<{ quotaId?: string; quotaMetric?: string; description?: string }>;
  metadata?: Record<string, string>;
}

interface GeminiErrorEnvelope {
  error?: {
    code?: number;
    status?: string;
    message?: string;
    details?: GeminiErrorDetail[];
  };
}

interface QuotaCooldownDocument {
  _id: string;
  disabledUntil: Date;
  reason: string;
  updatedAt: Date;
}

export interface ActiveQuotaCooldown {
  disabledUntilMs: number;
  disabledUntilIso: string;
  reason: string;
}

export class LlmQuotaExceededError extends Error {
  readonly retryUntilMs: number;
  readonly reason: string;
  readonly rawStatus: number;

  constructor(params: {
    message: string;
    retryUntilMs: number;
    reason: string;
    rawStatus: number;
  }) {
    super(params.message);
    this.name = "LlmQuotaExceededError";
    this.retryUntilMs = params.retryUntilMs;
    this.reason = params.reason;
    this.rawStatus = params.rawStatus;
  }
}

function clampRetryUntil(targetMs: number, nowMs: number): number {
  const minMs = nowMs + MIN_COOLDOWN_MS;
  const maxMs = nowMs + MAX_COOLDOWN_MS;
  return Math.min(maxMs, Math.max(minMs, Math.ceil(targetMs)));
}

const DURATION_UNIT_MS: Record<string, number> = {
  d: 86_400_000,
  h: 3_600_000,
  m: 60_000,
  s: 1_000,
};

function parseDurationStringMs(raw: string): number | null {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !/^(?:\d+d)?(?:\d+h)?(?:\d+m)?(?:\d+(?:\.\d+)?s)?$/.test(normalized)) {
    return null;
  }

  let totalMs = 0;
  for (const match of normalized.matchAll(/(\d+(?:\.\d+)?)([dhms])/g)) {
    totalMs += Number(match[1]) * (DURATION_UNIT_MS[match[2]!] ?? 0);
  }
  return Number.isFinite(totalMs) && totalMs > 0 ? totalMs : null;
}

function parseRetryAfterHeaderMs(headerValue: string | null, nowMs: number): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;

  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds > 0
      ? nowMs + seconds * 1000 + RELATIVE_DELAY_BUFFER_MS
      : null;
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate) && parsedDate > nowMs) {
    return parsedDate + RELATIVE_DELAY_BUFFER_MS;
  }
  return null;
}

function extractRetryFromDetails(
  details: readonly GeminiErrorDetail[] | undefined,
  nowMs: number,
): number | null {
  if (!details) return null;
  for (const detail of details) {
    if (typeof detail.retryDelay === "string") {
      const delayMs = parseDurationStringMs(detail.retryDelay);
      if (delayMs !== null) return nowMs + delayMs + RELATIVE_DELAY_BUFFER_MS;
    }
    const resetMeta = detail.metadata?.quota_reset_time ?? detail.metadata?.reset_time;
    if (resetMeta) {
      const parsedReset = Date.parse(resetMeta);
      if (Number.isFinite(parsedReset) && parsedReset > nowMs) {
        return parsedReset + RELATIVE_DELAY_BUFFER_MS;
      }
    }
  }
  return null;
}

function extractRetryFromMessage(message: string, nowMs: number): number | null {
  const isoMatch = /\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))\b/.exec(
    message,
  );
  if (isoMatch?.[1]) {
    const parsedIso = Date.parse(isoMatch[1]);
    if (Number.isFinite(parsedIso) && parsedIso > nowMs) {
      return parsedIso + RELATIVE_DELAY_BUFFER_MS;
    }
  }

  const phraseMatch =
    /(?:retry|reset|try again)\s+(?:in|after)\s+((?:\d+d)?(?:\d+h)?(?:\d+m)?(?:\d+(?:\.\d+)?s)?)/i.exec(
      message,
    );
  if (phraseMatch?.[1]) {
    const durationMs = parseDurationStringMs(phraseMatch[1]);
    if (durationMs !== null) {
      return nowMs + durationMs + RELATIVE_DELAY_BUFFER_MS;
    }
  }

  return null;
}

function getTimeZoneWallClock(epochMs: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(epochMs));

  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/** Computes next midnight in Pacific Time (`America/Los_Angeles`), when Gemini daily quotas reset. */
export function computeNextPacificMidnightMs(nowMs = Date.now()): number {
  const tz = "America/Los_Angeles";
  const current = getTimeZoneWallClock(nowMs, tz);
  const nextMidnightLocalAsUtc = Date.UTC(current.year, current.month - 1, current.day + 1, 0, 0, 0);

  let candidateMs = nextMidnightLocalAsUtc + 8 * 3600 * 1000;
  for (let pass = 0; pass < 2; pass += 1) {
    const wall = getTimeZoneWallClock(candidateMs, tz);
    const wallAsUtc = Date.UTC(
      wall.year,
      wall.month - 1,
      wall.day,
      wall.hour,
      wall.minute,
      wall.second,
    );
    candidateMs = nextMidnightLocalAsUtc - (wallAsUtc - candidateMs);
  }

  return candidateMs + DAILY_RESET_BUFFER_MS;
}

function isDailyQuotaViolation(envelope: GeminiErrorEnvelope | null, rawBody: string): boolean {
  const details = envelope?.error?.details ?? [];
  for (const detail of details) {
    for (const violation of detail.violations ?? []) {
      const text = `${violation.quotaId ?? ""} ${violation.quotaMetric ?? ""} ${violation.description ?? ""}`;
      if (/PerDay|Daily|RPD/i.test(text)) return true;
    }
  }
  return /PerDay|per\s+day|daily\s+(?:quota|limit)|requests?\s+per\s+day/i.test(rawBody);
}

function parseEnvelope(bodyText: string): GeminiErrorEnvelope | null {
  try {
    return JSON.parse(bodyText) as GeminiErrorEnvelope;
  } catch {
    return null;
  }
}

function isGeminiQuotaResponse(
  httpStatus: number,
  envelope: GeminiErrorEnvelope | null,
  errorMessage: string,
): boolean {
  if (httpStatus === 429 || envelope?.error?.code === 429) return true;
  if (envelope?.error?.status === "RESOURCE_EXHAUSTED") return true;
  return /RESOURCE_EXHAUSTED|quota\s+exceeded|exceeded\s+your\s+current\s+quota|rate\s+limit/i.test(
    errorMessage,
  );
}

function resolveQuotaResetTargetMs(params: {
  res: Response;
  envelope: GeminiErrorEnvelope | null;
  errorMessage: string;
  dailyQuota: boolean;
  nowMs: number;
}): number {
  const explicitRetry =
    parseRetryAfterHeaderMs(params.res.headers.get("retry-after"), params.nowMs) ??
    extractRetryFromDetails(params.envelope?.error?.details, params.nowMs) ??
    extractRetryFromMessage(params.errorMessage, params.nowMs);

  const hasMeaningfulDailyDelay =
    explicitRetry !== null && explicitRetry - params.nowMs >= 5 * 60 * 1000;

  if (params.dailyQuota && !hasMeaningfulDailyDelay) {
    return computeNextPacificMidnightMs(params.nowMs);
  }
  return explicitRetry ?? params.nowMs + DEFAULT_MINUTE_COOLDOWN_MS;
}

export function parseGeminiQuotaError(
  res: Response,
  bodyText: string,
  nowMs = Date.now(),
): LlmQuotaExceededError | null {
  const envelope = parseEnvelope(bodyText);
  const errorMessage = envelope?.error?.message ?? bodyText;
  if (!isGeminiQuotaResponse(res.status, envelope, errorMessage)) return null;

  const dailyQuota = isDailyQuotaViolation(envelope, bodyText);
  const rawTargetMs = resolveQuotaResetTargetMs({
    res,
    envelope,
    errorMessage,
    dailyQuota,
    nowMs,
  });

  return new LlmQuotaExceededError({
    message: `Gemini quota exceeded (HTTP ${res.status}): ${errorMessage.slice(0, 200)}`,
    retryUntilMs: clampRetryUntil(rawTargetMs, nowMs),
    reason: dailyQuota ? "quota_daily_exceeded" : "quota_rate_limited",
    rawStatus: res.status,
  });
}

export interface AiQuotaCooldownStore {
  getActiveCooldown: () => Promise<ActiveQuotaCooldown | null>;
  recordCooldown: (retryUntilMs: number, reason: string) => Promise<ActiveQuotaCooldown>;
}

export interface CreateAiQuotaCooldownStoreOptions {
  db?: Db;
  logger?: AiChatLogger;
  now?: () => number;
}

async function readCooldownFromDb(
  db: Db,
  currentMs: number,
  logger?: AiChatLogger,
): Promise<{ ok: true; value: ActiveQuotaCooldown | null } | { ok: false }> {
  try {
    const doc = await db
      .collection<QuotaCooldownDocument>(COOLDOWN_COLLECTION)
      .findOne({ _id: COOLDOWN_DOC_ID });
    if (!doc?.disabledUntil) return { ok: true, value: null };
    const docMs = doc.disabledUntil.getTime();
    if (docMs <= currentMs) return { ok: true, value: null };
    return {
      ok: true,
      value: {
        disabledUntilMs: docMs,
        disabledUntilIso: new Date(docMs).toISOString(),
        reason: doc.reason || "quota_exceeded",
      },
    };
  } catch (err) {
    logger?.error({ err }, "Failed to read AI quota cooldown state from MongoDB");
    return { ok: false };
  }
}

async function persistCooldownToDb(
  db: Db,
  cooldown: ActiveQuotaCooldown,
  currentMs: number,
  logger?: AiChatLogger,
): Promise<void> {
  try {
    await db.collection<QuotaCooldownDocument>(COOLDOWN_COLLECTION).updateOne(
      { _id: COOLDOWN_DOC_ID },
      {
        $set: {
          disabledUntil: new Date(cooldown.disabledUntilMs),
          reason: cooldown.reason,
          updatedAt: new Date(currentMs),
        },
      },
      { upsert: true },
    );
  } catch (err) {
    logger?.error({ err }, "Failed to persist AI quota cooldown state to MongoDB");
  }
}

export function createAiQuotaCooldownStore(
  options: CreateAiQuotaCooldownStoreOptions,
): AiQuotaCooldownStore {
  const now = options.now ?? (() => Date.now());
  let cached: ActiveQuotaCooldown | null = null;
  let lastDbSyncMs = 0;

  return {
    async getActiveCooldown(): Promise<ActiveQuotaCooldown | null> {
      const currentMs = now();
      if (options.db && currentMs - lastDbSyncMs >= DB_SYNC_TTL_MS) {
        lastDbSyncMs = currentMs;
        const dbResult = await readCooldownFromDb(options.db, currentMs, options.logger);
        if (dbResult.ok) {
          cached = dbResult.value;
        }
      }
      if (!cached || cached.disabledUntilMs <= currentMs) {
        cached = null;
        return null;
      }
      return cached;
    },

    async recordCooldown(retryUntilMs: number, reason: string): Promise<ActiveQuotaCooldown> {
      const currentMs = now();
      const effectiveUntilMs = Math.max(cached?.disabledUntilMs ?? 0, retryUntilMs);
      const next: ActiveQuotaCooldown = {
        disabledUntilMs: effectiveUntilMs,
        disabledUntilIso: new Date(effectiveUntilMs).toISOString(),
        reason,
      };
      cached = next;
      lastDbSyncMs = currentMs;
      if (options.db) {
        await persistCooldownToDb(options.db, next, currentMs, options.logger);
      }
      return next;
    },
  };
}
