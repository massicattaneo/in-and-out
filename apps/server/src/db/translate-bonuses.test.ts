import { bonusTranslationSchema } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { BONUS_TRANSLATIONS_EN } from "./bonus-translations-en.js";
import {
  computeBonusTranslationUpdate,
  parseTranslateArgs,
  translateBonusesCollection,
} from "./translate-bonuses.js";

function createFakeBonusCardsDb(docs: Record<string, unknown>[]): {
  db: Db;
  getDocs: () => Record<string, unknown>[];
} {
  const state = docs.map((d) => ({ ...d }));

  const db = {
    collection(name: string) {
      if (name !== "bonusCards") {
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

describe("translate-bonuses", () => {
  it("validates every entry in BONUS_TRANSLATIONS_EN against bonusTranslationSchema", () => {
    const entries = Object.entries(BONUS_TRANSLATIONS_EN);
    expect(entries.length).toBeGreaterThanOrEqual(51);
    for (const [id, translation] of entries) {
      expect(() => bonusTranslationSchema.parse(translation), `Invalid entry ${id}`).not.toThrow();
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

  it("computes updates for untranslated docs, skips existing unless --force, and flags missing IDs", () => {
    expect(computeBonusTranslationUpdate({ _id: "1", id: "TAR-25" }, { force: false })).toEqual({
      status: "update",
      $set: { "translations.en": BONUS_TRANSLATIONS_EN["TAR-25"] },
    });

    expect(
      computeBonusTranslationUpdate(
        {
          _id: "2",
          id: "TAR-25",
          translations: { en: { title: "Custom", description: "Custom" } },
        },
        { force: false },
      ),
    ).toEqual({ status: "skip" });

    expect(
      computeBonusTranslationUpdate(
        {
          _id: "2",
          id: "TAR-25",
          translations: { en: { title: "Custom", description: "Custom" } },
        },
        { force: true },
      ),
    ).toEqual({
      status: "update",
      $set: { "translations.en": BONUS_TRANSLATIONS_EN["TAR-25"] },
    });

    expect(computeBonusTranslationUpdate({ _id: "3", id: "TAR-9999" }, { force: false })).toEqual({
      status: "missing",
    });
  });

  it("updates bonusCards in bulk and respects dryRun mode", async () => {
    const { db, getDocs } = createFakeBonusCardsDb([
      { _id: "1", id: "TAR-25", title: "Hilo Cejas (5 sesiones)" },
      { _id: "2", id: "TAR-52", title: 'Ritual Facial Lifiting Japones "Kobido"' },
      { _id: "3", id: "TAR-9999", title: "Desconocido" },
    ]);

    const dry = await translateBonusesCollection(db, { dryRun: true, force: false, batchSize: 1 });
    expect(dry.totalCount).toBe(3);
    expect(dry.matchedCount).toBe(2);
    expect(dry.modifiedCount).toBe(0);
    expect(dry.missingIds).toEqual(["TAR-9999"]);
    expect(getDocs()[0]?.translations).toBeUndefined();

    const applied = await translateBonusesCollection(db, {
      dryRun: false,
      force: false,
      batchSize: 1,
    });
    expect(applied.modifiedCount).toBe(2);
    expect((getDocs()[0]?.translations as { en: { title: string } }).en.title).toBe(
      BONUS_TRANSLATIONS_EN["TAR-25"]!.title,
    );
  });
});
