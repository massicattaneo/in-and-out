import { productTranslationSchema } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { PRODUCT_TRANSLATIONS_EN } from "./product-translations-en.js";
import {
  computeProductTranslationUpdate,
  parseTranslateArgs,
  translateProductsCollection,
} from "./translate-products.js";

function createFakeProductsDb(docs: Record<string, unknown>[]): {
  db: Db;
  getDocs: () => Record<string, unknown>[];
} {
  const state = docs.map((d) => ({ ...d }));

  const db = {
    collection(name: string) {
      if (name !== "products") {
        throw new Error(`Unexpected collection: ${name}`);
      }
      return {
        find() {
          return {
            batchSize() {
              return {
                async *[Symbol.asyncIterator]() {
                  for (const doc of state) {
                    yield doc;
                  }
                },
              };
            },
          };
        },
        async bulkWrite(
          ops: Array<{
            updateOne: { filter: { _id: unknown }; update: { $set: Record<string, unknown> } };
          }>,
        ) {
          let modifiedCount = 0;
          for (const op of ops) {
            const target = state.find((d) => d._id === op.updateOne.filter._id);
            if (!target) continue;
            for (const [path, val] of Object.entries(op.updateOne.update.$set)) {
              if (path === "translations.en") {
                target.translations = {
                  ...(typeof target.translations === "object" && target.translations
                    ? target.translations
                    : {}),
                  en: val,
                };
              }
            }
            modifiedCount += 1;
          }
          return { modifiedCount };
        },
      };
    },
  } as unknown as Db;

  return { db, getDocs: () => state };
}

describe("translate-products", () => {
  it("validates every entry in PRODUCT_TRANSLATIONS_EN against productTranslationSchema", () => {
    const entries = Object.entries(PRODUCT_TRANSLATIONS_EN);
    expect(entries.length).toBeGreaterThanOrEqual(110);
    for (const [id, translation] of entries) {
      expect(
        () => productTranslationSchema.parse(translation),
        `Invalid entry ${id}`,
      ).not.toThrow();
    }
  });

  it("parses CLI flags cleanly", () => {
    expect(parseTranslateArgs(["--dry-run", "--force", "--batch-size=50"])).toEqual({
      help: false,
      dryRun: true,
      force: true,
      allowNonLocalTarget: false,
      batchSize: 50,
    });
    expect(() => parseTranslateArgs(["--batch-size=0"])).toThrow();
    expect(() => parseTranslateArgs(["--unknown"])).toThrow();
  });

  it("computes updates for untranslated docs, skips existing unless --force, skips deleted, and flags missing IDs", () => {
    expect(computeProductTranslationUpdate({ _id: "1", id: "PRD-84" }, { force: false })).toEqual({
      status: "update",
      $set: { "translations.en": PRODUCT_TRANSLATIONS_EN["PRD-84"] },
    });

    expect(
      computeProductTranslationUpdate(
        {
          _id: "2",
          id: "PRD-84",
          translations: {
            en: {
              brand: "Biologique Recherche",
              category: "Lips",
              title: "Custom",
              quantity: "15ml",
              description: "Custom",
            },
          },
        },
        { force: false },
      ),
    ).toEqual({ status: "skip" });

    expect(
      computeProductTranslationUpdate(
        {
          _id: "2",
          id: "PRD-84",
          translations: {
            en: {
              brand: "Biologique Recherche",
              category: "Lips",
              title: "Custom",
              quantity: "15ml",
              description: "Custom",
            },
          },
        },
        { force: true },
      ),
    ).toEqual({
      status: "update",
      $set: { "translations.en": PRODUCT_TRANSLATIONS_EN["PRD-84"] },
    });

    expect(
      computeProductTranslationUpdate(
        { _id: "3", id: "PRD-9999", deleted: true },
        { force: false },
      ),
    ).toEqual({ status: "skip" });

    expect(computeProductTranslationUpdate({ _id: "4", id: "PRD-9999" }, { force: false })).toEqual(
      {
        status: "missing",
      },
    );
  });

  it("updates products in bulk and respects dryRun mode", async () => {
    const { db, getDocs } = createFakeProductsDb([
      { _id: "1", id: "PRD-84", title: "Biologique Recherche: Biokiss" },
      { _id: "2", id: "PRD-129", title: "Natura Bisse: C+C Vitamin Complex" },
      { _id: "3", id: "PRD-9999", title: "Desconocido" },
    ]);

    const dry = await translateProductsCollection(db, {
      dryRun: true,
      force: false,
      batchSize: 1,
    });
    expect(dry.totalCount).toBe(3);
    expect(dry.matchedCount).toBe(2);
    expect(dry.modifiedCount).toBe(0);
    expect(dry.missingIds).toEqual(["PRD-9999"]);
    expect(getDocs()[0]?.translations).toBeUndefined();

    const applied = await translateProductsCollection(db, {
      dryRun: false,
      force: false,
      batchSize: 1,
    });
    expect(applied.modifiedCount).toBe(2);
    expect((getDocs()[0]?.translations as { en: { category: string } }).en.category).toBe(
      PRODUCT_TRANSLATIONS_EN["PRD-84"]!.category,
    );
  });
});
