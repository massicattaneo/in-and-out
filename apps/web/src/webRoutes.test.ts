import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createWebHonoApp, registerLocaleRedirects } from "./webRoutes.js";

describe("registerLocaleRedirects", () => {
  it("redirects root path to the preferred locale cookie when present and defaults to Spanish", async () => {
    const hono = new Hono();
    registerLocaleRedirects(hono);

    const defaultRes = await hono.request("http://localhost:3000/");
    expect(defaultRes.status).toBe(302);
    expect(defaultRes.headers.get("location")).toBe("/es");
    expect(defaultRes.headers.get("vary")).toBe("Cookie");

    const enRes = await hono.request("http://localhost:3000/?centro=salitre", {
      headers: { cookie: "foo=bar; inout_locale=en" },
    });
    expect(enRes.status).toBe(302);
    expect(enRes.headers.get("location")).toBe("/en?centro=salitre");
    expect(enRes.headers.get("vary")).toBe("Cookie");

    const esRes = await hono.request("http://localhost:3000/", {
      headers: { cookie: "inout_locale=es" },
    });
    expect(esRes.status).toBe(302);
    expect(esRes.headers.get("location")).toBe("/es");

    const commentsAliases: Array<[string, string]> = [
      ["/comentarios", "/es/comentarios"],
      ["/es/comentarios/", "/es/comentarios"],
      ["/opiniones", "/es/comentarios"],
      ["/comments", "/en/comments"],
      ["/en/comments/", "/en/comments"],
      ["/reviews", "/en/comments"],
      ["/en/reviews", "/en/comments"],
      ["/cesta", "/es/cesta"],
      ["/es/cesta/", "/es/cesta"],
      ["/checkout", "/en/checkout"],
      ["/es/checkout", "/es/cesta"],
      ["/bag", "/en/checkout"],
      ["/newsletter", "/es/newsletter"],
      ["/newsletter/", "/es/newsletter"],
      ["/es/newsletter/", "/es/newsletter"],
      ["/en/newsletter/", "/en/newsletter"],
      ["/centros/salitre", "/es/centros/salitre"],
      ["/studios/salitre", "/en/studios/salitre"],
      ["/es/centros/portanueva", "/es/centros/puertanueva"],
      ["/en/studios/portanueva", "/en/studios/puertanueva"],
    ];
    for (const [from, to] of commentsAliases) {
      const res = await hono.request(`http://localhost:3000${from}`);
      expect(res.status).toBe(301);
      expect(res.headers.get("location")).toBe(to);
    }
  });
});

describe("createWebHonoApp sitemap serving", () => {
  it("serves built sitemap.xml with XML content-type in production", async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "inout-web-routes-"));
    try {
      await fs.mkdir(path.join(tmpRoot, "dist/client"), { recursive: true });
      await fs.mkdir(path.join(tmpRoot, "dist/server"), { recursive: true });
      await fs.writeFile(
        path.join(tmpRoot, "dist/client/index.html"),
        "<!doctype html><html lang='es'><head><!--ssr-head--></head><body><!--ssr-outlet--></body></html>",
        "utf-8",
      );
      await fs.writeFile(
        path.join(tmpRoot, "dist/client/sitemap.xml"),
        '<?xml version="1.0" encoding="UTF-8"?><urlset></urlset>',
        "utf-8",
      );
      await fs.writeFile(
        path.join(tmpRoot, "dist/server/entry-server.js"),
        'export async function render() { return { head: "", html: "" }; }',
        "utf-8",
      );

      const { hono } = await createWebHonoApp({
        appRoot: tmpRoot,
        isProduction: true,
      });

      const res = await hono.request("http://localhost:3000/sitemap.xml");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("application/xml");
      expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
      await expect(res.text()).resolves.toContain("<urlset></urlset>");

      const robotsRes = await hono.request("http://localhost:3000/robots.txt");
      expect(robotsRes.status).toBe(200);
      expect(robotsRes.headers.get("content-type")).toContain("text/plain");
      expect(robotsRes.headers.get("cache-control")).toBe("public, max-age=3600");
      const robotsText = await robotsRes.text();
      expect(robotsText).toContain("User-agent: *");
      expect(robotsText).toContain("Sitemap: https://www.inandoutbelleza.es/sitemap.xml");

      for (const swPath of ["/sw.js", "/admin/sw.js"]) {
        const swRes = await hono.request(`http://localhost:3000${swPath}`);
        expect(swRes.status).toBe(200);
        expect(swRes.headers.get("content-type")).toContain("application/javascript");
        expect(swRes.headers.get("cache-control")).toContain("no-store");
        await expect(swRes.text()).resolves.toContain("self.registration.unregister()");
      }
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});

describe("createWebHonoApp dev SSR lazy routes", () => {
  it("renders lazy route content inside <main> on the first SSR request in dev mode", async () => {
    const appRoot = path.resolve(import.meta.dirname, "..");
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify([{ result: { data: null } }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    const { hono, vite } = await createWebHonoApp({
      appRoot,
      isProduction: false,
      resolveRenderOptions: () => ({
        fetchImpl: mockFetch,
      }),
    });

    try {
      const robotsDevRes = await hono.request("http://localhost:3000/robots.txt");
      expect(robotsDevRes.status).toBe(200);
      expect(robotsDevRes.headers.get("content-type")).toContain("text/plain");
      expect(robotsDevRes.headers.get("cache-control")).toBe("no-cache");

      const res = await hono.request("http://localhost:3000/es/privacidad");
      expect(res.status).toBe(200);
      const html = await res.text();
      const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/);
      expect(mainMatch?.[1]?.trim().length ?? 0).toBeGreaterThan(100);
      expect(html).toContain("HIDIME BELLEZA");
    } finally {
      await vite?.close();
    }
  }, 20000);
});
