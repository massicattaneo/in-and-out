import fs from "node:fs/promises";
import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { compress } from "hono/compress";
import { registerWebWafMiddleware } from "./security/webWaf.js";

export interface StaticSpaAppOptions {
  /** Absolute path of the Vite build output (contains `index.html` and `assets/`). */
  distRoot: string;
  /** Public mount path without trailing slash (must match the Vite `base`), e.g. `/center`. */
  basePath: string;
  /** Short app name used in logs and the "not built" response. */
  appName: string;
  /** Workspace package name, used in the "run build" hint. */
  packageName: string;
}

/**
 * Serves a client-only SPA (Vite build) as static assets under `basePath`: hashed `/assets/*`
 * are cached immutably, other existing files are served as-is, and every other path falls back
 * to `index.html` so client-side routing works on deep links. No SSR involved.
 */
export async function createStaticSpaApp({
  distRoot,
  basePath,
  appName,
  packageName,
}: StaticSpaAppOptions): Promise<Hono> {
  const hono = new Hono();
  hono.use("*", compress());
  registerWebWafMiddleware(hono);

  const indexHtml = await fs.readFile(path.resolve(distRoot, "index.html"), "utf-8").catch(() => {
    console.warn(
      `[${appName}] build not found at ${distRoot}; run \`pnpm --filter ${packageName} build\`.`,
    );
    return null;
  });

  if (indexHtml === null) {
    const label = appName.charAt(0).toUpperCase() + appName.slice(1);
    hono.all("*", (c) => c.text(`${label} app is not built`, 503));
    return hono;
  }

  const stripBase = (requestPath: string) => requestPath.slice(basePath.length) || "/";

  hono.get(basePath, (c) => {
    const search = new URL(c.req.url).search;
    return c.redirect(`${basePath}/${search}`, 301);
  });

  hono.use(`${basePath}/assets/*`, async (c, next) => {
    await next();
    if (c.res.ok) c.header("Cache-Control", "public, max-age=31536000, immutable");
  });
  hono.use(`${basePath}/assets/*`, serveStatic({ root: distRoot, rewriteRequestPath: stripBase }));
  // Missing hashed assets must 404 instead of falling back to index.html.
  hono.all(`${basePath}/assets/*`, (c) => c.notFound());

  hono.use(`${basePath}/*`, async (c, next) => {
    if (path.posix.extname(c.req.path) === "") return next();
    return serveStatic({ root: distRoot, rewriteRequestPath: stripBase })(c, next);
  });

  hono.get(`${basePath}/*`, (c) => {
    if (path.posix.extname(c.req.path) !== "") return c.notFound();
    return c.html(indexHtml, 200, { "Cache-Control": "no-cache" });
  });

  return hono;
}
