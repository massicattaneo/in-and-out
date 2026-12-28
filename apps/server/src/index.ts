import { serve } from "@hono/node-server";
import { createConfiguredServer } from "./bootstrap.js";

async function bootstrap() {
  const { app, client, env, stopSchedulers } = await createConfiguredServer();

  const server = serve(
    {
      fetch: app.fetch,
      port: env.port,
    },
    (info) => {
      if (process.env.NODE_ENV !== "production") {
        console.info(`Server listening on http://localhost:${info.port}`);
      }
    },
  );

  const shutdown = async () => {
    stopSchedulers();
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
