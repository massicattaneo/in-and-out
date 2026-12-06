import { bonusTranslationSchema, type BonusTranslation } from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import { BONUS_TRANSLATIONS_EN } from "./bonus-translations-en.js";
import {
  parseTranslateArgs,
  runCollectionTranslation,
  streamAndTranslateCollection,
  type TranslateCliOptions,
  type TranslateCollectionResult,
  type TranslationUpdateResult,
} from "./translate-utils.js";

export type { TranslateCliOptions };
export type TranslateBonusesResult = TranslateCollectionResult;
export { parseTranslateArgs };

function isSameTranslation(existing: unknown, next: BonusTranslation): boolean {
  if (!existing || typeof existing !== "object") return false;
  const parsed = bonusTranslationSchema.safeParse(existing);
  if (!parsed.success) return false;
  return parsed.data.title === next.title && parsed.data.description === next.description;
}

/** Computes the `$set` update for `translations.en` on a bonus card document, or `skip`/`missing`. */
export function computeBonusTranslationUpdate(
  doc: Document,
  options: { force: boolean },
  dictionary: Readonly<Record<string, BonusTranslation>> = BONUS_TRANSLATIONS_EN,
): TranslationUpdateResult {
  const code = typeof doc.id === "string" ? doc.id.trim() : "";
  if (!code || !dictionary[code]) {
    return { status: "missing" };
  }

  const nextEn = bonusTranslationSchema.parse(dictionary[code]);
  const existingTranslations =
    doc.translations && typeof doc.translations === "object"
      ? (doc.translations as Record<string, unknown>)
      : undefined;
  const existingEn = existingTranslations?.en;

  if (!options.force && existingEn !== undefined) {
    const parsedExisting = bonusTranslationSchema.safeParse(existingEn);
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

/** Streams the `bonusCards` collection and writes missing or updated English translations. */
export async function translateBonusesCollection(
  db: Db,
  options: { dryRun: boolean; force: boolean; batchSize: number },
  dictionary: Readonly<Record<string, BonusTranslation>> = BONUS_TRANSLATIONS_EN,
): Promise<TranslateBonusesResult> {
  return streamAndTranslateCollection(db, "bonusCards", options, (doc) =>
    computeBonusTranslationUpdate(doc, { force: options.force }, dictionary),
  );
}

export const TRANSLATE_BONUSES_USAGE = `Usage: pnpm db:translate:bonuses [options]

Populates \`translations.en\` ({ title, description }) on documents in the \`bonusCards\` collection.

Options:
  --dry-run                Preview how many bonus card documents would be updated without writing
  --force                  Overwrite existing valid \`translations.en\` entries with the dictionary values
  --batch-size=100         Bulk write batch size (default: 100)
  --target-uri=<uri>       Override target MongoDB URI (default: MONGODB_URI or local)
  --target-db=<name>       Override target database name
  --allow-non-local-target Allow modifying a non-local MongoDB target
  -h, --help               Show this help message`;

/** Executes the bonus translation update against the configured MongoDB database. */
export async function runBonusesTranslation(
  options: TranslateCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TranslateBonusesResult> {
  return runCollectionTranslation(options, "bonuses", translateBonusesCollection, env);
}
