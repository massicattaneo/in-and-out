import { parseWafTrustProxyMode, type WafTrustProxyMode } from "@in-and-out/domain";
import { z } from "zod";
import type { FtpBackupConfig } from "../jobs/mongoFtpBackup.js";
import type { BrevoConfig } from "../repositories/adminNewsletters.js";

const evenNodeAppConfigSchema = z.object({
  mongo: z
    .object({
      user: z.string().min(1),
      hostString: z.string().min(1),
    })
    .optional(),
});

export interface ImapMailboxConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

export type InvoiceAiProvider = "gemini" | "ollama";

export interface AiChatEnvConfig {
  enabled: boolean;
  provider: InvoiceAiProvider;
  geminiApiKey?: string;
  geminiModel: string;
  ollamaBaseUrl?: string;
  ollamaModel: string;
}

export interface EmailInvoicesEnvConfig {
  facturas?: ImapMailboxConfig;
  info?: ImapMailboxConfig;
  aiFallbackEnabled: boolean;
  aiProvider: InvoiceAiProvider;
  geminiApiKey?: string;
  geminiModel: string;
  ollamaBaseUrl?: string;
  ollamaModel: string;
  ollamaStructuringModel?: string;
}

export interface ServerEnv {
  port: number;
  mongoUri: string;
  mongoDbName?: string;
  corsOrigins: string[];
  webOrigin: string;
  authSecret?: string;
  authBaseUrl: string;
  googleClientId?: string;
  googleClientSecret?: string;
  appleClientId?: string;
  appleClientSecret?: string;
  facebookClientId?: string;
  facebookClientSecret?: string;
  smtpHost?: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom: string;
  careersEmail: string;
  webmasterEmail: string;
  sabadellApiKey?: string;
  sabadellTerminal?: number;
  sabadellJetId?: string;
  sabadellMerchantCode?: string;
  sabadellPassword?: string;
  sabadellTestMode: boolean;
  sabadellForceNonSecure: boolean;
  wafEnabled: boolean;
  wafTrustProxy: WafTrustProxyMode;
  wafAllowlistIps: string[];
  wafBlocklistIps: string[];
  cronEnabled: boolean;
  bookingReminderHour: number;
  bookingReminderMinute: number;
  bookingReminderDevAllowlist: string[];
  workerHoursIntervalMinutes: number;
  sabadellReconcileIntervalMinutes: number;
  clientStatsHour: number;
  clientStatsMinute: number;
  mongoBackupHour: number;
  mongoBackupMinute: number;
  sessionCleanupHour: number;
  sessionCleanupMinute: number;
  sessionCleanupRetentionDays: number;
  newsletterCronHour: number;
  newsletterCronMinute: number;
  newsletterDailyLimit: number;
  brevo?: BrevoConfig;
  ftpBackup?: FtpBackupConfig;
  emailInvoices: EmailInvoicesEnvConfig;
  aiChat: AiChatEnvConfig;
}

/** Builds a MongoDB connection URI from EvenNode's APP_CONFIG JSON and password. */
export function buildEvenNodeMongoUri(appConfigJson: string, password = ""): string | undefined {
  const parsed = evenNodeAppConfigSchema.parse(JSON.parse(appConfigJson));
  if (!parsed.mongo) return undefined;
  return `mongodb://${encodeURIComponent(parsed.mongo.user)}:${encodeURIComponent(password)}@${parsed.mongo.hostString}`;
}

export function resolveMongoUri(env: NodeJS.ProcessEnv = process.env): string {
  if (env.APP_CONFIG) {
    const uri = buildEvenNodeMongoUri(env.APP_CONFIG, env.MONGO_PASSWORD ?? "");
    if (uri) return uri;
  }

  return env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/in_and_out";
}

