import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";
const appRoot = isProduction ? path.resolve(__dirname, "../..") : path.resolve(__dirname, "..");
const port = Number(process.env.PORT ?? "3000");

type RenderFn = (
  url: string,
  options?: { headers?: Headers },
) => Promise<{ head: string; html: string }>;

/** Returns true for browser metadata or static asset paths that should not trigger SSR. */
function isNonPagePath(requestPath: string): boolean {
  return requestPath.startsWith("/.well-known/") || path.posix.extname(requestPath) !== "";
}

function injectSsrHtml(template: string, rendered: { head: string; html: string }): string {
  const hasDynamicTitle = /<title>[\s\S]*?<\/title>/i.test(rendered.head);
  const baseTemplate = hasDynamicTitle
    ? template.replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    : template;
  return baseTemplate
    .replace("<!--ssr-head-->", rendered.head)
    .replace("<!--ssr-outlet-->", rendered.html);
}

async function createWebServer() {
  const hono = new Hono();

  hono.get("/health", (c) => {
    return c.json({ ok: true, service: "in-and-out-web" });
  });

  if (isProduction) {
    const clientRoot = path.resolve(appRoot, "dist/client");
    const template = await fs.readFile(path.resolve(clientRoot, "index.html"), "utf-8");
    const serverEntryUrl = pathToFileURL(path.resolve(appRoot, "dist/server/entry-server.js")).href;
    const { render } = (await import(serverEntryUrl)) as { render: RenderFn };

    hono.use("/assets/*", serveStatic({ root: "./dist/client" }));

    hono.get("*", async (c) => {
      if (isNonPagePath(c.req.path)) return c.notFound();
      const rendered = await render(c.req.url, { headers: c.req.raw.headers });
      return c.html(injectSsrHtml(template, rendered));
    });

    const listener = getRequestListener(hono.fetch);
    const server = http.createServer(listener);
    server.listen(port, () => {
      console.info(`Web SSR server listening on http://localhost:${port}`);
    });
    return;
  }

  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    root: appRoot,
    server: { middlewareMode: true },
    appType: "custom",
  });

  hono.get("*", async (c) => {
    if (isNonPagePath(c.req.path)) return c.notFound();
    const url = c.req.path;
    const rawTemplate = await fs.readFile(path.resolve(appRoot, "index.html"), "utf-8");
    const template = await vite.transformIndexHtml(url, rawTemplate);
    const { render } = (await vite.ssrLoadModule("/src/entry-server.tsx")) as {
      render: RenderFn;
    };
    const rendered = await render(c.req.url, { headers: c.req.raw.headers });
    return c.html(injectSsrHtml(template, rendered));
  });

  const listener = getRequestListener(hono.fetch);
  const server = http.createServer((req, res) => {
    vite.middlewares(req, res, () => {
      void listener(req, res);
    });
  });

  server.listen(port, () => {
    console.info(`Web SSR dev server listening on http://localhost:${port}`);
  });
}

createWebServer().catch((error) => {
  console.error("Failed to start web server:", error);
  process.exit(1);
});
