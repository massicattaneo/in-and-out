import { createHmac, randomBytes, randomInt } from "node:crypto";
import {
  apiError,
  type ApiError,
  type DesktopRequestOtpResponse,
  type DesktopUser,
  type DesktopVerifyOtpResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { DesktopSessionTokenService } from "../../auth/desktopSessionToken.js";
import { buildDesktopAdminOtpEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import { constantTimeEqualHex } from "../../security/constantTime.js";
import { DEFAULT_DESKTOP_WEBMASTER_EMAIL, findDesktopAdminUserById } from "./desktopAccounts.js";
import { DESKTOP_SESSIONS_COLLECTION, type DesktopSessionDoc } from "./desktopSessions.js";

export const DESKTOP_OTP_CHALLENGES_COLLECTION = "desktop_otp_challenges";
const DESKTOP_OTP_TTL_MS = 10 * 60 * 1000;
const DESKTOP_OTP_MAX_ATTEMPTS = 5;
/** Per-process ephemeral fallback secret used only when no explicit `otpSecret` is configured. */
const EPHEMERAL_OTP_SECRET = randomBytes(32).toString("hex");

interface DesktopOtpChallengeDoc {
  userId: string;
  codeHash: string;
  attempts: number;
  expiresAtMs: number;
  createdAtMs: number;
}

function hashDesktopOtp(userId: string, code: string, secret: string): string {
  return createHmac("sha256", secret).update(`desktop-otp:${userId}:${code}`).digest("hex");
}

function invalidOtpError(): ApiError {
  return apiError({
    code: "UNAUTHORIZED",
    message: "Invalid or expired OTP code",
    service: "desktop-auth",
  });
}

function loadDesktopAccountForOtp(
  db: Db,
  userId: string,
  webmasterEmail: string,
): ResultAsync<DesktopUser | null, ApiError> {
  return ResultAsync.fromPromise(findDesktopAdminUserById(db, userId, webmasterEmail), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load desktop account",
      service: "mongodb",
      originalError: error,
    }),
  );
}

function storeDesktopOtpChallenge(params: {
  db: Db;
  userId: string;
  codeHash: string;
  nowMs: number;
}): ResultAsync<unknown, ApiError> {
  const { db, userId, codeHash, nowMs } = params;
  return ResultAsync.fromPromise(
    db.collection(DESKTOP_OTP_CHALLENGES_COLLECTION).updateOne(
      { userId },
      {
        $set: {
          userId,
          codeHash,
          attempts: 0,
          expiresAtMs: nowMs + DESKTOP_OTP_TTL_MS,
          createdAtMs: nowMs,
        },
      },
      { upsert: true },
    ),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to store OTP challenge",
        service: "mongodb",
        originalError: error,
      }),
  );
}

function deliverDesktopOtpEmail(params: {
  adminUser: DesktopUser;
  otp: string;
  webmasterEmail: string;
  isProduction?: boolean;
  mailer?: AuthMailer;
}): ResultAsync<DesktopRequestOtpResponse, ApiError> {
  const { adminUser, otp, webmasterEmail, isProduction, mailer } = params;
  const to = isProduction ? adminUser.otp.join(", ") : webmasterEmail;
  // Log admin and center OTPs in both dev and prod for quick recovery; never log worker OTPs.
  if (adminUser.kind === "admin" || adminUser.kind === "center") {
    console.info(`[desktop-auth] ${adminUser.name}: ${otp}`);
  }

  if (!mailer) {
    return okAsync({ sent: true as const, userId: adminUser.id });
  }

  return ResultAsync.fromPromise(
    mailer.sendEmail(
      buildDesktopAdminOtpEmailMessage({
        to,
        adminUserName: adminUser.name,
        otp,
      }),
    ),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to send OTP email",
        service: "mailer",
        originalError: error,
      }),
  ).map(() => ({ sent: true as const, userId: adminUser.id }));
}

/** Generates a 6-digit OTP for the selected desktop account and emails it to the configured recipients. */
export function requestDesktopOtp(
  db: Db,
  userId: string,
  options: {
    mailer?: AuthMailer;
    webmasterEmail?: string;
    isProduction?: boolean;
    otpSecret?: string;
    nowMs?: number;
  } = {},
): ResultAsync<DesktopRequestOtpResponse, ApiError> {
  const webmasterEmail = options.webmasterEmail?.trim() || DEFAULT_DESKTOP_WEBMASTER_EMAIL;
  const nowMs = options.nowMs ?? Date.now();
  const otpSecret = options.otpSecret?.trim() || EPHEMERAL_OTP_SECRET;

  return loadDesktopAccountForOtp(db, userId, webmasterEmail).andThen((adminUser) => {
    if (!adminUser) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Desktop account not found",
          service: "desktop-auth",
        }),
      );
    }

    const otp = randomInt(100000, 1000000).toString();
    const codeHash = hashDesktopOtp(adminUser.id, otp, otpSecret);

    return storeDesktopOtpChallenge({ db, userId: adminUser.id, codeHash, nowMs }).andThen(() =>
      deliverDesktopOtpEmail({
        adminUser,
        otp,
        webmasterEmail,
        isProduction: options.isProduction,
        mailer: options.mailer,
      }),
    );
  });
}

function readDesktopOtpChallenge(
  db: Db,
  userId: string,
): ResultAsync<DesktopOtpChallengeDoc | null, ApiError> {
  const challengesCol = db.collection<DesktopOtpChallengeDoc>(DESKTOP_OTP_CHALLENGES_COLLECTION);
  return ResultAsync.fromPromise(challengesCol.findOne({ userId }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to read OTP challenge",
      service: "mongodb",
      originalError: error,
    }),
  );
}

