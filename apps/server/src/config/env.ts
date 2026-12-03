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
  authSecret?: string;
  authBaseUrl: string;
}

export function resolveMongoUri(env: NodeJS.ProcessEnv = process.env): string {
  if (env.APP_CONFIG) {
    const parsed = evenNodeAppConfigSchema.parse(JSON.parse(env.APP_CONFIG));
    if (parsed.mongo) {
      const password = env.MONGO_PASSWORD ?? "";
      return `mongodb://${encodeURIComponent(parsed.mongo.user)}:${encodeURIComponent(password)}@${parsed.mongo.hostString}`;
    }
  }

  return env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/in_and_out";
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
    authSecret: env.BETTER_AUTH_SECRET,
    authBaseUrl: env.BETTER_AUTH_URL ?? `http://localhost:${Number.isFinite(port) ? port : 4000}`,
  };
}