function parseCsvList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function optionalEnv(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function loadImapMailbox(
  env: NodeJS.ProcessEnv,
  prefix: "IMAP_FACTURAS" | "IMAP_INFO",
): ImapMailboxConfig | undefined {
  const user = optionalEnv(env[`${prefix}_USER`]);
  const pass = optionalEnv(env[`${prefix}_PASS`]);
  if (!user || !pass) return undefined;
  const host = optionalEnv(env[`${prefix}_HOST`]) ?? "imap.dondominio.com";
  const rawPort = Number(env[`${prefix}_PORT`] ?? "993");
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 993;
  const secure = env[`${prefix}_SECURE`] !== "false" && port !== 143;
  return { host, port, secure, user, pass };
}

export function loadServerEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  const port = Number(env.PORT ?? "4000");
  const smtpPort = Number(env.SMTP_PORT ?? "587");
  const corsOrigins = (
    env.CORS_ORIGINS ??
    "http://localhost:3000,http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176,http://localhost:5177"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port: Number.isFinite(port) && port > 0 ? port : 4000,
    mongoUri: resolveMongoUri(env),
    mongoDbName: optionalEnv(env.MONGODB_DB_NAME),
    corsOrigins,
    webOrigin: optionalEnv(env.WEB_ORIGIN) ?? corsOrigins[0] ?? "http://localhost:3000",
    authSecret: optionalEnv(env.BETTER_AUTH_SECRET),
    authBaseUrl:
      optionalEnv(env.BETTER_AUTH_URL) ?? `http://localhost:${Number.isFinite(port) ? port : 4000}`,
    googleClientId: optionalEnv(env.GOOGLE_CLIENT_ID),
    googleClientSecret: optionalEnv(env.GOOGLE_CLIENT_SECRET),
    appleClientId: optionalEnv(env.APPLE_CLIENT_ID),
    appleClientSecret: optionalEnv(env.APPLE_CLIENT_SECRET),
    facebookClientId: optionalEnv(env.FACEBOOK_CLIENT_ID),
    facebookClientSecret: optionalEnv(env.FACEBOOK_CLIENT_SECRET),
    smtpHost: optionalEnv(env.SMTP_HOST),
    smtpPort: Number.isFinite(smtpPort) && smtpPort > 0 ? smtpPort : 587,
    smtpSecure: env.SMTP_SECURE === "true" || smtpPort === 465,
    smtpUser: optionalEnv(env.SMTP_USER),
    smtpPass: optionalEnv(env.SMTP_PASS),
    smtpFrom: optionalEnv(env.SMTP_FROM) ?? "In&Out Belleza <no-reply@inandoutbelleza.es>",
    careersEmail: optionalEnv(env.CAREERS_EMAIL) ?? "info@inandoutbelleza.es",
    webmasterEmail: optionalEnv(env.WEBMASTER_EMAIL) ?? "massi.cattaneo.it@gmail.com",
    sabadellApiKey: optionalEnv(env.SABADELL_API_KEY),
    sabadellTerminal: (() => {
      const raw = optionalEnv(env.SABADELL_TERMINAL);
      if (!raw) return undefined;
      const parsed = Number(raw);
      return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
    })(),
    sabadellJetId: optionalEnv(env.SABADELL_JET_ID),
    sabadellMerchantCode: optionalEnv(env.SABADELL_MERCHANT_CODE),
    sabadellPassword: optionalEnv(env.SABADELL_PASSWORD),
    sabadellTestMode: env.SABADELL_TEST_MODE === "true" || env.NODE_ENV !== "production",
    sabadellForceNonSecure: env.SABADELL_FORCE_NON_SECURE === "true",
    wafEnabled: env.WAF_ENABLED !== "false",
    wafTrustProxy: parseWafTrustProxyMode(env.WAF_TRUST_PROXY),
    wafAllowlistIps: parseCsvList(env.WAF_ALLOWLIST_IPS),
    wafBlocklistIps: parseCsvList(env.WAF_BLOCKLIST_IPS),
    cronEnabled:
      env.CRON_ENABLED === "true" ||
      (env.CRON_ENABLED !== "false" && env.NODE_ENV === "production"),
    bookingReminderHour: (() => {
      const parsed = Number(env.BOOKING_REMINDER_HOUR ?? "18");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : 18;
    })(),
    bookingReminderMinute: (() => {
      const parsed = Number(env.BOOKING_REMINDER_MINUTE ?? "0");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 59 ? parsed : 0;
    })(),
    bookingReminderDevAllowlist: parseCsvList(env.BOOKING_REMINDER_DEV_ALLOWLIST).map((e) =>
      e.toLowerCase(),
    ),
    workerHoursIntervalMinutes: (() => {
      const parsed = Number(env.WORKER_HOURS_INTERVAL_MINUTES ?? "30");
      return Number.isInteger(parsed) && parsed >= 1 && parsed <= 1440 ? parsed : 30;
    })(),
    sabadellReconcileIntervalMinutes: (() => {
      const parsed = Number(env.SABADELL_RECONCILE_INTERVAL_MINUTES ?? "15");
      return Number.isInteger(parsed) && parsed >= 1 && parsed <= 1440 ? parsed : 15;
    })(),
    clientStatsHour: (() => {
      const parsed = Number(env.CLIENT_STATS_HOUR ?? "22");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : 22;
    })(),
    clientStatsMinute: (() => {
      const parsed = Number(env.CLIENT_STATS_MINUTE ?? "0");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 59 ? parsed : 0;
    })(),
    mongoBackupHour: (() => {
      const parsed = Number(env.MONGO_BACKUP_HOUR ?? "2");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : 2;
    })(),
    mongoBackupMinute: (() => {
      const parsed = Number(env.MONGO_BACKUP_MINUTE ?? "0");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 59 ? parsed : 0;
    })(),
    sessionCleanupHour: (() => {
      const parsed = Number(env.SESSION_CLEANUP_HOUR ?? "3");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : 3;
    })(),
    sessionCleanupMinute: (() => {
      const parsed = Number(env.SESSION_CLEANUP_MINUTE ?? "0");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 59 ? parsed : 0;
    })(),
    sessionCleanupRetentionDays: (() => {
      const parsed = Number(env.SESSION_CLEANUP_RETENTION_DAYS ?? "365");
      return Number.isInteger(parsed) && parsed >= 1 ? parsed : 365;
    })(),
    newsletterCronHour: (() => {
      const parsed = Number(env.NEWSLETTER_CRON_HOUR ?? "8");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : 8;
    })(),
    newsletterCronMinute: (() => {
      const parsed = Number(env.NEWSLETTER_CRON_MINUTE ?? "0");
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 59 ? parsed : 0;
    })(),
    newsletterDailyLimit: (() => {
      const parsed = Number(env.NEWSLETTER_DAILY_LIMIT ?? "285");
      return Number.isInteger(parsed) && parsed >= 1 && parsed <= 10_000 ? parsed : 285;
    })(),
    brevo: (() => {
      const apiKey = optionalEnv(env.BREVO_API_KEY);
      if (!apiKey) return undefined;
      return {
        apiKey,
        senderEmail: optionalEnv(env.BREVO_SENDER_EMAIL) ?? "no-reply@inandoutbelleza.es",
        senderName: optionalEnv(env.BREVO_SENDER_NAME) ?? "In&Out Belleza",
      };
    })(),
    ftpBackup: (() => {
      const host = optionalEnv(env.FTP_HOST);
      const user = optionalEnv(env.FTP_USER);
      const password = optionalEnv(env.FTP_PASS);
      if (!host || !user || !password) return undefined;
      const rawPort = Number(env.FTP_PORT ?? "21");
      const port = Number.isInteger(rawPort) && rawPort > 0 ? rawPort : 21;
      const rawSecure = optionalEnv(env.FTP_SECURE)?.toLowerCase();
      const secure: boolean | "implicit" =
        rawSecure === "implicit" ? "implicit" : rawSecure === "true";
      const rawRetention = Number(env.FTP_BACKUP_RETENTION_DAYS ?? "14");
      const retentionDays = Number.isInteger(rawRetention) && rawRetention >= 1 ? rawRetention : 14;
      const rawMonthly = Number(env.FTP_BACKUP_MONTHLY_RETENTION ?? "6");
      const monthlyRetentionMonths =
        Number.isInteger(rawMonthly) && rawMonthly >= 0 ? rawMonthly : 6;
      return {
        host,
        port,
        user,
        password,
        secure,
        remoteDir: optionalEnv(env.FTP_BACKUP_DIR) ?? "mongo-backup",
        retentionDays,
        monthlyRetentionMonths,
      };
    })(),
    emailInvoices: (() => {
      const explicitProvider = optionalEnv(env.INVOICE_AI_PROVIDER)?.toLowerCase();
      const ollamaBaseUrl =
        optionalEnv(env.OLLAMA_BASE_URL) ??
        (explicitProvider === "ollama" ? "http://127.0.0.1:11434" : undefined);
      const aiProvider: InvoiceAiProvider =
        explicitProvider === "ollama" || (!explicitProvider && Boolean(ollamaBaseUrl))
          ? "ollama"
          : "gemini";
      return {
        facturas: loadImapMailbox(env, "IMAP_FACTURAS"),
        info: loadImapMailbox(env, "IMAP_INFO"),
        aiFallbackEnabled: env.INVOICE_AI_FALLBACK_ENABLED === "true",
        aiProvider,
        geminiApiKey: optionalEnv(env.GEMINI_API_KEY),
        geminiModel: optionalEnv(env.GEMINI_MODEL) ?? "gemini-3.5-flash-lite",
        ollamaBaseUrl,
        ollamaModel: optionalEnv(env.OLLAMA_MODEL) ?? "qwen2.5:7b",
        ollamaStructuringModel: optionalEnv(env.OLLAMA_STRUCTURING_MODEL),
      };
    })(),
    aiChat: (() => {
      const explicitProvider = (
        optionalEnv(env.AI_CHAT_PROVIDER) ?? optionalEnv(env.INVOICE_AI_PROVIDER)
      )?.toLowerCase();
      const ollamaBaseUrl =
        optionalEnv(env.OLLAMA_BASE_URL) ??
        (explicitProvider === "ollama" ? "http://127.0.0.1:11434" : undefined);
      const provider: InvoiceAiProvider =
        explicitProvider === "ollama" || (!explicitProvider && Boolean(ollamaBaseUrl))
          ? "ollama"
          : "gemini";
      const geminiApiKey = optionalEnv(env.GEMINI_API_KEY);
      const hasCredentials = provider === "ollama" ? Boolean(ollamaBaseUrl) : Boolean(geminiApiKey);
      const enabled = env.AI_CHAT_ENABLED === "false" ? false : hasCredentials;
      return {
        enabled,
        provider,
        geminiApiKey,
        geminiModel:
          optionalEnv(env.AI_CHAT_GEMINI_MODEL) ??
          optionalEnv(env.GEMINI_MODEL) ??
          "gemini-3.5-flash-lite",
        ollamaBaseUrl,
        ollamaModel:
          optionalEnv(env.AI_CHAT_OLLAMA_MODEL) ?? optionalEnv(env.OLLAMA_MODEL) ?? "qwen2.5:7b",
      };
    })(),
  };
}
