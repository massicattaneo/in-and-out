import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import {
  apiError,
  desktopUserSchema,
  formatDesktopSubject,
  resolveDesktopActorKind,
  type ApiError,
  type DesktopAdminLevel,
  type DesktopRequestOtpResponse,
  type DesktopUser,
  type DesktopVerifyOtpResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type {
  DesktopSessionPayload,
  DesktopSessionTokenService,
} from "../auth/desktopSessionToken.js";
import { buildDesktopAdminOtpEmailMessage, type AuthMailer } from "../auth/mailer.js";
import { fetchActiveWorkers } from "./workers.js";

export const DEFAULT_DESKTOP_WEBMASTER_EMAIL = "massi.cattaneo.it@gmail.com";
const DESKTOP_OTP_CHALLENGES_COLLECTION = "desktop_otp_challenges";
const DESKTOP_SESSIONS_COLLECTION = "desktop_sessions";
const DESKTOP_OTP_TTL_MS = 10 * 60 * 1000;
const DESKTOP_OTP_MAX_ATTEMPTS = 5;

function buildDesktopUserRecord(params: {
  id: string;
  name: string;
  adminLevel: DesktopAdminLevel;
  otp: string[];
}): DesktopUser {
  const kind = resolveDesktopActorKind(params.adminLevel);
  return {
    id: params.id,
    name: params.name,
    kind,
    subject: formatDesktopSubject(kind, params.id),
    permissions: { pages: [], centers: [] },
    adminLevel: params.adminLevel,
    otp: params.otp,
  };
}

/** Static center/admin accounts mirroring legacy `apps/server/src/app/serverInfo.ts`. */
export function buildStaticDesktopAdminUsers(
  webmasterEmail = DEFAULT_DESKTOP_WEBMASTER_EMAIL,
): DesktopUser[] {
  const cleanWebmaster = webmasterEmail.trim().toLowerCase() || DEFAULT_DESKTOP_WEBMASTER_EMAIL;
  const sharedAdmins = Array.from(new Set(["carmencitamr26@hotmail.com", cleanWebmaster]));

  return [
    buildDesktopUserRecord({
      id: "salitre",
      name: "Salitre",
      adminLevel: 0,
      otp: sharedAdmins,
    }),
    buildDesktopUserRecord({
      id: "buenaventura",
      name: "Buenaventura",
      adminLevel: 0,
      otp: sharedAdmins,
    }),
    buildDesktopUserRecord({
      id: "portanueva",
      name: "Puertanueva",
      adminLevel: 0,
      otp: sharedAdmins,
    }),
    buildDesktopUserRecord({
      id: "maxi",
      name: "Maxi",
      adminLevel: 2,
      otp: [cleanWebmaster],
    }),
    buildDesktopUserRecord({
      id: "carmen",
      name: "Carmen Mellado",
      adminLevel: 2,
      otp: sharedAdmins,
    }),
  ];
}

/**
 * Lists all selectable desktop accounts: static center/admin entries from legacy `serverInfo.ts`
 * concatenated with active non-deleted workers that have an email address.
 */
export async function listDesktopAdminUsers(
  db: Db,
  webmasterEmail = DEFAULT_DESKTOP_WEBMASTER_EMAIL,
): Promise<DesktopUser[]> {
  const staticUsers = buildStaticDesktopAdminUsers(webmasterEmail);
  const workers = await fetchActiveWorkers(db);

  const workerUsers: DesktopUser[] = [];
  for (const worker of workers) {
    const email = worker.email?.trim().toLowerCase() ?? "";
    if (!email) continue;
    const candidate = desktopUserSchema.safeParse(
      buildDesktopUserRecord({
        id: worker._id,
        name: worker.fullName.trim() || worker.label.trim(),
        adminLevel: 1,
        otp: [email],
      }),
    );
    if (candidate.success) {
      workerUsers.push(candidate.data);
    }
  }

  return [...staticUsers, ...workerUsers];
}

/** Resolves a single desktop account by its `id` (static slug or worker `_id`). */
export async function findDesktopAdminUserById(
  db: Db,
  userId: string,
  webmasterEmail = DEFAULT_DESKTOP_WEBMASTER_EMAIL,
): Promise<DesktopUser | null> {
  const trimmed = userId.trim();
  if (!trimmed) return null;
  const accounts = await listDesktopAdminUsers(db, webmasterEmail);
  return accounts.find((account) => account.id === trimmed) ?? null;
}

function hashDesktopOtp(userId: string, code: string, secret: string): string {
  return createHmac("sha256", secret).update(`desktop-otp:${userId}:${code}`).digest("hex");
}

function constantTimeHexEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

interface DesktopOtpChallengeDoc {
  userId: string;
  codeHash: string;
  attempts: number;
  expiresAtMs: number;
  createdAtMs: number;
}

export interface DesktopSessionDoc {
  sid: string;
  userId: string;
  kind: DesktopUser["kind"];
  subject: string;
  adminLevel: DesktopAdminLevel;
  createdAtMs: number;
  expiresAtMs: number;
  revokedAtMs: number | null;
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
  const otpSecret = options.otpSecret?.trim() || "in-and-out-desktop-otp";

  return ResultAsync.fromPromise(findDesktopAdminUserById(db, userId, webmasterEmail), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load desktop account",
      service: "mongodb",
      originalError: error,
    }),
  ).andThen((adminUser) => {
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

    return ResultAsync.fromPromise(
      db.collection(DESKTOP_OTP_CHALLENGES_COLLECTION).updateOne(
        { userId: adminUser.id },
        {
          $set: {
            userId: adminUser.id,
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
    ).andThen(() => {
      const to = options.isProduction ? adminUser.otp.join(", ") : webmasterEmail;
      if (!options.isProduction) {
        console.info(`[desktop-auth] OTP for ${adminUser.subject}: ${otp}`);
      }

      if (!options.mailer) {
        return okAsync({ sent: true as const, userId: adminUser.id });
      }

      return ResultAsync.fromPromise(
        options.mailer.sendEmail(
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
    });
  });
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
  },
): ResultAsync<DesktopVerifyOtpResponse, ApiError> {
  const webmasterEmail = options.webmasterEmail?.trim() || DEFAULT_DESKTOP_WEBMASTER_EMAIL;
  const nowMs = options.nowMs ?? Date.now();
  const otpSecret = options.otpSecret?.trim() || "in-and-out-desktop-otp";
  const userId = input.userId.trim();
  const code = input.code.trim();
  const challengesCol = db.collection<DesktopOtpChallengeDoc>(DESKTOP_OTP_CHALLENGES_COLLECTION);
  const sessionsCol = db.collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION);

  return ResultAsync.fromPromise(challengesCol.findOne({ userId }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to read OTP challenge",
      service: "mongodb",
      originalError: error,
    }),
  ).andThen((challenge) => {
    if (
      !challenge ||
      challenge.expiresAtMs < nowMs ||
      challenge.attempts >= DESKTOP_OTP_MAX_ATTEMPTS
    ) {
      return errAsync(
        apiError({
          code: "UNAUTHORIZED",
          message: "Invalid or expired OTP code",
          service: "desktop-auth",
        }),
      );
    }

    const expectedHash = hashDesktopOtp(userId, code, otpSecret);
    if (!constantTimeHexEquals(challenge.codeHash, expectedHash)) {
      const nextAttempts = challenge.attempts + 1;
      const updateOp: Promise<unknown> =
        nextAttempts >= DESKTOP_OTP_MAX_ATTEMPTS
          ? challengesCol.deleteOne({ userId })
          : challengesCol.updateOne({ userId }, { $set: { attempts: nextAttempts } });

      return ResultAsync.fromPromise(updateOp, (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update OTP attempts",
          service: "mongodb",
          originalError: error,
        }),
      ).andThen(() =>
        errAsync(
          apiError({
            code: "UNAUTHORIZED",
            message: "Invalid or expired OTP code",
            service: "desktop-auth",
          }),
        ),
      );
    }

    return ResultAsync.fromPromise(
      Promise.all([
        challengesCol.deleteOne({ userId }),
        findDesktopAdminUserById(db, userId, webmasterEmail),
      ]),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to complete OTP verification",
          service: "mongodb",
          originalError: error,
        }),
    ).andThen(([, adminUser]) => {
      if (!adminUser) {
        return errAsync(
          apiError({
            code: "UNAUTHORIZED",
            message: "Desktop account is no longer active",
            service: "desktop-auth",
          }),
        );
      }

      const signed = options.tokenService.signSession(
        {
          userId: adminUser.id,
          adminLevel: adminUser.adminLevel,
        },
        nowMs,
      );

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
    });
  });
}

