import { stripTrailingSlashes } from "@in-and-out/domain";
import { resolveSiteOrigin } from "./sitemap.js";

export const ROBOTS_DISALLOW_PATHS = [
  "/api/",
  "/trpc/",
  "/es/acceso",
  "/en/login",
  "/es/mi-cuenta",
  "/en/account",
  "/es/cesta",
  "/en/checkout",
  "/es/mi-tarjeta-regalo/",
  "/en/my-gift-card/",
] as const;

/** Renders `robots.txt` allowing public catalog/marketing pages while disallowing APIs and private routes. */
export function renderRobotsTxt(siteOrigin = resolveSiteOrigin()): string {
  const normalizedOrigin = stripTrailingSlashes(siteOrigin);

  return [
    "User-agent: *",
    "Allow: /",
    ...ROBOTS_DISALLOW_PATHS.map((entry) => `Disallow: ${entry}`),
    "",
    `Sitemap: ${normalizedOrigin}/sitemap.xml`,
    "",
  ].join("\n");
}
