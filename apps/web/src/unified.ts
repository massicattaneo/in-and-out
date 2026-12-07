import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { createConfiguredServer } from "@in-and-out/server/bootstrap";
import { createUnifiedApp } from "./unifiedApp.js";
import { createWebHonoApp } from "./webRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";
const appRoot = isProduction ? path.resolve(__dirname, "../..") : path.resolve(__dirname, "..");
const port = Number(process.env.PORT ?? "3000");

async function startUnifiedServer() {
  const resolvedPort = Number.isFinite(port) && port > 0 ? port : 3000;
  const localOrigin = `http://localhost:${resolvedPort}`;

  const { app: apiApp, client } = await createConfiguredServer({
    portOverride: resolvedPort,
    extraCorsOrigins: [localOrigin],
  });

  const { hono: webHono, vite } = await createWebHonoApp({
    appRoot,
    isProduction,
    registerHealthRoute: false,
    resolveRenderOptions: (requestUrl) => {
      const origin = new URL(requestUrl, localOrigin).origin;
      return {
        apiBaseUrl: origin,
        clientApiBaseUrl: origin,
        fetchImpl: (input, init) => {
          const req = input instanceof Request ? input : new Request(input, init);
          return Promise.resolve(apiApp.fetch(req));
        },
      };
    },
  });

  const rootApp = createUnifiedApp({ apiApp, webHono });
  const listener = getRequestListener(rootApp.fetch);

  const server = vite
    ? http.createServer((req, res) => {
        vite.middlewares(req, res, () => {
          void listener(req, res);
        });
      })
    : http.createServer(listener);

  server.listen(resolvedPort, () => {
    console.info(`Unified server (API + Web SSR) listening on ${localOrigin}`);
  });

  const shutdown = async () => {
    server.close();
    await client.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startUnifiedServer().catch((error) => {
  console.error("Failed to start unified server:", error);
  process.exit(1);
});
