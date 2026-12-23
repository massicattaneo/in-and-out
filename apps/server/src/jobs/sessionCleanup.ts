import type { Db } from "mongodb";
import {
  DESKTOP_OTP_CHALLENGES_COLLECTION,
  DESKTOP_SESSIONS_COLLECTION,
} from "../repositories/desktopAuth.js";
import type { JobLogger } from "./dailyScheduler.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RETENTION_DAYS = 365;
const OTP_RETENTION_MS = DAY_MS;

export interface CleanExpiredSessionsOptions {
  db: Db;
  logger?: JobLogger;
  nowMs?: number;
  /** Keep expired/revoked sessions for this many days before purging (default: 365). */
  retentionDays?: number;
  dryRun?: boolean;
}

export interface CleanExpiredSessionsResult {
  retentionDays: number;
  cutoffMs: number;
  dryRun: boolean;
  desktopSessionsDeleted: number;
  desktopOtpDeleted: number;
  authSessionsDeleted: number;
  authVerificationsDeleted: number;
  legacySessionsDeleted: number;
  totalDeleted: number;
}

/** Ensures indexes on desktop session & OTP collections for fast lookup and cleanup. */
export async function ensureSessionIndexes(db: Db): Promise<void> {
  await Promise.all([
    db
      .collection(DESKTOP_SESSIONS_COLLECTION)
      .createIndex(
        { expiresAtMs: 1, revokedAtMs: 1 },
        { name: "desktop_sessions_expiry_revoked", background: true },
      ),
    db
      .collection(DESKTOP_OTP_CHALLENGES_COLLECTION)
      .createIndex({ expiresAtMs: 1 }, { name: "desktop_otp_expires", background: true }),
  ]);
}

async function countExpiredDocuments(
  db: Db,
  collectionName: string,
  filter: Record<string, unknown>,
): Promise<number> {
  return db.collection(collectionName).countDocuments(filter);
}

async function deleteExpiredDocuments(
  db: Db,
  collectionName: string,
  filter: Record<string, unknown>,
): Promise<number> {
  const res = await db.collection(collectionName).deleteMany(filter);
  return res.deletedCount;
}

/**
 * Daily 03:00 Europe/Madrid job: purges expired/revoked sessions older than `retentionDays`
 * (default 1 year) across desktop sessions, Better Auth sessions, and legacy Express sessions,
 * plus expired OTP/verification records older than 24 hours.
 */
export async function cleanExpiredSessions(
  options: CleanExpiredSessionsOptions,
): Promise<CleanExpiredSessionsResult> {
  const { db, logger, dryRun = false } = options;
  const nowMs = options.nowMs ?? Date.now();
  const retentionDays = Math.max(1, options.retentionDays ?? DEFAULT_RETENTION_DAYS);
  const cutoffMs = nowMs - retentionDays * DAY_MS;
  const cutoffDate = new Date(cutoffMs);
  const otpCutoffMs = nowMs - OTP_RETENTION_MS;
  const otpCutoffDate = new Date(otpCutoffMs);

  const applyFilter = dryRun ? countExpiredDocuments : deleteExpiredDocuments;

  const [
    desktopSessionsDeleted,
    desktopOtpDeleted,
    authSessionsDeleted,
    authVerificationsDeleted,
    legacySessionsDeleted,
  ] = await Promise.all([
    applyFilter(db, DESKTOP_SESSIONS_COLLECTION, {
      $or: [{ expiresAtMs: { $lt: cutoffMs } }, { revokedAtMs: { $ne: null, $lt: cutoffMs } }],
    }),
    applyFilter(db, DESKTOP_OTP_CHALLENGES_COLLECTION, {
      expiresAtMs: { $lt: otpCutoffMs },
    }),
    // Better Auth `session` collection (Date expiresAt)
    applyFilter(db, "session", { expiresAt: { $lt: cutoffDate } }),
    // Better Auth `verification` collection (expired OTP/magic links > 24h)
    applyFilter(db, "verification", { expiresAt: { $lt: otpCutoffDate } }),
    // Legacy Express connect-mongo `sessions` collection (Date expires)
    applyFilter(db, "sessions", { expires: { $lt: cutoffDate } }),
  ]);

  const totalDeleted =
    desktopSessionsDeleted +
    desktopOtpDeleted +
    authSessionsDeleted +
    authVerificationsDeleted +
    legacySessionsDeleted;

  logger?.info(
    {
      retentionDays,
      dryRun,
      desktopSessionsDeleted,
      desktopOtpDeleted,
      authSessionsDeleted,
      authVerificationsDeleted,
      legacySessionsDeleted,
      totalDeleted,
    },
    "Expired sessions cleanup finished",
  );

  return {
    retentionDays,
    cutoffMs,
    dryRun,
    desktopSessionsDeleted,
    desktopOtpDeleted,
    authSessionsDeleted,
    authVerificationsDeleted,
    legacySessionsDeleted,
    totalDeleted,
  };
}
