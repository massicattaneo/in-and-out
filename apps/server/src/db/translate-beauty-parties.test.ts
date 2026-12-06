import { beautyPartyTranslationSchema } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { BEAUTY_PARTY_TRANSLATIONS_EN } from "./beauty-party-translations-en.js";
import {
  computeBeautyPartyTranslationUpdate,
  parseTranslateArgs,
  translateBeautyPartiesCollection,
} from "./translate-beauty-parties.js";

function createFakeBeautyPartiesDb(docs: Record<string, unknown>[]): {
  db: Db;
  getDocs: () => Record<string, unknown>[];
} {
  const state = docs.map((d) => ({ ...d }));

  const db = {
    collection(name: string) {
      if (name !== "beautyParties") {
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

describe("translate-beauty-parties", () => {
  it("validates every entry in BEAUTY_PARTY_TRANSLATIONS_EN against beautyPartyTranslationSchema", () => {
    const entries = Object.entries(BEAUTY_PARTY_TRANSLATIONS_EN);
    expect(entries.length).toBeGreaterThanOrEqual(4);
    for (const [id, translation] of entries) {
      expect(
        () => beautyPartyTranslationSchema.parse(translation),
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

  it("computes updates for untranslated docs, skips existing unless --force, skips deleted missing, and flags missing active IDs", () => {
    expect(
      computeBeautyPartyTranslationUpdate({ _id: "1", id: "BEA-1" }, { force: false }),
    ).toEqual({
      status: "update",
      $set: { "translations.en": BEAUTY_PARTY_TRANSLATIONS_EN["BEA-1"] },
    });

    expect(
      computeBeautyPartyTranslationUpdate(
        {
          _id: "2",
          id: "BEA-1",
          translations: { en: { title: "Custom", description: "Custom" } },
        },
        { force: false },
      ),
    ).toEqual({ status: "skip" });

    expect(
      computeBeautyPartyTranslationUpdate(
        {
          _id: "2",
          id: "BEA-1",
          translations: { en: { title: "Custom", description: "Custom" } },
        },
        { force: true },
      ),
    ).toEqual({
      status: "update",
      $set: { "translations.en": BEAUTY_PARTY_TRANSLATIONS_EN["BEA-1"] },
    });

    expect(
      computeBeautyPartyTranslationUpdate(
        { _id: "3", id: "BEA-9999", deleted: true },
        { force: false },
      ),
    ).toEqual({ status: "skip" });

    expect(
      computeBeautyPartyTranslationUpdate({ _id: "4", id: "BEA-9999" }, { force: false }),
    ).toEqual({
      status: "missing",
    });
  });

  it("supports dry-run previews and batch bulk writes", async () => {
    const fake = createFakeBeautyPartiesDb([
      { _id: "1", id: "BEA-1", title: "Pack Make up Party", description: "<ul></ul>" },
      { _id: "2", id: "BEA-2", title: "Pack Basic", description: "<ul></ul>" },
    ]);

    const dry = await translateBeautyPartiesCollection(fake.db, {
      dryRun: true,
      force: false,
      batchSize: 1,
    });
    expect(dry.matchedCount).toBe(2);
    expect(dry.modifiedCount).toBe(0);
    expect(fake.getDocs()[0]?.translations).toBeUndefined();

    const applied = await translateBeautyPartiesCollection(fake.db, {
      dryRun: false,
      force: false,
      batchSize: 1,
    });
    expect(applied.matchedCount).toBe(2);
    expect(applied.modifiedCount).toBe(2);
    expect(fake.getDocs()[0]?.translations).toEqual({
      en: BEAUTY_PARTY_TRANSLATIONS_EN["BEA-1"],
    });
    expect(fake.getDocs()[1]?.translations).toEqual({
      en: BEAUTY_PARTY_TRANSLATIONS_EN["BEA-2"],
    });
  });
});
