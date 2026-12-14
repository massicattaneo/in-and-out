import { treatmentTranslationSchema } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  computeTreatmentTranslationUpdate,
  parseTranslateArgs,
  translateTreatmentsCollection,
} from "./translate-treatments.js";
import { TREATMENT_TRANSLATIONS_EN } from "./treatment-translations-en.js";

function createFakeTreatmentsDb(docs: Record<string, unknown>[]): {
  db: Db;
  getDocs: () => Record<string, unknown>[];
} {
  const state = docs.map((d) => ({ ...d }));

  const db = {
    collection(name: string) {
      if (name !== "treatments") {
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

describe("translate-treatments", () => {
  it("validates every entry in TREATMENT_TRANSLATIONS_EN against treatmentTranslationSchema", () => {
    const entries = Object.entries(TREATMENT_TRANSLATIONS_EN);
    expect(entries.length).toBeGreaterThanOrEqual(128);
    for (const [id, translation] of entries) {
      expect(
        () => treatmentTranslationSchema.parse(translation),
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

  it("computes updates for untranslated docs, skips existing unless --force, and flags missing IDs", () => {
    expect(computeTreatmentTranslationUpdate({ _id: "1", id: "TRT-47" }, { force: false })).toEqual(
      {
        status: "update",
        $set: { "translations.en": TREATMENT_TRANSLATIONS_EN["TRT-47"] },
      },
    );

    expect(
      computeTreatmentTranslationUpdate(
        {
          _id: "2",
          id: "TRT-47",
          translations: { en: { type: "Threading", title: "Custom", description: "Custom" } },
        },
        { force: false },
      ),
    ).toEqual({ status: "skip" });

    expect(
      computeTreatmentTranslationUpdate(
        {
          _id: "2",
          id: "TRT-47",
          translations: { en: { type: "Threading", title: "Custom", description: "Custom" } },
        },
        { force: true },
      ),
    ).toEqual({
      status: "update",
      $set: { "translations.en": TREATMENT_TRANSLATIONS_EN["TRT-47"] },
    });

    expect(
      computeTreatmentTranslationUpdate({ _id: "3", id: "TRT-9999" }, { force: false }),
    ).toEqual({
      status: "missing",
    });
  });

  it("updates treatments in bulk and respects dryRun mode", async () => {
    const { db, getDocs } = createFakeTreatmentsDb([
      { _id: "1", id: "TRT-47", title: "Diseño y depilación de cejas" },
      { _id: "2", id: "TRT-10", title: "Higiene Facial Biologique" },
      { _id: "3", id: "TRT-9999", title: "Desconocido" },
    ]);

    const dry = await translateTreatmentsCollection(db, {
      dryRun: true,
      force: false,
      batchSize: 1,
    });
    expect(dry.totalCount).toBe(3);
    expect(dry.matchedCount).toBe(2);
    expect(dry.modifiedCount).toBe(0);
    expect(dry.missingIds).toEqual(["TRT-9999"]);
    expect(getDocs()[0]?.translations).toBeUndefined();

    const applied = await translateTreatmentsCollection(db, {
      dryRun: false,
      force: false,
      batchSize: 1,
    });
    expect(applied.modifiedCount).toBe(2);
    expect((getDocs()[0]?.translations as { en: { title: string } }).en.title).toBe(
      TREATMENT_TRANSLATIONS_EN["TRT-47"]!.title,
    );
  });
});
