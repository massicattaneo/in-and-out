import { describe, expect, it } from "vitest";
import {
  getBlackFriday,
  getEasterSunday,
  getFirstSundayOfMay,
  isSeasonalCatalogPath,
  isSeasonalHomepagePath,
  isSeasonalThemeForced,
  resolveSeasonalMountMode,
  resolveSeasonalTheme,
  SEASONAL_THEME_IDS,
} from "./resolveTheme";

describe("movable holiday calculators", () => {
  it("computes Gregorian Easter Sunday accurately", () => {
    expect(getEasterSunday(2026)).toEqual(new Date(2026, 3, 5)); // April 5, 2026
    expect(getEasterSunday(2027)).toEqual(new Date(2027, 2, 28)); // March 28, 2027
    expect(getEasterSunday(2028)).toEqual(new Date(2028, 3, 16)); // April 16, 2028
  });

  it("computes the 1st Sunday of May (Mother's Day in Spain)", () => {
    expect(getFirstSundayOfMay(2026)).toEqual(new Date(2026, 4, 3)); // May 3, 2026
    expect(getFirstSundayOfMay(2027)).toEqual(new Date(2027, 4, 2)); // May 2, 2027
  });

  it("computes Black Friday (day after 4th Thursday of November)", () => {
    expect(getBlackFriday(2026)).toEqual(new Date(2026, 10, 27)); // Nov 27, 2026
    expect(getBlackFriday(2027)).toEqual(new Date(2027, 10, 26)); // Nov 26, 2027
  });
});

describe("resolveSeasonalTheme", () => {
  it("activates New Year on Dec 31 – Jan 1 and Christmas snow on the rest of Dec 1 – Jan 6", () => {
    expect(resolveSeasonalTheme({ now: new Date(2026, 11, 1) })).toBe("snow");
    expect(resolveSeasonalTheme({ now: new Date(2026, 11, 25) })).toBe("snow");
    expect(resolveSeasonalTheme({ now: new Date(2026, 11, 30) })).toBe("snow");
    expect(resolveSeasonalTheme({ now: new Date(2026, 11, 31) })).toBe("newyear");
    expect(resolveSeasonalTheme({ now: new Date(2027, 0, 1) })).toBe("newyear");
    expect(resolveSeasonalTheme({ now: new Date(2027, 0, 2) })).toBe("snow");
    expect(resolveSeasonalTheme({ now: new Date(2027, 0, 6) })).toBe("snow");
    expect(resolveSeasonalTheme({ now: new Date(2027, 0, 7) })).toBeNull();
  });

  it("activates Valentine's hearts (Feb 8 – 15) and Women's Day (Mar 7 – 9)", () => {
    expect(resolveSeasonalTheme({ now: new Date(2026, 1, 14) })).toBe("hearts");
    expect(resolveSeasonalTheme({ now: new Date(2026, 2, 8) })).toBe("womensday");
    expect(resolveSeasonalTheme({ now: new Date(2026, 2, 10) })).toBeNull();
  });

  it("activates Spring (Mar 20 – 27) and Easter (Maundy Thursday – Easter Monday) with Easter taking priority", () => {
    expect(resolveSeasonalTheme({ now: new Date(2026, 2, 21) })).toBe("spring");
    expect(resolveSeasonalTheme({ now: new Date(2026, 3, 2) })).toBe("easter"); // Maundy Thursday 2026
    expect(resolveSeasonalTheme({ now: new Date(2026, 3, 5) })).toBe("easter"); // Easter Sunday 2026
    expect(resolveSeasonalTheme({ now: new Date(2026, 3, 6) })).toBe("easter"); // Easter Monday 2026
    expect(resolveSeasonalTheme({ now: new Date(2026, 3, 7) })).toBeNull();
    // In 2027 Easter Sunday is March 28, so Maundy Thursday (March 25) overlaps Spring -> Easter wins
    expect(resolveSeasonalTheme({ now: new Date(2027, 2, 25) })).toBe("easter");
  });

  it("activates Mother's Day, San Juan, Ferragosto, Halloween, and Black Friday", () => {
    expect(resolveSeasonalTheme({ now: new Date(2026, 4, 3) })).toBe("mothersday");
    expect(resolveSeasonalTheme({ now: new Date(2026, 5, 23) })).toBe("sanjuan");
    expect(resolveSeasonalTheme({ now: new Date(2026, 7, 15) })).toBe("ferragosto");
    expect(resolveSeasonalTheme({ now: new Date(2026, 9, 31) })).toBe("halloween");
    expect(resolveSeasonalTheme({ now: new Date(2026, 10, 1) })).toBe("halloween");
    expect(resolveSeasonalTheme({ now: new Date(2026, 10, 27) })).toBe("blackfriday");
    expect(resolveSeasonalTheme({ now: new Date(2026, 10, 30) })).toBe("blackfriday"); // Cyber Monday
  });

  it("returns null outside seasonal windows", () => {
    expect(resolveSeasonalTheme({ now: new Date(2026, 6, 10) })).toBeNull();
  });

  it("supports explicit query overrides for all 11 themes and disabling via off/none", () => {
    const summer = new Date(2026, 6, 10);
    for (const id of SEASONAL_THEME_IDS) {
      expect(resolveSeasonalTheme({ now: summer, search: `?season=${id}` })).toBe(id);
      expect(isSeasonalThemeForced(`?season=${id}`)).toBe(true);
    }

    const christmas = new Date(2026, 11, 25);
    expect(resolveSeasonalTheme({ now: christmas, search: "?season=off" })).toBeNull();
    expect(resolveSeasonalTheme({ now: christmas, search: "?season=none" })).toBeNull();
    expect(isSeasonalThemeForced("?season=off")).toBe(false);
  });
});

