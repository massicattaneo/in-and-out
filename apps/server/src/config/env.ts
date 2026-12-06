import { z } from "zod";

const evenNodeAppConfigSchema = z.object({
  mongo: z
    .object({
      user: z.string().min(1),
      hostString: z.string().min(1),
    })
    .optional(),
});

export interface ServerEnv {
  port: number;
  mongoUri: string;
  mongoDbName?: string;
  corsOrigins: string[];
  webOrigin: string;
  authSecret?: string;
  authBaseUrl: string;
  wafEnabled: boolean;
  wafAllowlistIps: string[];
  wafBlocklistIps: string[];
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

export function loadServerEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  const port = Number(env.PORT ?? "4000");
  const corsOrigins = (env.CORS_ORIGINS ?? "http://localhost:3000,http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port: Number.isFinite(port) && port > 0 ? port : 4000,
    mongoUri: resolveMongoUri(env),
    mongoDbName: env.MONGODB_DB_NAME,
    corsOrigins,
    webOrigin: env.WEB_ORIGIN ?? corsOrigins[0] ?? "http://localhost:3000",
    authSecret: env.BETTER_AUTH_SECRET,
    authBaseUrl: env.BETTER_AUTH_URL ?? `http://localhost:${Number.isFinite(port) ? port : 4000}`,
    wafEnabled: env.WAF_ENABLED !== "false",
    wafAllowlistIps: parseCsvList(env.WAF_ALLOWLIST_IPS),
    wafBlocklistIps: parseCsvList(env.WAF_BLOCKLIST_IPS),
  };
}
