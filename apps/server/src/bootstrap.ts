import type { Hono } from "hono";
import type { Db, MongoClient } from "mongodb";
import { createApp } from "./app.js";
import { createAuth, type AuthInstance, resolveAuthProviders } from "./auth/auth.js";
import { createAuthMailer } from "./auth/mailer.js";
import { loadServerEnv, type ServerEnv } from "./config/env.js";
import { connectMongo } from "./db/mongo.js";

export interface BootstrapServerOptions {
  portOverride?: number;
  extraCorsOrigins?: string[];
  wafEnabled?: boolean;
}

export interface BootstrappedServer {
  app: Hono;
  auth: AuthInstance;
  client: MongoClient;
  db: Db;
  env: ServerEnv;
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
  };

  const { client, db } = await connectMongo(env.mongoUri, env.mongoDbName);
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
  const trustedOrigins = Array.from(new Set([...env.corsOrigins, env.webOrigin, env.authBaseUrl]));

  const auth = createAuth({
    db,
    baseURL: env.authBaseUrl,
    secret: env.authSecret,
    trustedOrigins,
    google,
    apple,
    mailer,
  });

  const app = createApp({
    auth,
    authProviders: resolveAuthProviders({ google, apple }),
    db,
    mailer,
    careersEmail: env.careersEmail,
    corsOrigins: env.corsOrigins,
    webOrigin: env.webOrigin,
    waf: {
      enabled: env.wafEnabled,
      allowlistIps: env.wafAllowlistIps,
      blocklistIps: env.wafBlocklistIps,
    },
  });

  return { app, auth, client, db, env };
}
