import { treatmentTranslationSchema, type TreatmentTranslation } from "@in-and-out/domain";
import type { AnyBulkWriteOperation, Db, Document } from "mongodb";
import { isLocalMongoUri, maskMongoUri, resolveTargetMongoUri } from "./import-prod.js";
import { TREATMENT_TRANSLATIONS_EN } from "./treatment-translations-en.js";

export interface TranslateCliOptions {
  help: boolean;
  dryRun: boolean;
  force: boolean;
  allowNonLocalTarget: boolean;
  batchSize: number;
  targetUri?: string;
  targetDbName?: string;
}

export interface TranslateTreatmentsResult {
  totalCount: number;
  matchedCount: number;
  modifiedCount: number;
  skippedCount: number;
  missingIds: string[];
  durationMs: number;
  dryRun: boolean;
}

/** Parses CLI flags for the treatment English translations database update script. */
export function parseTranslateArgs(argv: readonly string[]): TranslateCliOptions {
  const options: TranslateCliOptions = {
    help: false,
    dryRun: false,
    force: false,
    allowNonLocalTarget: false,
    batchSize: 100,
  };

  for (const arg of argv) {
    if (arg === "--") {
      continue;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--allow-non-local-target") {
      options.allowNonLocalTarget = true;
    } else if (arg.startsWith("--target-uri=")) {
      options.targetUri = arg.slice("--target-uri=".length);
    } else if (arg.startsWith("--target-db=")) {
      options.targetDbName = arg.slice("--target-db=".length);
    } else if (arg.startsWith("--batch-size=")) {
      const parsed = Number(arg.slice("--batch-size=".length));
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --batch-size value: "${arg}". Expected a positive integer.`);
      }
      options.batchSize = parsed;
    } else {
      throw new Error(`Unknown CLI argument: "${arg}". Pass --help to see supported options.`);
    }
  }

  return options;
}

function isSameTranslation(
  existing: unknown,
  next: TreatmentTranslation,
): boolean {
  if (!existing || typeof existing !== "object") return false;
  const parsed = treatmentTranslationSchema.safeParse(existing);
  if (!parsed.success) return false;
  return (
    parsed.data.type === next.type &&
    parsed.data.title === next.title &&
    parsed.data.description === next.description
  );
}

/** Computes the `$set` update for `translations.en` on a treatment document, or `null` if skipped. */
export function computeTreatmentTranslationUpdate(
  doc: Document,
  options: { force: boolean },
  dictionary: Readonly<Record<string, TreatmentTranslation>> = TREATMENT_TRANSLATIONS_EN,
): { status: "update"; $set: Record<string, unknown> } | { status: "skip" } | { status: "missing" } {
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
  const startedAt = Date.now();
  const col = db.collection("treatments");

  let totalCount = 0;
  let matchedCount = 0;
  let modifiedCount = 0;
  let skippedCount = 0;
  const missingIds: string[] = [];
  let ops: AnyBulkWriteOperation<Document>[] = [];

  for await (const doc of col.find({}).batchSize(options.batchSize)) {
    totalCount += 1;
    const result = computeTreatmentTranslationUpdate(doc, { force: options.force }, dictionary);

    if (result.status === "missing") {
      missingIds.push(typeof doc.id === "string" ? doc.id : String(doc._id));
      continue;
    }

    if (result.status === "skip") {
      skippedCount += 1;
      continue;
    }

    matchedCount += 1;
    if (!options.dryRun) {
      ops.push({
        updateOne: {
          filter: { _id: doc._id },
          update: { $set: result.$set },
        },
      });
      if (ops.length >= options.batchSize) {
        const res = await col.bulkWrite(ops, { ordered: false });
        modifiedCount += res.modifiedCount;
        ops = [];
      }
    }
  }

  if (!options.dryRun && ops.length > 0) {
    const res = await col.bulkWrite(ops, { ordered: false });
    modifiedCount += res.modifiedCount;
  }

  return {
    totalCount,
    matchedCount,
    modifiedCount,
    skippedCount,
    missingIds,
    durationMs: Date.now() - startedAt,
    dryRun: options.dryRun,
  };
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
  const targetUri = resolveTargetMongoUri(env, options.targetUri);
  if (!options.allowNonLocalTarget && !isLocalMongoUri(targetUri)) {
    throw new Error(
      `Refusing to update non-local target "${maskMongoUri(targetUri)}". Pass --allow-non-local-target if intentional.`,
    );
  }

  const { connectMongo } = await import("./mongo.js");
  const target = await connectMongo(targetUri, options.targetDbName ?? env.MONGODB_DB_NAME);

  console.info(`Target: ${maskMongoUri(targetUri)}`);
  if (options.dryRun) {
    console.info("Mode: DRY RUN (no writes will be performed)");
  }

  try {
    const result = await translateTreatmentsCollection(target.db, {
      dryRun: options.dryRun,
      force: options.force,
      batchSize: options.batchSize,
    });

    if (result.missingIds.length > 0) {
      console.warn(
        `Warning: ${result.missingIds.length} treatments had no English translation entry: ${result.missingIds.join(", ")}`,
      );
    }

    return result;
  } finally {
    await target.client.close();
  }
}
