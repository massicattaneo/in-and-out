import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { createConfiguredServer } from "@in-and-out/server/bootstrap";
import { createAdminStaticApp } from "./adminApp.js";
import { createCenterStaticApp } from "./centerApp.js";
import { createUnifiedApp } from "./unifiedApp.js";
import { createWebHonoApp } from "./webRoutes.js";
import { createWorkerStaticApp } from "./workerApp.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";
const appRoot = isProduction ? path.resolve(__dirname, "../..") : path.resolve(__dirname, "..");
const port = Number(process.env.PORT ?? "3000");
const centerDistRoot = path.resolve(
  process.env.CENTER_DIST_DIR ?? path.resolve(appRoot, "../center/dist"),
);
const workerDistRoot = path.resolve(
  process.env.WORKER_DIST_DIR ?? path.resolve(appRoot, "../worker/dist"),
);
const adminDistRoot = path.resolve(
  process.env.ADMIN_DIST_DIR ?? path.resolve(appRoot, "../admin/dist"),
);

export function resolvePublicOrigin(
  requestUrl: string,
  headers: Headers,
  fallbackOrigin: string,
): string {
  const url = new URL(requestUrl, fallbackOrigin);
  const forwardedProto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto === "https" || forwardedProto === "http") {
    url.protocol = `${forwardedProto}:`;
  }
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost) {
    url.host = forwardedHost;
  }
  return url.origin;
}

async function startUnifiedServer() {
  const resolvedPort = Number.isFinite(port) && port > 0 ? port : 3000;
  const localOrigin = `http://localhost:${resolvedPort}`;

  const {
    app: apiApp,
    client,
    stopSchedulers,
  } = await createConfiguredServer({
    portOverride: resolvedPort,
    extraCorsOrigins: [localOrigin],
  });

  const { hono: webHono, vite } = await createWebHonoApp({
    appRoot,
    isProduction,
    registerHealthRoute: false,
    resolveRenderOptions: (requestUrl, headers) => {
      const origin = resolvePublicOrigin(requestUrl, headers, localOrigin);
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

  const centerHono = await createCenterStaticApp({ distRoot: centerDistRoot });
  const workerHono = await createWorkerStaticApp({ distRoot: workerDistRoot });
  const adminHono = await createAdminStaticApp({ distRoot: adminDistRoot });

  const rootApp = createUnifiedApp({ apiApp, webHono, centerHono, workerHono, adminHono });
  const listener = getRequestListener(rootApp.fetch);

  const server = vite
    ? http.createServer((req, res) => {
        vite.middlewares(req, res, () => {
          void listener(req, res);
        });
      })
    : http.createServer(listener);

  server.listen(resolvedPort, () => {
    if (!isProduction) {
      console.info(
        `Unified server (API + Web SSR + Center + Worker + Admin) listening on ${localOrigin}`,
      );
    }
  });

  const shutdown = async () => {
    stopSchedulers();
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
