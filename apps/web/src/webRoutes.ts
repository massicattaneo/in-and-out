import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { compress } from "hono/compress";
import { parsePreferredLocaleCookie } from "@in-and-out/domain/locale";
import type { ViteDevServer } from "vite";
import { registerWebWafMiddleware } from "./security/webWaf.js";
import { renderRobotsTxt } from "./robots.js";
import { renderSitemapXml, resolveSiteOrigin, STATIC_SITEMAP_ROUTES } from "./sitemap.js";
import { createAnonymousSsrHeaders, createSsrMicroCache, resolveSsrCacheKey } from "./ssrCache.js";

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

export function registerLocaleRedirects(hono: Hono) {
  hono.get("/", (c) => {
    const search = new URL(c.req.url).search;
    const preferredLocale = parsePreferredLocaleCookie(c.req.header("cookie")) ?? "es";
    c.header("Vary", "Cookie");
    return c.redirect(`/${preferredLocale}${search}`, 302);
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

  hono.get("/bonos/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/es${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/packs", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/packs${search}`, 301);
  });

  hono.get("/packs/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/en${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/bonuses", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/packs${search}`, 301);
  });

  hono.get("/bonuses/*", (c) => {
    const parsed = new URL(c.req.url);
    const slug = parsed.pathname.slice("/bonuses/".length);
    return c.redirect(`/en/packs/${slug}${parsed.search}`, 301);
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

  hono.get("/cesta", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/cesta${search}`, 301);
  });

  hono.get("/cesta/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/cesta${search}`, 301);
  });

  hono.get("/es/cesta/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/cesta${search}`, 301);
  });

  hono.get("/checkout", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/checkout${search}`, 301);
  });

  hono.get("/es/checkout", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/cesta${search}`, 301);
  });

  hono.get("/en/checkout/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/checkout${search}`, 301);
  });

  hono.get("/bag", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/checkout${search}`, 301);
  });

  hono.get("/en/bag", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/checkout${search}`, 301);
  });

  hono.get("/cart", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/checkout${search}`, 301);
  });

  hono.get("/en/cart", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/checkout${search}`, 301);
  });

  hono.get("/beauty-parties", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/beauty-parties${search}`, 301);
  });

  hono.get("/beauty-parties/*", (c) => {
    const parsed = new URL(c.req.url);
    return c.redirect(`/es${parsed.pathname}${parsed.search}`, 301);
  });

  hono.get("/fotos", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/fotos${search}`, 301);
  });

  hono.get("/fotos/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/fotos${search}`, 301);
  });

  hono.get("/es/fotos/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/fotos${search}`, 301);
  });

  hono.get("/galeria", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/fotos${search}`, 301);
  });

  hono.get("/es/galeria", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/fotos${search}`, 301);
  });

  hono.get("/photos", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/photos${search}`, 301);
  });

  hono.get("/photos/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/photos${search}`, 301);
  });

  hono.get("/en/photos/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/photos${search}`, 301);
  });

  hono.get("/gallery", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/photos${search}`, 301);
  });

  hono.get("/en/gallery", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/photos${search}`, 301);
  });

  hono.get("/tarifa-de-precios", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/tarifa-de-precios${search}`, 301);
  });

  hono.get("/tarifa_de_precios.pdf", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/tarifa-de-precios${search}`, 301);
  });

  hono.get("/tarifas", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/tarifa-de-precios${search}`, 301);
  });

  hono.get("/es/tarifas", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/tarifa-de-precios${search}`, 301);
  });

  hono.get("/precios", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/tarifa-de-precios${search}`, 301);
  });

  hono.get("/es/precios", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/tarifa-de-precios${search}`, 301);
  });

  hono.get("/price-list", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/price-list${search}`, 301);
  });

  hono.get("/prices", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/price-list${search}`, 301);
  });

  hono.get("/en/prices", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/price-list${search}`, 301);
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

  hono.get("/newsletter", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/newsletter${search}`, 301);
  });

  hono.get("/newsletter/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/newsletter${search}`, 301);
  });

  hono.get("/es/newsletter/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/newsletter${search}`, 301);
  });

  hono.get("/en/newsletter/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/newsletter${search}`, 301);
  });

  hono.get("/comentarios", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/comentarios${search}`, 301);
  });

  hono.get("/comentarios/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/comentarios${search}`, 301);
  });

  hono.get("/es/comentarios/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/comentarios${search}`, 301);
  });

  hono.get("/opiniones", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/es/comentarios${search}`, 301);
  });

  hono.get("/comments", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/comments${search}`, 301);
  });

  hono.get("/en/comments/", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/comments${search}`, 301);
  });

  hono.get("/reviews", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/comments${search}`, 301);
  });

  hono.get("/en/reviews", (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`/en/comments${search}`, 301);
  });
}

export interface CreateWebHonoAppOptions {
  appRoot: string;
  isProduction: boolean;
  registerHealthRoute?: boolean;
  resolveRenderOptions?: (requestUrl: string, headers: Headers) => SsrRenderOptions;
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

  registerLocaleRedirects(hono);

  hono.get("/robots.txt", (c) => {
    const body = renderRobotsTxt(resolveSiteOrigin());
    return c.body(body, 200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": options.isProduction ? "public, max-age=3600" : "no-cache",
    });
  });

  if (options.isProduction) {
    const clientRoot = path.resolve(options.appRoot, "dist/client");
    const template = await fs.readFile(path.resolve(clientRoot, "index.html"), "utf-8");
    const serverEntryUrl = pathToFileURL(
      path.resolve(options.appRoot, "dist/server/entry-server.js"),
    ).href;
    const { render } = (await import(serverEntryUrl)) as { render: RenderFn };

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

    const ssrCacheEnabled = process.env.SSR_CACHE_ENABLED !== "false";
    const parsedTtlSec = Number(process.env.SSR_CACHE_TTL_SEC ?? "30");
    const freshTtlMs =
      Number.isFinite(parsedTtlSec) && parsedTtlSec > 0 ? parsedTtlSec * 1000 : 30_000;
    const ssrCache = ssrCacheEnabled ? createSsrMicroCache({ freshTtlMs }) : null;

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

    return { hono };
  }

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

  return { hono, vite };
}
