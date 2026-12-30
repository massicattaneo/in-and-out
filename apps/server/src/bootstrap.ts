import { getPinoLogger } from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db, MongoClient } from "mongodb";
import { createApp } from "./app.js";
import { createAuth, type AuthInstance, resolveAuthProviders } from "./auth/auth.js";
import { createAuthMailer, type AuthMailer } from "./auth/mailer.js";
import { loadServerEnv, type ServerEnv } from "./config/env.js";
import { connectMongo } from "./db/mongo.js";
import { runBookingReminders } from "./jobs/bookingReminders.js";
import { updateDailyClientStats } from "./jobs/clientStats.js";
import {
  createDailyMadridScheduler,
  type DailyMadridScheduler,
  type JobLogger,
  type ScheduledMadridJob,
} from "./jobs/dailyScheduler.js";
import { runEmailBounceCheck } from "./jobs/emailBounceCheck.js";
import { runMongoFtpBackup } from "./jobs/mongoFtpBackup.js";
import { ensureNewsletterCampaignIndexes, processNewsletterQueue } from "./jobs/newsletterQueue.js";
import {
  ensureSabadellReconciliationIndexes,
  reconcileSabadellPayments,
} from "./jobs/sabadellReconciliation.js";
import { cleanExpiredSessions, ensureSessionIndexes } from "./jobs/sessionCleanup.js";
import { ensureWorktimeIndexes, syncCompletedWorkerHours } from "./jobs/workerHours.js";
import { createNewsletterTokenService, type NewsletterTokenService } from "./newsletter/tokens.js";
import { createSabadellClient, type SabadellClient } from "./payments/sabadell.js";
import {
  createOrderReceiptTokenService,
  type OrderReceiptTokenService,
} from "./pdf/orderReceiptToken.js";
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

interface OAuthClientCredentials {
  clientId: string;
  clientSecret: string;
}

interface OAuthProviderCredentials {
  google?: OAuthClientCredentials;
  apple?: OAuthClientCredentials;
  facebook?: OAuthClientCredentials;
}

interface ServerServices {
  auth: AuthInstance;
  mailer: AuthMailer;
  invoiceRequestMailer?: AuthMailer;
  oauth: OAuthProviderCredentials;
  sabadell: SabadellClient;
  orderReceiptTokens: OrderReceiptTokenService;
  newsletterTokens: NewsletterTokenService;
}

interface SchedulerDependencies {
  db: Db;
  env: ServerEnv;
  mailer: AuthMailer;
  sabadell: SabadellClient;
  orderReceiptTokens: OrderReceiptTokenService;
  newsletterTokens: NewsletterTokenService;
  logger: JobLogger;
  isProduction: boolean;
}

function resolveServerEnv(options: BootstrapServerOptions): ServerEnv {
  const loaded = loadServerEnv();
  const port = options.portOverride ?? loaded.port;
  const corsOrigins = Array.from(
    new Set([...loaded.corsOrigins, ...(options.extraCorsOrigins ?? [])]),
  );
  return {
    ...loaded,
    port,
    corsOrigins,
    wafEnabled: options.wafEnabled ?? loaded.wafEnabled,
    cronEnabled: options.cronEnabled ?? loaded.cronEnabled,
  };
}

function ensureStartupIndexes(db: Db, isProduction: boolean): void {
  const indexTasks: Array<[string, () => Promise<unknown>]> = [
    ["bookings-logs", () => ensureDesktopBookingsIndexes(db)],
    ["worktime", () => ensureWorktimeIndexes(db)],
    ["orders reconciliation", () => ensureSabadellReconciliationIndexes(db)],
    ["session", () => ensureSessionIndexes(db)],
    ["newsletter campaign", () => ensureNewsletterCampaignIndexes(db)],
    ["gallery_photos", () => ensureGalleryPhotoIndexes(db)],
  ];
  // Best-effort and non-blocking: startup must not wait for (or fail on) index builds.
  for (const [label, ensureIndex] of indexTasks) {
    void ensureIndex().catch((error: unknown) => {
      if (!isProduction) {
        console.warn(`Failed to ensure ${label} indexes:`, error);
      }
    });
  }
}

