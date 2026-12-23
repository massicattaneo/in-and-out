import type { AnyBulkWriteOperation, Db, Document } from "mongodb";
import { isLocalMongoUri, maskMongoUri, resolveTargetMongoUri } from "./import-prod.js";

export interface TranslateCliOptions {
  help: boolean;
  dryRun: boolean;
  force: boolean;
  allowNonLocalTarget: boolean;
  batchSize: number;
  targetUri?: string;
  targetDbName?: string;
}

export interface TranslateCollectionResult {
  totalCount: number;
  matchedCount: number;
  modifiedCount: number;
  skippedCount: number;
  missingIds: string[];
  durationMs: number;
  dryRun: boolean;
}

export type TranslationUpdateResult =
  { status: "update"; $set: Record<string, unknown> } | { status: "skip" } | { status: "missing" };

type BooleanTranslateOptionKey = "help" | "dryRun" | "force" | "allowNonLocalTarget";

const BOOLEAN_CLI_FLAGS = new Map<string, BooleanTranslateOptionKey>([
  ["--help", "help"],
  ["-h", "help"],
  ["--dry-run", "dryRun"],
  ["--force", "force"],
  ["--allow-non-local-target", "allowNonLocalTarget"],
]);

function parsePositiveBatchSize(arg: string): number {
  const parsed = Number(arg.slice("--batch-size=".length));
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid --batch-size value: "${arg}". Expected a positive integer.`);
  }
  return parsed;
}

function applyTranslateCliArg(arg: string, options: TranslateCliOptions): void {
  if (arg === "--") {
    return;
  }

  const booleanKey = BOOLEAN_CLI_FLAGS.get(arg);
  if (booleanKey) {
    options[booleanKey] = true;
    return;
  }

  if (arg.startsWith("--target-uri=")) {
    options.targetUri = arg.slice("--target-uri=".length);
    return;
  }

  if (arg.startsWith("--target-db=")) {
    options.targetDbName = arg.slice("--target-db=".length);
    return;
  }

  if (arg.startsWith("--batch-size=")) {
    options.batchSize = parsePositiveBatchSize(arg);
    return;
  }

  throw new Error(`Unknown CLI argument: "${arg}". Pass --help to see supported options.`);
}

/** Parses CLI flags shared by the English translations database update scripts. */
export function parseTranslateArgs(argv: readonly string[]): TranslateCliOptions {
  const options: TranslateCliOptions = {
    help: false,
    dryRun: false,
    force: false,
    allowNonLocalTarget: false,
    batchSize: 100,
  };

  for (const arg of argv) {
    applyTranslateCliArg(arg, options);
  }

  return options;
}

/** Streams a MongoDB collection and bulk-writes computed `translations.en` updates. */
export async function streamAndTranslateCollection(
  db: Db,
  collectionName: string,
  options: { dryRun: boolean; batchSize: number },
  computeUpdate: (doc: Document) => TranslationUpdateResult,
): Promise<TranslateCollectionResult> {
  const startedAt = Date.now();
  const col = db.collection(collectionName);

  let totalCount = 0;
  let matchedCount = 0;
  let modifiedCount = 0;
  let skippedCount = 0;
  const missingIds: string[] = [];
  let ops: AnyBulkWriteOperation<Document>[] = [];

  for await (const doc of col.find({}).batchSize(options.batchSize)) {
    totalCount += 1;
    const result = computeUpdate(doc);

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

/** Connects to the configured MongoDB database, runs a collection translator, and reports missing entries. */
export async function runCollectionTranslation(
  options: TranslateCliOptions,
  entityLabel: string,
  translateFn: (
    db: Db,
    opts: { dryRun: boolean; force: boolean; batchSize: number },
  ) => Promise<TranslateCollectionResult>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TranslateCollectionResult> {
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
    const result = await translateFn(target.db, {
      dryRun: options.dryRun,
      force: options.force,
      batchSize: options.batchSize,
    });

    if (result.missingIds.length > 0) {
      console.warn(
        `Warning: ${result.missingIds.length} ${entityLabel} had no English translation entry: ${result.missingIds.join(", ")}`,
      );
    }

    return result;
  } finally {
    await target.client.close();
  }
}
