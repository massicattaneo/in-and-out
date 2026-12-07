import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { registerWebWafMiddleware } from "./security/webWaf.js";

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

function resolveHtmlLang(requestPath: string): "es" | "en" {
  return requestPath === "/en" || requestPath.startsWith("/en/") ? "en" : "es";
}

function injectSsrHtml(
  template: string,
  rendered: { head: string; html: string },
  lang: "es" | "en",
): string {
  const hasDynamicTitle = /<title>[\s\S]*?<\/title>/i.test(rendered.head);
  const withLang = template.replace(/<html\s+lang="[^"]*"/i, `<html lang="${lang}"`);
  const baseTemplate = hasDynamicTitle
    ? withLang.replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    : withLang;
  return baseTemplate
    .replace("<!--ssr-head-->", rendered.head)
    .replace("<!--ssr-outlet-->", rendered.html);
}

function registerLocaleRedirects(hono: Hono) {
  hono.get("/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es${search}`, 302);
  });

  hono.get("/tratamientos", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/tratamientos${search}`, 301);
  });

  hono.get("/tratamientos/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/es${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/treatments", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/treatments${search}`, 301);
  });

  hono.get("/treatments/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/en${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/productos", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/productos${search}`, 301);
  });

  hono.get("/productos/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/es${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/tienda", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/productos${search}`, 301);
  });

  hono.get("/products", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/products${search}`, 301);
  });

  hono.get("/products/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/en${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/shop", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/products${search}`, 301);
  });

  hono.get("/bonos", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/bonos${search}`, 301);
  });

  hono.get("/packs", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/packs${search}`, 301);
  });

  hono.get("/bonuses", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/packs${search}`, 301);
  });

  hono.get("/regala-belleza", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/regala-belleza${search}`, 301);
  });

  hono.get("/regala", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/regala-belleza${search}`, 301);
  });

  hono.get("/es/regala", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/regala-belleza${search}`, 301);
  });

  hono.get("/gift-beauty", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/gift-beauty${search}`, 301);
  });

  hono.get("/gift", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/gift-beauty${search}`, 301);
  });

  hono.get("/en/gift", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/gift-beauty${search}`, 301);
  });

  hono.get("/mi-tarjeta-regalo/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/es${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/my-gift-card/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/en${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/acceso", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/acceso${search}`, 301);
  });

  hono.get("/registro", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/acceso${search}`, 301);
  });

  hono.get("/es/registro", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/acceso${search}`, 301);
  });

  hono.get("/login", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/login${search}`, 301);
  });

  hono.get("/register", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/login${search}`, 301);
  });

  hono.get("/en/register", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/login${search}`, 301);
  });

  hono.get("/mi-cuenta", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/mi-cuenta${search}`, 301);
  });

  hono.get("/reservar", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/reservar${search}`, 301);
  });

  hono.get("/cita", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/reservar${search}`, 301);
  });

  hono.get("/es/cita", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/reservar${search}`, 301);
  });

  hono.get("/book", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/book${search}`, 301);
  });

  hono.get("/booking", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/book${search}`, 301);
  });

  hono.get("/en/booking", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/book${search}`, 301);
  });

  hono.get("/account", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/account${search}`, 301);
  });

  hono.get("/beauty-parties", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/beauty-parties${search}`, 301);
  });

  hono.get("/beauty-parties/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/es${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/trabaja-con-nosotros", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/trabaja-con-nosotros${search}`, 301);
  });

  hono.get("/work-with-us", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/work-with-us${search}`, 301);
  });

  hono.get("/careers", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/work-with-us${search}`, 301);
  });

  hono.get("/privacidad", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/privacidad${search}`, 301);
  });

  hono.get("/politica-de-privacidad", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/privacidad${search}`, 301);
  });

  hono.get("/es/politica-de-privacidad", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/privacidad${search}`, 301);
  });

  hono.get("/privacy", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/privacy${search}`, 301);
  });

  hono.get("/privacy-policy", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/privacy${search}`, 301);
  });

  hono.get("/en/privacy-policy", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/privacy${search}`, 301);
  });

  hono.get("/terminos-y-condiciones", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/terminos-y-condiciones${search}`, 301);
  });

  hono.get("/terminos", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/terminos-y-condiciones${search}`, 301);
  });

  hono.get("/es/terminos", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/terminos-y-condiciones${search}`, 301);
  });

  hono.get("/terms", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/terms${search}`, 301);
  });

  hono.get("/terms-and-conditions", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/terms${search}`, 301);
  });

  hono.get("/en/terms-and-conditions", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/terms${search}`, 301);
  });
}

async function createWebServer() {
  const hono = new Hono();

  registerWebWafMiddleware(hono);

  hono.get("/health", (c) => {
    return c.json({ ok: true, service: "in-and-out-web" });
  });

  registerLocaleRedirects(hono);

  if (isProduction) {
    const clientRoot = path.resolve(appRoot, "dist/client");
    const template = await fs.readFile(path.resolve(clientRoot, "index.html"), "utf-8");
    const serverEntryUrl = pathToFileURL(path.resolve(appRoot, "dist/server/entry-server.js")).href;
    const { render } = (await import(serverEntryUrl)) as { render: RenderFn };

    hono.use("/assets/*", serveStatic({ root: "./dist/client" }));
    hono.use("/favicon.ico", serveStatic({ root: "./dist/client" }));

    hono.get("*", async (c) => {
      if (isNonPagePath(c.req.path)) return c.notFound();
      const rendered = await render(c.req.url, { headers: c.req.raw.headers });
      return c.html(injectSsrHtml(template, rendered, resolveHtmlLang(c.req.path)));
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
    return c.html(injectSsrHtml(template, rendered, resolveHtmlLang(c.req.path)));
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
