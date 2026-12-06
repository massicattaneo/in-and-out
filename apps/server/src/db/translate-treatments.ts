import { treatmentTranslationSchema, type TreatmentTranslation } from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import {
  parseTranslateArgs,
  runCollectionTranslation,
  streamAndTranslateCollection,
  type TranslateCliOptions,
  type TranslateCollectionResult,
  type TranslationUpdateResult,
} from "./translate-utils.js";
import { TREATMENT_TRANSLATIONS_EN } from "./treatment-translations-en.js";

export type { TranslateCliOptions };
export type TranslateTreatmentsResult = TranslateCollectionResult;
export { parseTranslateArgs };

function isSameTranslation(existing: unknown, next: TreatmentTranslation): boolean {
  if (!existing || typeof existing !== "object") return false;
  const parsed = treatmentTranslationSchema.safeParse(existing);
  if (!parsed.success) return false;
  return (
    parsed.data.type === next.type &&
    parsed.data.title === next.title &&
    parsed.data.description === next.description
  );
}

/** Computes the `$set` update for `translations.en` on a treatment document, or `skip`/`missing`. */
export function computeTreatmentTranslationUpdate(
  doc: Document,
  options: { force: boolean },
  dictionary: Readonly<Record<string, TreatmentTranslation>> = TREATMENT_TRANSLATIONS_EN,
): TranslationUpdateResult {
  const code = typeof doc.id === "string" ? doc.id.trim() : "";
  if (!code || !dictionary[code]) {
    return { status: "missing" };
  }

  const nextEn = treatmentTranslationSchema.parse(dictionary[code]);
  const existingTranslations =
    doc.translations && typeof doc.translations === "object"
      ? (doc.translations as Record<string, unknown>)
      : undefined;
  const existingEn = existingTranslations?.en;

  if (!options.force && existingEn !== undefined) {
    const parsedExisting = treatmentTranslationSchema.safeParse(existingEn);
    if (parsedExisting.success) {
      return { status: "skip" };
    }
  }

  if (isSameTranslation(existingEn, nextEn)) {
    return { status: "skip" };
  }

  return {
    status: "update",
    $set: {
      "translations.en": nextEn,
    },
  };
}

/** Streams the `treatments` collection and writes missing or updated English translations. */
export async function translateTreatmentsCollection(
  db: Db,
  options: { dryRun: boolean; force: boolean; batchSize: number },
  dictionary: Readonly<Record<string, TreatmentTranslation>> = TREATMENT_TRANSLATIONS_EN,
): Promise<TranslateTreatmentsResult> {
  return streamAndTranslateCollection(db, "treatments", options, (doc) =>
    computeTreatmentTranslationUpdate(doc, { force: options.force }, dictionary),
  );
}

export const TRANSLATE_TREATMENTS_USAGE = `Usage: pnpm db:translate:treatments [options]

Populates \`translations.en\` ({ type, title, description }) on documents in the \`treatments\` collection.

Options:
  --dry-run                Preview how many treatment documents would be updated without writing
  --force                  Overwrite existing valid \`translations.en\` entries with the dictionary values
  --batch-size=100         Bulk write batch size (default: 100)
  --target-uri=<uri>       Override target MongoDB URI (default: MONGODB_URI or local)
  --target-db=<name>       Override target database name
  --allow-non-local-target Allow modifying a non-local MongoDB target
  -h, --help               Show this help message`;

/** Executes the treatment translation update against the configured MongoDB database. */
export async function runTreatmentsTranslation(
  options: TranslateCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TranslateTreatmentsResult> {
  return runCollectionTranslation(options, "treatments", translateTreatmentsCollection, env);
}
