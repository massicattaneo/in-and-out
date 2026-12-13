import { getPinoLogger } from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db, MongoClient } from "mongodb";
import { createApp } from "./app.js";
import { createAuth, type AuthInstance, resolveAuthProviders } from "./auth/auth.js";
import { createAuthMailer } from "./auth/mailer.js";
import { loadServerEnv, type ServerEnv } from "./config/env.js";
import { connectMongo } from "./db/mongo.js";
import { runBookingReminders } from "./jobs/bookingReminders.js";
import { updateDailyClientStats } from "./jobs/clientStats.js";
import { createDailyMadridScheduler } from "./jobs/dailyScheduler.js";
import { runMongoFtpBackup } from "./jobs/mongoFtpBackup.js";
import {
  ensureNewsletterCampaignIndexes,
  processNewsletterQueue,
} from "./jobs/newsletterQueue.js";
import {
  ensureSabadellReconciliationIndexes,
  reconcileSabadellPayments,
} from "./jobs/sabadellReconciliation.js";
import { cleanExpiredSessions, ensureSessionIndexes } from "./jobs/sessionCleanup.js";
import { ensureWorktimeIndexes, syncCompletedWorkerHours } from "./jobs/workerHours.js";
import { createNewsletterTokenService } from "./newsletter/tokens.js";
import { createSabadellClient } from "./payments/sabadell.js";
import { createOrderReceiptTokenService } from "./pdf/orderReceiptToken.js";
import { ensureDesktopBookingsIndexes } from "./repositories/desktopBookings.js";
import { ensureGalleryPhotoIndexes } from "./repositories/galleryPhotos.js";

export interface BootstrapServerOptions {
  portOverride?: number;
  extraCorsOrigins?: string[];
  wafEnabled?: boolean;
  cronEnabled?: boolean;
}

export interface BootstrappedServer {
  app: Hono;
  auth: AuthInstance;
  client: MongoClient;
  db: Db;
  env: ServerEnv;
  stopSchedulers: () => void;
}