/** Validates both the server-side session (`desktop_sessions`) and the live desktop account identity. */
export async function resolveActiveDesktopSessionUser(
  db: Db,
  session: DesktopSessionPayload,
  options: { webmasterEmail?: string; nowMs?: number } = {},
): Promise<DesktopUser | null> {
  const nowMs = options.nowMs ?? Date.now();
  const [sessionDoc, adminUser] = await Promise.all([
    db.collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION).findOne({ sid: session.sid }),
    findDesktopAdminUserById(db, session.userId, options.webmasterEmail),
  ]);

  if (!sessionDoc || !adminUser) return null;
  if (sessionDoc.revokedAtMs !== null) return null;
  if (sessionDoc.expiresAtMs < nowMs) return null;
  if (sessionDoc.subject !== session.subject || sessionDoc.userId !== session.userId) {
    return null;
  }
  if (adminUser.kind !== session.kind || adminUser.adminLevel !== session.adminLevel) {
    return null;
  }

  return adminUser;
}

/** Resolves effective center IDs accessible to a desktop user (scoping `center` accounts to their own center). */
export function resolveDesktopAllowedCenters(user: DesktopUser): string[] {
  if (user.permissions.centers.length > 0) {
    return [...user.permissions.centers];
  }
  if (user.kind === "center") {
    return [user.id];
  }
  return [];
}

/** Revokes a desktop session by its unique session ID (`sid`). */
export async function revokeDesktopSession(db: Db, sid: string, nowMs = Date.now()): Promise<void> {
  const trimmed = sid.trim();
  if (!trimmed) return;
  await db
    .collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION)
    .updateOne({ sid: trimmed }, { $set: { revokedAtMs: nowMs } });
}
