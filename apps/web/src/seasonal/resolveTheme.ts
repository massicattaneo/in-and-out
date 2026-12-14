import {
  getBlackFriday,
  getEasterSunday,
  getFirstSundayOfMay,
  resolveScheduledSeasonalAnimation,
  SEASONAL_ANIMATION_IDS,
  stripTrailingSlashes,
  type SeasonalAnimationId,
} from "@in-and-out/domain";

export { getBlackFriday, getEasterSunday, getFirstSundayOfMay };

export const SEASONAL_THEME_IDS = SEASONAL_ANIMATION_IDS;
export type SeasonalThemeId = SeasonalAnimationId;

const THEME_ID_SET: ReadonlySet<string> = new Set(SEASONAL_THEME_IDS);

export interface SeasonalResolverOptions {
  now?: Date;
  search?: string;
}

function isThemeId(value: string | undefined): value is SeasonalThemeId {
  return value !== undefined && THEME_ID_SET.has(value);
}

/**
 * Resolves the active seasonal embellishment theme.
 *
 * Priority:
 * 1. Explicit query parameter override: `?season=<themeId>` or `?season=off` / `none`
 * 2. Shared automatic calendar schedule (`resolveScheduledSeasonalAnimation`).
 */
export function resolveSeasonalTheme(
  options: SeasonalResolverOptions = {},
): SeasonalThemeId | null {
  const search = options.search ?? "";
  if (search) {
    const params = new URLSearchParams(search);
    const override = params.get("season")?.trim().toLowerCase();
    if (isThemeId(override)) {
      return override;
    }
    if (override === "off" || override === "none" || override === "false" || override === "0") {
      return null;
    }
  }

  return resolveScheduledSeasonalAnimation(options.now);
}

/** Returns true when the user explicitly forced a seasonal theme via `?season=...`. */
export function isSeasonalThemeForced(search = ""): boolean {
  if (!search) return false;
  const override = new URLSearchParams(search).get("season")?.trim().toLowerCase();
  return isThemeId(override);
}

/**
 * Returns true only for the public homepage routes (`/`, `/es`, `/en`, with optional trailing slash).
 */
export function isSeasonalHomepagePath(pathname: string): boolean {
  const normalized = stripTrailingSlashes(pathname.trim().toLowerCase()) || "/";
  return normalized === "/" || normalized === "/es" || normalized === "/en";
}

const SEASONAL_CATALOG_PREFIXES = [
  "/es/tratamientos",
  "/en/treatments",
  "/es/productos",
  "/en/products",
  "/es/bonos",
  "/en/packs",
  "/es/beauty-parties",
  "/en/beauty-parties",
  "/es/tarifa-de-precios",
  "/en/price-list",
] as const;

/**
 * Returns true for public catalog pages whose dark `#111111` hero header hosts
 * a bounded seasonal canvas overlay (excludes booking, legal, account, etc.).
 */
export function isSeasonalCatalogPath(pathname: string): boolean {
  const normalized = stripTrailingSlashes(pathname.trim().toLowerCase()) || "/";
  return SEASONAL_CATALOG_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

export type SeasonalMountMode = "homepage" | "banner" | null;

export function resolveSeasonalMountMode(pathname: string): SeasonalMountMode {
  if (isSeasonalHomepagePath(pathname)) return "homepage";
  if (isSeasonalCatalogPath(pathname)) return "banner";
  return null;
}
