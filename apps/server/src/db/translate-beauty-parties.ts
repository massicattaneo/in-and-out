import { beautyPartyTranslationSchema, type BeautyPartyTranslation } from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import { BEAUTY_PARTY_TRANSLATIONS_EN } from "./beauty-party-translations-en.js";
import {
  parseTranslateArgs,
  runCollectionTranslation,
  streamAndTranslateCollection,
  type TranslateCliOptions,
  type TranslateCollectionResult,
  type TranslationUpdateResult,
} from "./translate-utils.js";

export type { TranslateCliOptions };
export type TranslateBeautyPartiesResult = TranslateCollectionResult;
export { parseTranslateArgs };

function isSameTranslation(existing: unknown, next: BeautyPartyTranslation): boolean {
  if (!existing || typeof existing !== "object") return false;
  const parsed = beautyPartyTranslationSchema.safeParse(existing);
  if (!parsed.success) return false;
  return parsed.data.title === next.title && parsed.data.description === next.description;
}

function readExistingEnglishTranslation(doc: Document): unknown {
  if (!doc.translations || typeof doc.translations !== "object") {
    return undefined;
  }
  return (doc.translations as Record<string, unknown>).en;
}

function shouldSkipExistingTranslation(
  existingEn: unknown,
  nextEn: BeautyPartyTranslation,
  force: boolean,
): boolean {
  if (
    !force &&
    existingEn !== undefined &&
    beautyPartyTranslationSchema.safeParse(existingEn).success
  ) {
    return true;
  }
  return isSameTranslation(existingEn, nextEn);
}

/** Computes the `$set` update for `translations.en` on a beauty party document, or `skip`/`missing`. */
export function computeBeautyPartyTranslationUpdate(
  doc: Document,
  options: { force: boolean },
  dictionary: Readonly<Record<string, BeautyPartyTranslation>> = BEAUTY_PARTY_TRANSLATIONS_EN,
): TranslationUpdateResult {
  const code = typeof doc.id === "string" ? doc.id.trim() : "";
  const rawTranslation = code ? dictionary[code] : undefined;
  if (!rawTranslation) {
    return doc.deleted === true ? { status: "skip" } : { status: "missing" };
  }

  const nextEn = beautyPartyTranslationSchema.parse(rawTranslation);
  const existingEn = readExistingEnglishTranslation(doc);
  if (shouldSkipExistingTranslation(existingEn, nextEn, options.force)) {
    return { status: "skip" };
  }

  return {
    status: "update",
    $set: {
      "translations.en": nextEn,
    },
  };
}

/** Streams the `beautyParties` collection and writes missing or updated English translations. */
export async function translateBeautyPartiesCollection(
  db: Db,
  options: { dryRun: boolean; force: boolean; batchSize: number },
  dictionary: Readonly<Record<string, BeautyPartyTranslation>> = BEAUTY_PARTY_TRANSLATIONS_EN,
): Promise<TranslateBeautyPartiesResult> {
  return streamAndTranslateCollection(db, "beautyParties", options, (doc) =>
    computeBeautyPartyTranslationUpdate(doc, { force: options.force }, dictionary),
  );
}

export const TRANSLATE_BEAUTY_PARTIES_USAGE = `Usage: pnpm db:translate:beauty-parties [options]

Populates \`translations.en\` ({ title, description }) on documents in the \`beautyParties\` collection.

Options:
  --dry-run                Preview how many beauty party documents would be updated without writing
  --force                  Overwrite existing valid \`translations.en\` entries with the dictionary values
  --batch-size=100         Bulk write batch size (default: 100)
  --target-uri=<uri>       Override target MongoDB URI (default: MONGODB_URI or local)
  --target-db=<name>       Override target database name
  --allow-non-local-target Allow modifying a non-local MongoDB target
  -h, --help               Show this help message`;

/** Executes the beauty parties translation update against the configured MongoDB database. */
export async function runBeautyPartiesTranslation(
  options: TranslateCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TranslateBeautyPartiesResult> {
  return runCollectionTranslation(options, "beauty parties", translateBeautyPartiesCollection, env);
}
