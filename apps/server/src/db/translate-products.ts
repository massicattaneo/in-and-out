import { productTranslationSchema, type ProductTranslation } from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import { PRODUCT_TRANSLATIONS_EN } from "./product-translations-en.js";
import {
  parseTranslateArgs,
  runCollectionTranslation,
  streamAndTranslateCollection,
  type TranslateCliOptions,
  type TranslateCollectionResult,
  type TranslationUpdateResult,
} from "./translate-utils.js";

export type { TranslateCliOptions };
export type TranslateProductsResult = TranslateCollectionResult;
export { parseTranslateArgs };

function isSameTranslation(existing: unknown, next: ProductTranslation): boolean {
  if (!existing || typeof existing !== "object") return false;
  const parsed = productTranslationSchema.safeParse(existing);
  if (!parsed.success) return false;
  return (
    parsed.data.brand === next.brand &&
    parsed.data.category === next.category &&
    parsed.data.title === next.title &&
    parsed.data.quantity === next.quantity &&
    parsed.data.description === next.description
  );
}

/** Computes the `$set` update for `translations.en` on a product document, or `skip`/`missing`. */
export function computeProductTranslationUpdate(
  doc: Document,
  options: { force: boolean },
  dictionary: Readonly<Record<string, ProductTranslation>> = PRODUCT_TRANSLATIONS_EN,
): TranslationUpdateResult {
  const code = typeof doc.id === "string" ? doc.id.trim() : "";
  if (!code || !dictionary[code]) {
    if (doc.deleted === true) {
      return { status: "skip" };
    }
    return { status: "missing" };
  }

  const nextEn = productTranslationSchema.parse(dictionary[code]);
  const existingTranslations =
    doc.translations && typeof doc.translations === "object"
      ? (doc.translations as Record<string, unknown>)
      : undefined;
  const existingEn = existingTranslations?.en;

  if (!options.force && existingEn !== undefined) {
    const parsedExisting = productTranslationSchema.safeParse(existingEn);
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

/** Streams the `products` collection and writes missing or updated English translations. */
export async function translateProductsCollection(
  db: Db,
  options: { dryRun: boolean; force: boolean; batchSize: number },
  dictionary: Readonly<Record<string, ProductTranslation>> = PRODUCT_TRANSLATIONS_EN,
): Promise<TranslateProductsResult> {
  return streamAndTranslateCollection(db, "products", options, (doc) =>
    computeProductTranslationUpdate(doc, { force: options.force }, dictionary),
  );
}

export const TRANSLATE_PRODUCTS_USAGE = `Usage: pnpm db:translate:products [options]

Populates \`translations.en\` ({ brand, category, title, quantity, description }) on documents in the \`products\` collection.

Options:
  --dry-run                Preview how many product documents would be updated without writing
  --force                  Overwrite existing valid \`translations.en\` entries with the dictionary values
  --batch-size=100         Bulk write batch size (default: 100)
  --target-uri=<uri>       Override target MongoDB URI (default: MONGODB_URI or local)
  --target-db=<name>       Override target database name
  --allow-non-local-target Allow modifying a non-local MongoDB target
  -h, --help               Show this help message`;

/** Executes the product translation update against the configured MongoDB database. */
export async function runProductsTranslation(
  options: TranslateCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TranslateProductsResult> {
  return runCollectionTranslation(options, "products", translateProductsCollection, env);
}
