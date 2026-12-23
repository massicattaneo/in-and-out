import { newsTranslationSchema, type NewsTranslation } from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import { NEWS_TRANSLATIONS_EN } from "./news-translations-en.js";
import {
  parseTranslateArgs,
  runCollectionTranslation,
  streamAndTranslateCollection,
  type TranslateCliOptions,
  type TranslateCollectionResult,
  type TranslationUpdateResult,
} from "./translate-utils.js";

export type { TranslateCliOptions };
export type TranslateNewsResult = TranslateCollectionResult;
export { parseTranslateArgs };

function isSameTranslation(existing: unknown, next: NewsTranslation): boolean {
  if (!existing || typeof existing !== "object") return false;
  const parsed = newsTranslationSchema.safeParse(existing);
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
  nextEn: NewsTranslation,
  force: boolean,
): boolean {
  if (!force && existingEn !== undefined && newsTranslationSchema.safeParse(existingEn).success) {
    return true;
  }
  return isSameTranslation(existingEn, nextEn);
}

/** Computes the `$set` update for `translations.en` on a `news` document, or `skip`/`missing`. */
export function computeNewsTranslationUpdate(
  doc: Document,
  options: { force: boolean },
  dictionary: Readonly<Record<string, NewsTranslation>> = NEWS_TRANSLATIONS_EN,
): TranslationUpdateResult {
  const code = typeof doc.id === "string" ? doc.id.trim() : "";
  const rawTranslation = code ? dictionary[code] : undefined;
  if (!rawTranslation) {
    return doc.deleted === true ? { status: "skip" } : { status: "missing" };
  }

  const nextEn = newsTranslationSchema.parse(rawTranslation);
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

/** Streams the `news` collection and writes missing or updated English translations. */
export async function translateNewsCollection(
  db: Db,
  options: { dryRun: boolean; force: boolean; batchSize: number },
  dictionary: Readonly<Record<string, NewsTranslation>> = NEWS_TRANSLATIONS_EN,
): Promise<TranslateNewsResult> {
  return streamAndTranslateCollection(db, "news", options, (doc) =>
    computeNewsTranslationUpdate(doc, { force: options.force }, dictionary),
  );
}

export const TRANSLATE_NEWS_USAGE = `Usage: pnpm db:translate:news [options]

Populates \`translations.en\` ({ title, description }) on documents in the \`news\` collection.

Options:
  --dry-run                Preview how many news documents would be updated without writing
  --force                  Overwrite existing valid \`translations.en\` entries with the dictionary values
  --batch-size=100         Bulk write batch size (default: 100)
  --target-uri=<uri>       Override target MongoDB URI (default: MONGODB_URI or local)
  --target-db=<name>       Override target database name
  --allow-non-local-target Allow modifying a non-local MongoDB target
  -h, --help               Show this help message`;

/** Executes the news translation update against the configured MongoDB database. */
export async function runNewsTranslation(
  options: TranslateCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TranslateNewsResult> {
  return runCollectionTranslation(options, "news", translateNewsCollection, env);
}
