import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createAuth, resolveAuthProviders } from "./auth/auth.js";
import { createAuthMailer } from "./auth/mailer.js";
import { loadServerEnv } from "./config/env.js";
import { connectMongo } from "./db/mongo.js";

async function bootstrap() {
  const env = loadServerEnv();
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
  const trustedOrigins = Array.from(new Set([...env.corsOrigins, env.webOrigin]));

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

  const server = serve(
    {
      fetch: app.fetch,
      port: env.port,
    },
    (info) => {
      console.info(`Server listening on http://localhost:${info.port}`);
    },
  );

  const shutdown = async () => {
    server.close();
    await client.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