/** Connects to MongoDB, configures Better Auth, Mailer, WAF, and returns a ready Hono API app. */
export async function createConfiguredServer(
  options: BootstrapServerOptions = {},
): Promise<BootstrappedServer> {
  const loaded = loadServerEnv();
  const port = options.portOverride ?? loaded.port;
  const corsOrigins = Array.from(
    new Set([...loaded.corsOrigins, ...(options.extraCorsOrigins ?? [])]),
  );
  const env: ServerEnv = {
    ...loaded,
    port,
    corsOrigins,
    wafEnabled: options.wafEnabled ?? loaded.wafEnabled,
    cronEnabled: options.cronEnabled ?? loaded.cronEnabled,
  };

  const { client, db } = await connectMongo(env.mongoUri, env.mongoDbName);
  // Best-effort and non-blocking: startup must not wait for (or fail on) index builds.
  void ensureDesktopBookingsIndexes(db).catch((error: unknown) => {
    console.warn("Failed to ensure bookings-logs indexes:", error);
  });
  void ensureWorktimeIndexes(db).catch((error: unknown) => {
    console.warn("Failed to ensure worktime indexes:", error);
  });
  void ensureSabadellReconciliationIndexes(db).catch((error: unknown) => {
    console.warn("Failed to ensure orders reconciliation indexes:", error);
  });
  void ensureSessionIndexes(db).catch((error: unknown) => {
    console.warn("Failed to ensure session indexes:", error);
  });
  void ensureNewsletterCampaignIndexes(db).catch((error: unknown) => {
    console.warn("Failed to ensure newsletter campaign indexes:", error);
  });
  void ensureGalleryPhotoIndexes(db).catch((error: unknown) => {
    console.warn("Failed to ensure gallery_photos indexes:", error);
  });
  const mailer = createAuthMailer({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    user: env.smtpUser,
    pass: env.smtpPass,
    from: env.smtpFrom,
  });
  const google =
    env.googleClientId && env.googleClientSecret
      ? { clientId: env.googleClientId, clientSecret: env.googleClientSecret }
      : undefined;
  const apple =
    env.appleClientId && env.appleClientSecret
      ? { clientId: env.appleClientId, clientSecret: env.appleClientSecret }
      : undefined;
  const facebook =
    env.facebookClientId && env.facebookClientSecret
      ? { clientId: env.facebookClientId, clientSecret: env.facebookClientSecret }
      : undefined;
  const trustedOrigins = Array.from(new Set([...env.corsOrigins, env.webOrigin, env.authBaseUrl]));

  const auth = createAuth({
    db,
    baseURL: env.authBaseUrl,
    secret: env.authSecret,
    trustedOrigins,
    google,
    apple,
    facebook,
    mailer,
  });

  const sabadell = createSabadellClient({
    apiKey: env.sabadellApiKey,
    terminal: env.sabadellTerminal,
    jetId: env.sabadellJetId,
    merchantCode: env.sabadellMerchantCode,
    password: env.sabadellPassword,
    testMode: env.sabadellTestMode,
    forceNonSecure: env.sabadellForceNonSecure,
    tokenSecret: env.authSecret,
  });

  const orderReceiptTokens = createOrderReceiptTokenService(env.authSecret);
  const newsletterTokens = createNewsletterTokenService(env.authSecret);

  const app = createApp({
    auth,
    authProviders: resolveAuthProviders({ google, apple, facebook }),
    db,
    mailer,
    sabadell,
    newsletterTokens,
    orderReceiptTokens,
    authSecret: env.authSecret,
    careersEmail: env.careersEmail,
    webmasterEmail: env.webmasterEmail,
    isProduction: process.env.NODE_ENV === "production",
    corsOrigins: env.corsOrigins,
    webOrigin: env.webOrigin,
    apiOrigin: env.authBaseUrl,
    waf: {
      enabled: env.wafEnabled,
      trustProxy: env.wafTrustProxy,
      allowlistIps: env.wafAllowlistIps,
      blocklistIps: env.wafBlocklistIps,
    },
    emailInvoices: env.emailInvoices,
    aiChat: env.aiChat,
    brevo: env.brevo,
    newsletterDailyLimit: env.newsletterDailyLimit,
    ftpBackup: env.ftpBackup,
  });

  const schedulerLogger = getPinoLogger({ prettier: true });
  const isProduction = process.env.NODE_ENV === "production";
  const scheduler = createDailyMadridScheduler(
    [
      {
        kind: "daily",
        name: "booking-reminders",
        hour: env.bookingReminderHour,
        minute: env.bookingReminderMinute,
        run: () =>
          runBookingReminders({
            db,
            mailer,
            webOrigin: env.webOrigin,
            logger: schedulerLogger,
            devAllowlistEmails: isProduction ? undefined : env.bookingReminderDevAllowlist,
          }),
      },
      {
        kind: "interval",
        name: "worker-hours",
        intervalMinutes: env.workerHoursIntervalMinutes,
        run: () =>
          syncCompletedWorkerHours({
            db,
            logger: schedulerLogger,
          }),
      },
      {
        kind: "interval",
        name: "sabadell-reconciliation",
        intervalMinutes: env.sabadellReconcileIntervalMinutes,
        run: () =>
          reconcileSabadellPayments({
            db,
            sabadell,
            mailer,
            orderReceiptTokens,
            webOrigin: env.webOrigin,
            apiOrigin: env.authBaseUrl,
            webmasterEmail: env.webmasterEmail,
            logger: schedulerLogger,
          }),
      },
      {
        kind: "daily",
        name: "client-stats",
        hour: env.clientStatsHour,
        minute: env.clientStatsMinute,
        run: () =>
          updateDailyClientStats({
            db,
            logger: schedulerLogger,
          }),
      },
      {
        kind: "daily",
        name: "mongo-ftp-backup",
        hour: env.mongoBackupHour,
        minute: env.mongoBackupMinute,
        run: () =>
          runMongoFtpBackup({
            db,
            ftp: env.ftpBackup,
            mailer,
            webmasterEmail: env.webmasterEmail,
            logger: schedulerLogger,
          }),
      },
      {
        kind: "daily",
        name: "session-cleanup",
        hour: env.sessionCleanupHour,
        minute: env.sessionCleanupMinute,
        run: () =>
          cleanExpiredSessions({
            db,
            retentionDays: env.sessionCleanupRetentionDays,
            logger: schedulerLogger,
          }),
      },
      {
        kind: "daily",
        name: "newsletter-queue",
        hour: env.newsletterCronHour,
        minute: env.newsletterCronMinute,
        run: () =>
          processNewsletterQueue({
            db,
            mailer,
            brevo: env.brevo,
            newsletterTokens,
            webOrigin: env.webOrigin,
            apiOrigin: env.authBaseUrl,
            dailyLimit: env.newsletterDailyLimit,
            logger: schedulerLogger,
          }),
      },
    ],
    { logger: schedulerLogger },
  );

  if (env.cronEnabled) {
    scheduler.start();
  }

  return { app, auth, client, db, env, stopSchedulers: () => scheduler.stop() };
}
