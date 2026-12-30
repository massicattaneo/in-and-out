import type { PublicTreatment } from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import { filterOnlineTreatments } from "./booking/bookingSchedule";
import {
  damerauLevenshteinWithin,
  normalizeSearchText,
  rankSmartSearchItems,
  tokenizeSearchQuery,
} from "./smartSearch";

function makeTreatment(
  overrides: Partial<PublicTreatment> & {
    id: PublicTreatment["id"];
    title: string;
    type: string;
  },
): PublicTreatment {
  return {
    description: "",
    photo: "",
    price: 25,
    averageDuration: 30,
    position: 1,
    canBookOnline: true,
    ...overrides,
  };
}

const SHARED_THREADING_DESCRIPTION =
  "In and Out, salón de belleza pionero en la capital en el diseño y depilación de cejas con hilo orgánico.";

describe("smartSearch", () => {
  it("normalizes accents, case, and punctuation", () => {
    expect(normalizeSearchText("Diseño y depilación de cejas · 60´")).toBe(
      "diseno y depilacion de cejas 60",
    );
    expect(normalizeSearchText("Natura Bissé")).toBe("natura bisse");
  });

  it("drops connector stop-words in multi-word queries while preserving single-word tokens", () => {
    expect(tokenizeSearchQuery("depilacion de cejas")).toEqual(["depilacion", "cejas"]);
    expect(tokenizeSearchQuery("de")).toEqual(["de"]);
    expect(tokenizeSearchQuery("   ")).toEqual([]);
  });

  it("computes bounded Damerau-Levenshtein edit distance including transpositions", () => {
    expect(damerauLevenshteinWithin("cjeas", "cejas", 1)).toBe(1);
    expect(damerauLevenshteinWithin("depilcaion", "depilacion", 2)).toBe(1);
    expect(damerauLevenshteinWithin("masaje", "pedicura", 1)).toBeGreaterThan(1);
  });

  it("matches reversed word order, accents, prefixes, cross-field queries, and typos without boilerplate noise", () => {
    const catalog = [
      makeTreatment({
        id: "TRT-1",
        title: "Diseño y depilación de cejas",
        type: "Depilación con Hilo",
        description: SHARED_THREADING_DESCRIPTION,
      }),
      makeTreatment({
        id: "TRT-2",
        title: "Cuello",
        type: "Depilación con Hilo",
        description: SHARED_THREADING_DESCRIPTION,
      }),
      makeTreatment({
        id: "TRT-3",
        title: "Labio superior",
        type: "Depilación con Hilo",
        description: SHARED_THREADING_DESCRIPTION,
      }),
      makeTreatment({
        id: "TRT-4",
        title: "Masaje manual 60´",
        type: "Masajes",
        description: "Relajante corporal completo con aromaterapia",
      }),
      makeTreatment({
        id: "TRT-5",
        title: "Diamond Cocoon Experience",
        type: "Natura Bissé",
        description: "Tratamiento facial antioxidante",
      }),
    ];

    // Reversed word order ("cejas depilacion") returns ONLY the direct cejas match, not Cuello/Labio superior
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "cejas depilacion",
        activeCategory: "all",
        locale: "es",
      }).map((t) => t.id),
    ).toEqual(["TRT-1"]);

    // Partial prefix tokens in reversed order ("cej depil")
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "cej depil",
        activeCategory: "all",
        locale: "es",
      }).map((t) => t.id),
    ).toEqual(["TRT-1"]);

    // Cross-field query (title + category: "hilo cejas")
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "hilo cejas",
        activeCategory: "all",
        locale: "es",
      }).map((t) => t.id),
    ).toEqual(["TRT-1"]);

    // Typos / transpositions ("cjeas depilcaion" and "natura bise")
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "cjeas depilcaion",
        activeCategory: "all",
        locale: "es",
      }).map((t) => t.id),
    ).toEqual(["TRT-1"]);
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "natura bise",
        activeCategory: "all",
        locale: "es",
      }).map((t) => t.id),
    ).toEqual(["TRT-5"]);

    // Punctuation stripped ("masaje 60")
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "masaje 60",
        activeCategory: "all",
        locale: "es",
      }).map((t) => t.id),
    ).toEqual(["TRT-4"]);

    // Falls back to description search when no title/category matches directly
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "aromaterapia",
        activeCategory: "all",
        locale: "es",
      }).map((t) => t.id),
    ).toEqual(["TRT-4"]);

    // Non-matching query still returns empty
    expect(
      filterOnlineTreatments({
        treatments: catalog,
        searchQuery: "xyznonexistent",
        activeCategory: "all",
        locale: "es",
      }),
    ).toEqual([]);
  });

  it("ranks title matches above category-only matches and excludes description-only noise when direct matches exist", () => {
    const items = [
      {
        id: "desc-only",
        title: "Ritual Glow",
        category: "Corporales",
        description: "Incluye masaje facial",
      },
      {
        id: "cat-match",
        title: "Higiene Profunda",
        category: "Masaje Facial",
        description: "Limpieza",
      },
      {
        id: "title-match",
        title: "Masaje Facial Kobido",
        category: "Faciales",
        description: "Reafirmante",
      },
    ];
    const ranked = rankSmartSearchItems({
      items,
      query: "masaje facial",
      getFields: (item) => [
        { text: item.title, weight: 3 },
        { text: item.category, weight: 1.8 },
        { text: item.description, weight: 1 },
      ],
    });
    expect(ranked.map((item) => item.id)).toEqual(["title-match", "cat-match"]);
  });
});
