import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { compress } from "hono/compress";
import type { ViteDevServer } from "vite";
import { registerLegacyServiceWorkerCleanupRoutes } from "./legacyServiceWorker.js";
import { registerLocaleRedirects } from "./localeRedirects.js";
import { renderRobotsTxt } from "./robots.js";
import { registerWebWafMiddleware } from "./security/webWaf.js";
import { renderSitemapXml, resolveSiteOrigin, STATIC_SITEMAP_ROUTES } from "./sitemap.js";
import { createAnonymousSsrHeaders, createSsrMicroCache, resolveSsrCacheKey } from "./ssrCache.js";

export { registerLocaleRedirects } from "./localeRedirects.js";

export type SsrRenderOptions = {
  headers?: Headers;
  apiBaseUrl?: string;
  clientApiBaseUrl?: string;
  fetchImpl?: typeof fetch;
};

export type RenderFn = (
  url?: string,
  options?: SsrRenderOptions,
) => Promise<{ head: string; html: string }>;

/** Returns true for browser metadata or static asset paths that should not trigger SSR. */
export function isNonPagePath(requestPath: string): boolean {
  return requestPath.startsWith("/.well-known/") || path.posix.extname(requestPath) !== "";
}

export function resolveHtmlLang(requestPath: string): "es" | "en" {
  return requestPath === "/en" || requestPath.startsWith("/en/") ? "en" : "es";
}

export function injectSsrHtml(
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

export interface CreateWebHonoAppOptions {
  appRoot: string;
  isProduction: boolean;
  registerHealthRoute?: boolean;
  resolveRenderOptions?: (requestUrl: string, headers: Headers) => SsrRenderOptions;
}

function registerProductionStaticAssets(hono: Hono, clientRoot: string): void {
  hono.use("/assets/*", async (c, next) => {
    await next();
    if (c.res.status === 200) {
      const isStaticMedia =
        c.req.path.startsWith("/assets/images/") || c.req.path.startsWith("/assets/fonts/");
      c.header(
        "Cache-Control",
        isStaticMedia ? "public, max-age=604800" : "public, max-age=31536000, immutable",
      );
    }
  });
  hono.use("/assets/*", serveStatic({ root: clientRoot }));

  hono.use("/favicon.ico", async (c, next) => {
    await next();
    if (c.res.status === 200) {
      c.header("Cache-Control", "public, max-age=604800");
    }
  });
  hono.use("/favicon.ico", serveStatic({ root: clientRoot }));

  hono.use("/sitemap.xml", async (c, next) => {
    await next();
    if (c.res.status === 200) {
      c.header("Content-Type", "application/xml; charset=utf-8");
      c.header("Cache-Control", "public, max-age=3600");
    }
  });
  hono.use("/sitemap.xml", serveStatic({ root: clientRoot }));
}

function createConfiguredSsrCache() {
  if (process.env.SSR_CACHE_ENABLED === "false") {
    return null;
  }
  const parsedTtlSec = Number(process.env.SSR_CACHE_TTL_SEC ?? "30");
  const freshTtlMs =
    Number.isFinite(parsedTtlSec) && parsedTtlSec > 0 ? parsedTtlSec * 1000 : 30_000;
  return createSsrMicroCache({ freshTtlMs });
}

async function registerProductionSsrRoutes(
  hono: Hono,
  options: CreateWebHonoAppOptions,
): Promise<void> {
  const clientRoot = path.resolve(options.appRoot, "dist/client");
  const template = await fs.readFile(path.resolve(clientRoot, "index.html"), "utf-8");
  const serverEntryUrl = pathToFileURL(
    path.resolve(options.appRoot, "dist/server/entry-server.js"),
  ).href;
  const { render } = (await import(serverEntryUrl)) as { render: RenderFn };

  registerProductionStaticAssets(hono, clientRoot);
  const ssrCache = createConfiguredSsrCache();

  hono.get("*", async (c) => {
    if (isNonPagePath(c.req.path)) return c.notFound();
    const extra = options.resolveRenderOptions?.(c.req.url, c.req.raw.headers);
    const cacheKey = ssrCache
      ? resolveSsrCacheKey(c.req.url, c.req.raw.headers, extra?.apiBaseUrl)
      : null;

    if (ssrCache && cacheKey) {
      const anonymousHeaders = createAnonymousSsrHeaders(c.req.raw.headers);
      const { html, status } = await ssrCache.getOrRender(cacheKey, async () => {
        const rendered = await render(c.req.url, {
          headers: anonymousHeaders,
          ...extra,
        });
        return injectSsrHtml(template, rendered, resolveHtmlLang(c.req.path));
      });
      c.header("X-SSR-Cache", status);
      c.header(
        "Cache-Control",
        `public, max-age=${ssrCache.freshTtlSec}, stale-while-revalidate=${ssrCache.staleWindowSec}`,
      );
      c.header("Vary", "Cookie");
      return c.html(html);
    }

    const rendered = await render(c.req.url, {
      headers: c.req.raw.headers,
      ...extra,
    });
    c.header("X-SSR-Cache", "BYPASS");
    c.header("Cache-Control", "private, no-store");
    return c.html(injectSsrHtml(template, rendered, resolveHtmlLang(c.req.path)));
  });
}

async function registerDevelopmentSsrRoutes(
  hono: Hono,
  options: CreateWebHonoAppOptions,
): Promise<ViteDevServer> {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    root: options.appRoot,
    server: { middlewareMode: true },
    appType: "custom",
  });

  hono.get("/sitemap.xml", async (c) => {
    const publicSitemap = path.resolve(options.appRoot, "public/sitemap.xml");
    try {
      const existing = await fs.readFile(publicSitemap, "utf-8");
      return c.body(existing, 200, {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "no-cache",
      });
    } catch {
      const xml = renderSitemapXml(STATIC_SITEMAP_ROUTES, resolveSiteOrigin());
      return c.body(xml, 200, {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "no-cache",
      });
    }
  });

  hono.get("*", async (c) => {
    if (isNonPagePath(c.req.path)) return c.notFound();
    const url = c.req.path;
    const rawTemplate = await fs.readFile(path.resolve(options.appRoot, "index.html"), "utf-8");
    const template = await vite.transformIndexHtml(url, rawTemplate);
    const { render } = (await vite.ssrLoadModule("/src/entry-server.tsx")) as {
      render: RenderFn;
    };
    const extra = options.resolveRenderOptions?.(c.req.url, c.req.raw.headers);
    const rendered = await render(c.req.url, {
      headers: c.req.raw.headers,
      ...extra,
    });
    return c.html(injectSsrHtml(template, rendered, resolveHtmlLang(c.req.path)));
  });

  return vite;
}

export async function createWebHonoApp(
  options: CreateWebHonoAppOptions,
): Promise<{ hono: Hono; vite?: ViteDevServer }> {
  const hono = new Hono();

  hono.use("*", compress());
  registerWebWafMiddleware(hono);

  if (options.registerHealthRoute !== false) {
    hono.get("/health", (c) => {
      return c.json({ ok: true, service: "in-and-out-web" });
    });
  }

  registerLegacyServiceWorkerCleanupRoutes(hono);
  registerLocaleRedirects(hono);

  hono.get("/robots.txt", (c) => {
    const body = renderRobotsTxt(resolveSiteOrigin());
    return c.body(body, 200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": options.isProduction ? "public, max-age=3600" : "no-cache",
    });
  });

  if (options.isProduction) {
    await registerProductionSsrRoutes(hono, options);
    return { hono };
  }

  const vite = await registerDevelopmentSsrRoutes(hono, options);
  return { hono, vite };
}