function toOAuthCredentials(
  clientId: string | undefined,
  clientSecret: string | undefined,
): OAuthClientCredentials | undefined {
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

function resolveOAuthCredentials(env: ServerEnv): OAuthProviderCredentials {
  return {
    google: toOAuthCredentials(env.googleClientId, env.googleClientSecret),
    apple: toOAuthCredentials(env.appleClientId, env.appleClientSecret),
    facebook: toOAuthCredentials(env.facebookClientId, env.facebookClientSecret),
  };
}

function createInvoiceRequestMailer(env: ServerEnv): AuthMailer | undefined {
  const info = env.emailInvoices.info;
  if (!info?.user || !info.pass) return undefined;
  const derivedSmtpHost = info.host.replace(/^imap\./i, "smtp.");
  return createAuthMailer({
    host: env.smtpHost ?? derivedSmtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    user: info.user,
    pass: info.pass,
    from: `In&Out Belleza - Facturación <${info.user}>`,
    devRedirectTo: env.smtpDevRedirectTo,
  });
}

function createServerServices(db: Db, env: ServerEnv): ServerServices {
  const mailer = createAuthMailer({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    user: env.smtpUser,
    pass: env.smtpPass,
    from: env.smtpFrom,
    devRedirectTo: env.smtpDevRedirectTo,
  });
  const invoiceRequestMailer = createInvoiceRequestMailer(env);
  const oauth = resolveOAuthCredentials(env);
  const trustedOrigins = Array.from(new Set([...env.corsOrigins, env.webOrigin, env.authBaseUrl]));
  const auth = createAuth({
    db,
    baseURL: env.authBaseUrl,
    secret: env.authSecret,
    trustedOrigins,
    google: oauth.google,
    apple: oauth.apple,
    facebook: oauth.facebook,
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
  return {
    auth,
    mailer,
    invoiceRequestMailer,
    oauth,
    sabadell,
    orderReceiptTokens: createOrderReceiptTokenService(env.authSecret),
    newsletterTokens: createNewsletterTokenService(env.authSecret),
  };
}

function buildBookingAndPaymentJobs(deps: SchedulerDependencies): ScheduledMadridJob[] {
  const { db, env, mailer, sabadell, orderReceiptTokens, logger, isProduction } = deps;
  return [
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
          logger,
          devAllowlistEmails: isProduction ? undefined : env.bookingReminderDevAllowlist,
        }),
    },
    {
      kind: "daily",
      name: "email-bounce-check",
      hour: env.emailBounceCheckHour,
      minute: env.emailBounceCheckMinute,
      run: () => runEmailBounceCheck({ db, infoMailbox: env.emailInvoices.info, logger }),
    },
    {
      kind: "interval",
      name: "worker-hours",
      intervalMinutes: env.workerHoursIntervalMinutes,
      run: () => syncCompletedWorkerHours({ db, logger }),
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
          logger,
        }),
    },
  ];
}

function buildMaintenanceAndNewsletterJobs(deps: SchedulerDependencies): ScheduledMadridJob[] {
  const { db, env, mailer, newsletterTokens, logger } = deps;
  return [
    {
      kind: "daily",
      name: "client-stats",
      hour: env.clientStatsHour,
      minute: env.clientStatsMinute,
      run: () => updateDailyClientStats({ db, logger }),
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
          logger,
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
          logger,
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
          logger,
        }),
    },
  ];
}

function createConfiguredScheduler(
  deps: Omit<SchedulerDependencies, "logger">,
): DailyMadridScheduler {
  const logger = getPinoLogger({ prettier: true, isProduction: deps.isProduction });
  const fullDeps: SchedulerDependencies = { ...deps, logger };
  const jobs: ScheduledMadridJob[] = [
    ...buildBookingAndPaymentJobs(fullDeps),
    ...buildMaintenanceAndNewsletterJobs(fullDeps),
  ];
  return createDailyMadridScheduler(jobs, { logger });
}

/** Connects to MongoDB, configures Better Auth, Mailer, WAF, and returns a ready Hono API app. */
export async function createConfiguredServer(
  options: BootstrapServerOptions = {},
): Promise<BootstrappedServer> {
  const env = resolveServerEnv(options);
  const isProduction = process.env.NODE_ENV === "production";
  const { client, db } = await connectMongo(env.mongoUri, env.mongoDbName);
  ensureStartupIndexes(db, isProduction);

  const services = createServerServices(db, env);
  const app = createApp({
    auth: services.auth,
    authProviders: resolveAuthProviders(services.oauth),
    db,
    mailer: services.mailer,
    invoiceRequestMailer: services.invoiceRequestMailer,
    sabadell: services.sabadell,
    newsletterTokens: services.newsletterTokens,
    orderReceiptTokens: services.orderReceiptTokens,
    authSecret: env.authSecret,
    careersEmail: env.careersEmail,
    webmasterEmail: env.webmasterEmail,
    isProduction,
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

  const scheduler = createConfiguredScheduler({
    db,
    env,
    mailer: services.mailer,
    sabadell: services.sabadell,
    orderReceiptTokens: services.orderReceiptTokens,
    newsletterTokens: services.newsletterTokens,
    isProduction,
  });

  if (env.cronEnabled) {
    scheduler.start();
  }

  return { app, auth: services.auth, client, db, env, stopSchedulers: () => scheduler.stop() };
}
