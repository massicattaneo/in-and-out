import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { createWebHonoApp } from "./webRoutes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";
const appRoot = isProduction ? path.resolve(__dirname, "../..") : path.resolve(__dirname, "..");
const port = Number(process.env.PORT ?? "3000");

async function createWebServer() {
  const { hono, vite } = await createWebHonoApp({
    appRoot,
    isProduction,
  });

  const listener = getRequestListener(hono.fetch);
  if (vite) {
    const server = http.createServer((req, res) => {
      vite.middlewares(req, res, () => {
        void listener(req, res);
      });
    });
    server.listen(port, () => {
      console.info(`Web SSR dev server listening on http://localhost:${port}`);
    });
    return;
  }

  const server = http.createServer(listener);
  server.listen(port, () => {
    if (!isProduction) {
      console.info(`Web SSR server listening on http://localhost:${port}`);
    }
  });
}

createWebServer().catch((error) => {
  console.error("Failed to start web server:", error);
  process.exit(1);
});