function recordFailedDesktopOtpAttempt(
  db: Db,
  userId: string,
  challenge: DesktopOtpChallengeDoc,
): ResultAsync<never, ApiError> {
  const challengesCol = db.collection<DesktopOtpChallengeDoc>(DESKTOP_OTP_CHALLENGES_COLLECTION);
  const nextAttempts = challenge.attempts + 1;
  const updateOp: Promise<unknown> =
    nextAttempts >= DESKTOP_OTP_MAX_ATTEMPTS
      ? challengesCol.deleteOne({ userId, codeHash: challenge.codeHash })
      : challengesCol.updateOne(
          { userId, codeHash: challenge.codeHash, attempts: challenge.attempts },
          { $set: { attempts: nextAttempts } },
        );

  return ResultAsync.fromPromise(updateOp, (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to update OTP attempts",
      service: "mongodb",
      originalError: error,
    }),
  ).andThen(() => errAsync(invalidOtpError()));
}

function consumeDesktopOtpChallenge(
  db: Db,
  userId: string,
  codeHash: string,
): ResultAsync<void, ApiError> {
  const challengesCol = db.collection<DesktopOtpChallengeDoc>(DESKTOP_OTP_CHALLENGES_COLLECTION);
  // Atomic single-document delete on `(userId, codeHash)` prevents concurrent OTP replay in MongoDB 3.6.
  return ResultAsync.fromPromise(challengesCol.deleteOne({ userId, codeHash }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to consume OTP challenge",
      service: "mongodb",
      originalError: error,
    }),
  ).andThen((deleteRes) => {
    if (deleteRes.deletedCount === 0) {
      return errAsync(invalidOtpError());
    }
    return okAsync(undefined);
  });
}

function validateAndConsumeChallenge(params: {
  db: Db;
  userId: string;
  code: string;
  otpSecret: string;
  nowMs: number;
  challenge: DesktopOtpChallengeDoc | null;
}): ResultAsync<void, ApiError> {
  const { db, userId, code, otpSecret, nowMs, challenge } = params;
  if (
    !challenge ||
    challenge.expiresAtMs < nowMs ||
    challenge.attempts >= DESKTOP_OTP_MAX_ATTEMPTS
  ) {
    return errAsync(invalidOtpError());
  }

  const expectedHash = hashDesktopOtp(userId, code, otpSecret);
  if (!constantTimeEqualHex(challenge.codeHash, expectedHash)) {
    return recordFailedDesktopOtpAttempt(db, userId, challenge);
  }

  return consumeDesktopOtpChallenge(db, userId, challenge.codeHash);
}

function issueDesktopSessionForUser(params: {
  db: Db;
  adminUser: DesktopUser;
  tokenService: DesktopSessionTokenService;
  nowMs: number;
  ip?: string;
  userAgent?: string;
}): ResultAsync<DesktopVerifyOtpResponse, ApiError> {
  const { db, adminUser, tokenService, nowMs, ip, userAgent } = params;
  const signed = tokenService.signSession(
    {
      userId: adminUser.id,
      adminLevel: adminUser.adminLevel,
    },
    nowMs,
  );

  const cleanIp = ip?.trim().slice(0, 64) || null;
  const cleanUa = userAgent?.trim().slice(0, 256) || null;
  const sessionsCol = db.collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION);

  return ResultAsync.fromPromise(
    sessionsCol.insertOne({
      sid: signed.payload.sid,
      userId: signed.payload.userId,
      kind: signed.payload.kind,
      subject: signed.payload.subject,
      adminLevel: signed.payload.adminLevel,
      createdAtMs: signed.payload.iat,
      expiresAtMs: signed.payload.exp,
      revokedAtMs: null,
      lastSeenAtMs: signed.payload.iat,
      ...(cleanIp ? { ip: cleanIp } : {}),
      ...(cleanUa ? { userAgent: cleanUa } : {}),
    }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create desktop session",
        service: "mongodb",
        originalError: error,
      }),
  ).map(() => ({
    token: signed.token,
    user: adminUser,
  }));
}

/** Verifies the 6-digit OTP, creates a revocable `desktop_sessions` entry, and returns a signed bearer token. */
export function verifyDesktopOtp(
  db: Db,
  input: { userId: string; code: string },
  options: {
    tokenService: DesktopSessionTokenService;
    webmasterEmail?: string;
    otpSecret?: string;
    nowMs?: number;
    ip?: string;
    userAgent?: string;
  },
): ResultAsync<DesktopVerifyOtpResponse, ApiError> {
  const webmasterEmail = options.webmasterEmail?.trim() || DEFAULT_DESKTOP_WEBMASTER_EMAIL;
  const nowMs = options.nowMs ?? Date.now();
  const otpSecret = options.otpSecret?.trim() || EPHEMERAL_OTP_SECRET;
  const userId = input.userId.trim();
  const code = input.code.trim();

  return readDesktopOtpChallenge(db, userId)
    .andThen((challenge) =>
      validateAndConsumeChallenge({ db, userId, code, otpSecret, nowMs, challenge }),
    )
    .andThen(() => loadDesktopAccountForOtp(db, userId, webmasterEmail))
    .andThen((adminUser) => {
      if (!adminUser) {
        return errAsync(
          apiError({
            code: "UNAUTHORIZED",
            message: "Desktop account is no longer active",
            service: "desktop-auth",
          }),
        );
      }

      return issueDesktopSessionForUser({
        db,
        adminUser,
        tokenService: options.tokenService,
        nowMs,
        ip: options.ip,
        userAgent: options.userAgent,
      });
    });
}
