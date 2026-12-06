import { describe, expect, it } from "vitest";
import {
  canViewProductPrice,
  normalizeBrandKey,
  PRODUCT_PRICE_VISIBILITY_CONFIG,
  productPriceVisibilityConfigSchema,
  requiresAuthForProductPrice,
} from "./productVisibility.js";

describe("productVisibility config", () => {
  it("requires authentication for Biologique Recherche prices regardless of case or slug format", () => {
    expect(normalizeBrandKey("Biologique Recherche")).toBe("biologique-recherche");
    expect(requiresAuthForProductPrice({ brand: "Biologique Recherche" })).toBe(true);
    expect(requiresAuthForProductPrice({ brand: "biologique-recherche" })).toBe(true);
    expect(requiresAuthForProductPrice({ brand: "Natura Bissé" })).toBe(false);
  });

  it("allows authenticated users to see protected brand prices and hides them for guests", () => {
    expect(canViewProductPrice({ brand: "Biologique Recherche" }, false)).toBe(false);
    expect(canViewProductPrice({ brand: "Biologique Recherche" }, true)).toBe(true);
    expect(canViewProductPrice({ brand: "Natura Bisse" }, false)).toBe(true);
  });

  it("supports extending visibility rules via configuration", () => {
    const customConfig = productPriceVisibilityConfigSchema.parse({
      rules: [
        ...PRODUCT_PRICE_VISIBILITY_CONFIG.rules,
        { brand: "Natura Bissé", requireAuthForPrice: true },
      ],
    });

    expect(requiresAuthForProductPrice({ brand: "Natura Bisse" }, customConfig)).toBe(true);
    expect(canViewProductPrice({ brand: "Natura Bisse" }, false, customConfig)).toBe(false);
    expect(canViewProductPrice({ brand: "Natura Bisse" }, true, customConfig)).toBe(true);
  });
});
