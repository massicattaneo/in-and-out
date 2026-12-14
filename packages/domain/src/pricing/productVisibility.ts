import { z } from "zod";
import { trimChar } from "../formatting/strings.js";

/** Configuration rule controlling whether a product brand or category requires sign-in to view prices. */
export const productPriceVisibilityRuleSchema = z.object({
  brand: z.string().min(1),
  requireAuthForPrice: z.boolean(),
  hidePriceInPublicFeeds: z.boolean().default(true),
});
export type ProductPriceVisibilityRule = z.infer<typeof productPriceVisibilityRuleSchema>;

export const productPriceVisibilityConfigSchema = z.object({
  rules: z.array(productPriceVisibilityRuleSchema),
});
export type ProductPriceVisibilityConfig = z.infer<typeof productPriceVisibilityConfigSchema>;

/**
 * Extensible product price visibility policy.
 * Add new entries to `rules` to require customer authentication for additional brands.
 */
export const PRODUCT_PRICE_VISIBILITY_CONFIG: ProductPriceVisibilityConfig =
  productPriceVisibilityConfigSchema.parse({
    rules: [
      {
        brand: "Biologique Recherche",
        requireAuthForPrice: true,
        hidePriceInPublicFeeds: true,
      },
    ],
  });

/** Normalizes brand labels and slugs (e.g. "Biologique Recherche" / "biologique-recherche") for matching. */
export function normalizeBrandKey(brand: string): string {
  return trimChar(
    brand
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
}

/** Returns the matching visibility rule for a product, if configured. */
export function findProductPriceVisibilityRule(
  product: { brand: string },
  config: ProductPriceVisibilityConfig = PRODUCT_PRICE_VISIBILITY_CONFIG,
): ProductPriceVisibilityRule | undefined {
  const targetKey = normalizeBrandKey(product.brand);
  if (!targetKey) return undefined;
  return config.rules.find((rule) => normalizeBrandKey(rule.brand) === targetKey);
}

/** Returns true when viewing this product's price requires an authenticated session. */
export function requiresAuthForProductPrice(
  product: { brand: string },
  config: ProductPriceVisibilityConfig = PRODUCT_PRICE_VISIBILITY_CONFIG,
): boolean {
  return Boolean(findProductPriceVisibilityRule(product, config)?.requireAuthForPrice);
}

/** Returns true when the current viewer is allowed to see this product's price and add it to the bag. */
export function canViewProductPrice(
  product: { brand: string },
  authenticated: boolean,
  config: ProductPriceVisibilityConfig = PRODUCT_PRICE_VISIBILITY_CONFIG,
): boolean {
  if (authenticated) return true;
  return !requiresAuthForProductPrice(product, config);
}
