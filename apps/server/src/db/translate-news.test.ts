import { newsTranslationSchema } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { NEWS_TRANSLATIONS_EN } from "./news-translations-en.js";
import { computeNewsTranslationUpdate, translateNewsCollection } from "./translate-news.js";

function createFakeNewsDb(docs: Record<string, unknown>[]): {
  db: Db;
  getDocs: () => Record<string, unknown>[];
} {
  const state = docs.map((d) => ({ ...d }));

  const db = {
    collection(name: string) {
      if (name !== "news") {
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

describe("translate-news", () => {
  it("validates every entry in NEWS_TRANSLATIONS_EN against newsTranslationSchema", () => {
    const entries = Object.entries(NEWS_TRANSLATIONS_EN);
    expect(entries.length).toBeGreaterThanOrEqual(46);
    for (const [id, translation] of entries) {
      expect(() => newsTranslationSchema.parse(translation), `Invalid entry ${id}`).not.toThrow();
    }
  });

  it("computes updates for untranslated docs, skips existing unless --force, skips deleted missing, and flags missing active IDs", () => {
    expect(computeNewsTranslationUpdate({ _id: "1", id: "NOV-49" }, { force: false })).toEqual({
      status: "update",
      $set: { "translations.en": NEWS_TRANSLATIONS_EN["NOV-49"] },
    });

    expect(
      computeNewsTranslationUpdate(
        {
          _id: "2",
          id: "NOV-49",
          translations: { en: { title: "Custom", description: "Custom" } },
        },
        { force: false },
      ),
    ).toEqual({ status: "skip" });

    expect(
      computeNewsTranslationUpdate(
        {
          _id: "2",
          id: "NOV-49",
          translations: { en: { title: "Custom", description: "Custom" } },
        },
        { force: true },
      ),
    ).toEqual({
      status: "update",
      $set: { "translations.en": NEWS_TRANSLATIONS_EN["NOV-49"] },
    });

    expect(
      computeNewsTranslationUpdate({ _id: "3", id: "NOV-9999", deleted: true }, { force: false }),
    ).toEqual({ status: "skip" });

    expect(computeNewsTranslationUpdate({ _id: "4", id: "NOV-9999" }, { force: false })).toEqual({
      status: "missing",
    });
  });

  it("supports dry-run previews and batch bulk writes", async () => {
    const fake = createFakeNewsDb([
      { _id: "1", id: "NOV-49", title: "Laminado de cejas Elan", description: "<p>ES</p>" },
      { _id: "2", id: "NOV-48", title: "Estensiones", description: "<p>ES</p>" },
    ]);

    const dry = await translateNewsCollection(fake.db, {
      dryRun: true,
      force: false,
      batchSize: 1,
    });
    expect(dry.matchedCount).toBe(2);
    expect(dry.modifiedCount).toBe(0);
    expect(fake.getDocs()[0]?.translations).toBeUndefined();

    const applied = await translateNewsCollection(fake.db, {
      dryRun: false,
      force: false,
      batchSize: 1,
    });
    expect(applied.matchedCount).toBe(2);
    expect(applied.modifiedCount).toBe(2);
    expect(fake.getDocs()[0]?.translations).toEqual({ en: NEWS_TRANSLATIONS_EN["NOV-49"] });
    expect(fake.getDocs()[1]?.translations).toEqual({ en: NEWS_TRANSLATIONS_EN["NOV-48"] });
  });
});