describe("isSeasonalHomepagePath", () => {
  it("matches only root and localized homepages", () => {
    expect(isSeasonalHomepagePath("/")).toBe(true);
    expect(isSeasonalHomepagePath("/es")).toBe(true);
    expect(isSeasonalHomepagePath("/es/")).toBe(true);
    expect(isSeasonalHomepagePath("/en")).toBe(true);
    expect(isSeasonalHomepagePath("/en/")).toBe(true);
  });

  it("rejects inner pages", () => {
    expect(isSeasonalHomepagePath("/es/tratamientos")).toBe(false);
    expect(isSeasonalHomepagePath("/en/products")).toBe(false);
    expect(isSeasonalHomepagePath("/es/reservar")).toBe(false);
    expect(isSeasonalHomepagePath("/en/book")).toBe(false);
  });
});

describe("isSeasonalCatalogPath & resolveSeasonalMountMode", () => {
  it("matches catalog list, category, and detail routes in ES and EN", () => {
    const catalogPaths = [
      "/es/tratamientos",
      "/es/tratamientos/facial",
      "/es/tratamientos/facial/higienes",
      "/en/treatments",
      "/en/treatments/facial/cleansing",
      "/es/productos",
      "/es/productos/cremas/serum",
      "/en/products",
      "/es/bonos",
      "/es/bonos/bono-5",
      "/en/packs",
      "/en/packs/pack-5",
      "/es/beauty-parties",
      "/es/beauty-parties/party-vip",
      "/en/beauty-parties",
      "/es/tarifa-de-precios",
      "/en/price-list",
    ];

    for (const path of catalogPaths) {
      expect(isSeasonalCatalogPath(path)).toBe(true);
      expect(resolveSeasonalMountMode(path)).toBe("banner");
    }
  });

  it("excludes booking, legal, gift, editorial, and account pages", () => {
    const excludedPaths = [
      "/es/reservar",
      "/en/book",
      "/es/regala-belleza",
      "/en/gift-beauty",
      "/es/privacidad",
      "/en/privacy",
      "/es/terminos-y-condiciones",
      "/en/terms",
      "/es/novedades",
      "/en/news",
      "/es/comentarios",
      "/es/fotos",
      "/es/newsletter",
      "/es/trabaja-con-nosotros",
      "/es/mi-cuenta",
      "/es/cesta",
    ];

    for (const path of excludedPaths) {
      expect(isSeasonalCatalogPath(path)).toBe(false);
      expect(resolveSeasonalMountMode(path)).toBeNull();
    }
  });

  it("returns homepage mode for root and localized homepages", () => {
    expect(resolveSeasonalMountMode("/")).toBe("homepage");
    expect(resolveSeasonalMountMode("/es")).toBe("homepage");
    expect(resolveSeasonalMountMode("/en/")).toBe("homepage");
  });
});
