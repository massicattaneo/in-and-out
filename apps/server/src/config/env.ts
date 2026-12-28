import { parseWafTrustProxyMode, type WafTrustProxyMode } from "@in-and-out/domain";
import { z } from "zod";
import type { FtpBackupConfig } from "../jobs/mongoFtpBackup.js";
import type { BrevoConfig } from "../repositories/adminNewsletters.js";

const DEFAULT_CORS_ORIGINS =
  "http://localhost:3000,http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176,http://localhost:5177";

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
  emailBounceCheckHour: number;
  emailBounceCheckMinute: number;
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

function firstOptionalEnv(...values: (string | undefined)[]): string | undefined {
  for (const value of values) {
    const trimmed = optionalEnv(value);
    if (trimmed) return trimmed;
  }
  return undefined;
}

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max = Number.POSITIVE_INFINITY,
): number {
  const parsed = Number(raw ?? String(fallback));
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

function parseOptionalPositiveInt(value: string | undefined): number | undefined {
  const raw = optionalEnv(value);
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function parseFtpSecureMode(value: string | undefined): boolean | "implicit" {
  const normalized = optionalEnv(value)?.toLowerCase();
  return normalized === "implicit" ? "implicit" : normalized === "true";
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

function resolveAiProviderEndpoint(
  env: NodeJS.ProcessEnv,
  explicitProvider: string | undefined,
): { provider: InvoiceAiProvider; ollamaBaseUrl?: string } {
  const ollamaBaseUrl =
    optionalEnv(env.OLLAMA_BASE_URL) ??
    (explicitProvider === "ollama" ? "http://127.0.0.1:11434" : undefined);
  const provider: InvoiceAiProvider =
    explicitProvider === "ollama" || (!explicitProvider && Boolean(ollamaBaseUrl))
      ? "ollama"
      : "gemini";
  return { provider, ollamaBaseUrl };
}

function loadHttpAndAuthEnv(env: NodeJS.ProcessEnv) {
  const rawPort = Number(env.PORT ?? "4000");
  const corsOrigins = parseCsvList(env.CORS_ORIGINS ?? DEFAULT_CORS_ORIGINS);

  return {
    port: Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 4000,
    mongoUri: resolveMongoUri(env),
    mongoDbName: optionalEnv(env.MONGODB_DB_NAME),
    corsOrigins,
    webOrigin: optionalEnv(env.WEB_ORIGIN) ?? corsOrigins[0] ?? "http://localhost:3000",
    authSecret: optionalEnv(env.BETTER_AUTH_SECRET),
    authBaseUrl:
      optionalEnv(env.BETTER_AUTH_URL) ??
      `http://localhost:${Number.isFinite(rawPort) ? rawPort : 4000}`,
    googleClientId: optionalEnv(env.GOOGLE_CLIENT_ID),
    googleClientSecret: optionalEnv(env.GOOGLE_CLIENT_SECRET),
    appleClientId: optionalEnv(env.APPLE_CLIENT_ID),
    appleClientSecret: optionalEnv(env.APPLE_CLIENT_SECRET),
    facebookClientId: optionalEnv(env.FACEBOOK_CLIENT_ID),
    facebookClientSecret: optionalEnv(env.FACEBOOK_CLIENT_SECRET),
  };
}

function loadSmtpAndContactEnv(env: NodeJS.ProcessEnv) {
  const rawSmtpPort = Number(env.SMTP_PORT ?? "587");

  return {
    smtpHost: optionalEnv(env.SMTP_HOST),
    smtpPort: Number.isFinite(rawSmtpPort) && rawSmtpPort > 0 ? rawSmtpPort : 587,
    smtpSecure: env.SMTP_SECURE === "true" || rawSmtpPort === 465,
    smtpUser: optionalEnv(env.SMTP_USER),
    smtpPass: optionalEnv(env.SMTP_PASS),
    smtpFrom: optionalEnv(env.SMTP_FROM) ?? "In&Out Belleza <no-reply@inandoutbelleza.es>",
    careersEmail: optionalEnv(env.CAREERS_EMAIL) ?? "info@inandoutbelleza.es",
    webmasterEmail: optionalEnv(env.WEBMASTER_EMAIL) ?? "massi.cattaneo.it@gmail.com",
  };
}

function loadSabadellAndWafEnv(env: NodeJS.ProcessEnv) {
  return {
    sabadellApiKey: optionalEnv(env.SABADELL_API_KEY),
    sabadellTerminal: parseOptionalPositiveInt(env.SABADELL_TERMINAL),
    sabadellJetId: optionalEnv(env.SABADELL_JET_ID),
    sabadellMerchantCode: optionalEnv(env.SABADELL_MERCHANT_CODE),
    sabadellPassword: optionalEnv(env.SABADELL_PASSWORD),
    sabadellTestMode: env.SABADELL_TEST_MODE === "true" || env.NODE_ENV !== "production",
    sabadellForceNonSecure: env.SABADELL_FORCE_NON_SECURE === "true",
    wafEnabled: env.WAF_ENABLED !== "false",
    wafTrustProxy: parseWafTrustProxyMode(env.WAF_TRUST_PROXY),
    wafAllowlistIps: parseCsvList(env.WAF_ALLOWLIST_IPS),
    wafBlocklistIps: parseCsvList(env.WAF_BLOCKLIST_IPS),
  };
}

function loadCronScheduleEnv(env: NodeJS.ProcessEnv) {
  return {
    cronEnabled:
      env.CRON_ENABLED === "true" ||
      (env.CRON_ENABLED !== "false" && env.NODE_ENV === "production"),
    bookingReminderHour: parseBoundedInt(env.BOOKING_REMINDER_HOUR, 18, 0, 23),
    bookingReminderMinute: parseBoundedInt(env.BOOKING_REMINDER_MINUTE, 0, 0, 59),
    bookingReminderDevAllowlist: parseCsvList(env.BOOKING_REMINDER_DEV_ALLOWLIST).map((entry) =>
      entry.toLowerCase(),
    ),
    workerHoursIntervalMinutes: parseBoundedInt(env.WORKER_HOURS_INTERVAL_MINUTES, 30, 1, 1440),
    sabadellReconcileIntervalMinutes: parseBoundedInt(
      env.SABADELL_RECONCILE_INTERVAL_MINUTES,
      15,
      1,
      1440,
    ),
    clientStatsHour: parseBoundedInt(env.CLIENT_STATS_HOUR, 22, 0, 23),
    clientStatsMinute: parseBoundedInt(env.CLIENT_STATS_MINUTE, 0, 0, 59),
    mongoBackupHour: parseBoundedInt(env.MONGO_BACKUP_HOUR, 2, 0, 23),
    mongoBackupMinute: parseBoundedInt(env.MONGO_BACKUP_MINUTE, 0, 0, 59),
    sessionCleanupHour: parseBoundedInt(env.SESSION_CLEANUP_HOUR, 3, 0, 23),
    sessionCleanupMinute: parseBoundedInt(env.SESSION_CLEANUP_MINUTE, 0, 0, 59),
    sessionCleanupRetentionDays: parseBoundedInt(env.SESSION_CLEANUP_RETENTION_DAYS, 365, 1),
    emailBounceCheckHour: parseBoundedInt(env.EMAIL_BOUNCE_CHECK_HOUR, 3, 0, 23),
    emailBounceCheckMinute: parseBoundedInt(env.EMAIL_BOUNCE_CHECK_MINUTE, 0, 0, 59),
    newsletterCronHour: parseBoundedInt(env.NEWSLETTER_CRON_HOUR, 8, 0, 23),
    newsletterCronMinute: parseBoundedInt(env.NEWSLETTER_CRON_MINUTE, 0, 0, 59),
    newsletterDailyLimit: parseBoundedInt(env.NEWSLETTER_DAILY_LIMIT, 285, 1, 10_000),
  };
}

function loadBrevoConfig(env: NodeJS.ProcessEnv): BrevoConfig | undefined {
  const apiKey = optionalEnv(env.BREVO_API_KEY);
  if (!apiKey) return undefined;
  return {
    apiKey,
    senderEmail: optionalEnv(env.BREVO_SENDER_EMAIL) ?? "no-reply@inandoutbelleza.es",
    senderName: optionalEnv(env.BREVO_SENDER_NAME) ?? "In&Out Belleza",
  };
}

function loadFtpBackupConfig(env: NodeJS.ProcessEnv): FtpBackupConfig | undefined {
  const host = optionalEnv(env.FTP_HOST);
  const user = optionalEnv(env.FTP_USER);
  const password = optionalEnv(env.FTP_PASS);
  if (!host || !user || !password) return undefined;

  return {
    host,
    port: parseBoundedInt(env.FTP_PORT, 21, 1),
    user,
    password,
    secure: parseFtpSecureMode(env.FTP_SECURE),
    remoteDir: optionalEnv(env.FTP_BACKUP_DIR) ?? "mongo-backup",
    retentionDays: parseBoundedInt(env.FTP_BACKUP_RETENTION_DAYS, 14, 1),
    monthlyRetentionMonths: parseBoundedInt(env.FTP_BACKUP_MONTHLY_RETENTION, 6, 0),
  };
}

function loadEmailInvoicesConfig(env: NodeJS.ProcessEnv): EmailInvoicesEnvConfig {
  const explicitProvider = optionalEnv(env.INVOICE_AI_PROVIDER)?.toLowerCase();
  const { provider: aiProvider, ollamaBaseUrl } = resolveAiProviderEndpoint(env, explicitProvider);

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
}

function loadAiChatConfig(env: NodeJS.ProcessEnv): AiChatEnvConfig {
  const explicitProvider = firstOptionalEnv(
    env.AI_CHAT_PROVIDER,
    env.INVOICE_AI_PROVIDER,
  )?.toLowerCase();
  const { provider, ollamaBaseUrl } = resolveAiProviderEndpoint(env, explicitProvider);
  const geminiApiKey = optionalEnv(env.GEMINI_API_KEY);
  const hasCredentials = provider === "ollama" ? Boolean(ollamaBaseUrl) : Boolean(geminiApiKey);
  const enabled = env.AI_CHAT_ENABLED === "false" ? false : hasCredentials;

  return {
    enabled,
    provider,
    geminiApiKey,
    geminiModel:
      firstOptionalEnv(env.AI_CHAT_GEMINI_MODEL, env.GEMINI_MODEL) ?? "gemini-3.5-flash-lite",
    ollamaBaseUrl,
    ollamaModel: firstOptionalEnv(env.AI_CHAT_OLLAMA_MODEL, env.OLLAMA_MODEL) ?? "qwen2.5:7b",
  };
}

export function loadServerEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  return {
    ...loadHttpAndAuthEnv(env),
    ...loadSmtpAndContactEnv(env),
    ...loadSabadellAndWafEnv(env),
    ...loadCronScheduleEnv(env),
    brevo: loadBrevoConfig(env),
    ftpBackup: loadFtpBackupConfig(env),
    emailInvoices: loadEmailInvoicesConfig(env),
    aiChat: loadAiChatConfig(env),
  };
}
