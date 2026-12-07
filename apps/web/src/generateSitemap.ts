import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSitemapCatalog } from "@in-and-out/server/sitemapCatalog";
import {
  buildDynamicSitemapRoutes,
  renderSitemapXml,
  resolveSiteOrigin,
  STATIC_SITEMAP_ROUTES,
  type SitemapCatalogInput,
} from "./sitemap.js";

export interface EnsureSitemapOptions {
  appRoot: string;
  siteOrigin?: string;
  loadCatalog?: () => Promise<SitemapCatalogInput>;
}

export interface EnsureSitemapResult {
  created: boolean;
  path: string;
  urlCount: number;
  dynamicIncluded: boolean;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Generates `dist/client/sitemap.xml` during build unless a sitemap already exists. */
export async function ensureSitemapFile(
  options: EnsureSitemapOptions,
): Promise<EnsureSitemapResult> {
  const publicSitemapPath = path.resolve(options.appRoot, "public/sitemap.xml");
  const distSitemapPath = path.resolve(options.appRoot, "dist/client/sitemap.xml");

  if (await fileExists(distSitemapPath)) {
    return {
      created: false,
      path: distSitemapPath,
      urlCount: 0,
      dynamicIncluded: false,
    };
  }

  if (await fileExists(publicSitemapPath)) {
    await fs.mkdir(path.dirname(distSitemapPath), { recursive: true });
    await fs.copyFile(publicSitemapPath, distSitemapPath);
    return {
      created: false,
      path: distSitemapPath,
      urlCount: 0,
      dynamicIncluded: false,
    };
  }

  let dynamicCatalog: SitemapCatalogInput = {};
  let dynamicIncluded = false;
  if (options.loadCatalog) {
    try {
      dynamicCatalog = await options.loadCatalog();
      dynamicIncluded = true;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(
        `[sitemap] Skipping dynamic catalog routes (MongoDB unavailable during build): ${reason}`,
      );
    }
  }

  const routes = [...STATIC_SITEMAP_ROUTES, ...buildDynamicSitemapRoutes(dynamicCatalog)];
  const siteOrigin = options.siteOrigin ?? resolveSiteOrigin();
  const xml = renderSitemapXml(routes, siteOrigin);

  await fs.mkdir(path.dirname(distSitemapPath), { recursive: true });
  await fs.writeFile(distSitemapPath, xml, "utf-8");

  return {
    created: true,
    path: distSitemapPath,
    urlCount: routes.length * 2,
    dynamicIncluded,
  };
}

const isEntrypoint =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const appRoot = path.resolve(__dirname, "..");
  ensureSitemapFile({
    appRoot,
    loadCatalog: () => loadSitemapCatalog(),
  })
    .then((result) => {
      if (!result.created) {
        console.info(`[sitemap] Preserved existing sitemap at ${result.path}`);
        return;
      }
      const mode = result.dynamicIncluded ? "static + catalog" : "static-only";
      console.info(`[sitemap] Generated ${result.path} (${result.urlCount} URLs, ${mode})`);
    })
    .catch((error) => {
      console.error("[sitemap] Failed to generate sitemap.xml:", error);
      process.exit(1);
    });
}
