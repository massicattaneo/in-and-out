import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createAuth } from "./auth/auth.js";
import { loadServerEnv } from "./config/env.js";
import { connectMongo } from "./db/mongo.js";

async function bootstrap() {
  const env = loadServerEnv();
  const { client, db } = await connectMongo(env.mongoUri, env.mongoDbName);
  const auth = createAuth({
    db,
    baseURL: env.authBaseUrl,
    secret: env.authSecret,
    trustedOrigins: env.corsOrigins,
  });

  const app = createApp({
    auth,
    db,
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
