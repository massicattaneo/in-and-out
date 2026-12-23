import type { AnyBulkWriteOperation, Db, Document } from "mongodb";
import { isLocalMongoUri, maskMongoUri, resolveTargetMongoUri } from "./import-prod.js";
import { parseSanitizeArgs } from "./sanitizeLegacy/cliOptions.js";
import {
  COLLECTION_SANITIZERS,
  computeBonusUpdate,
  computeBookingLogUpdate,
  computeBookingUpdate,
  computeCashUpdate,
  computeOrderUpdate,
  computeUserUpdate,
} from "./sanitizeLegacy/documentNormalizers.js";
import {
  SANITIZABLE_COLLECTIONS,
  SANITIZE_USAGE,
  type DocumentUpdateSpec,
  type SanitizableCollection,
  type SanitizeCliOptions,
  type SanitizeCollectionResult,
} from "./sanitizeLegacy/sanitizeTypes.js";

export {
  computeBonusUpdate,
  computeBookingLogUpdate,
  computeBookingUpdate,
  computeCashUpdate,
  computeOrderUpdate,
  computeUserUpdate,
  parseSanitizeArgs,
  SANITIZABLE_COLLECTIONS,
  SANITIZE_USAGE,
};
export type {
  DocumentUpdateSpec,
  SanitizableCollection,
  SanitizeCliOptions,
  SanitizeCollectionResult,
};

/** Sanitizes a single collection in batches using targeted MongoDB queries. */
export async function sanitizeCollection(
  db: Db,
  name: SanitizableCollection,
  options: { dryRun: boolean; batchSize: number },
): Promise<SanitizeCollectionResult> {
  const startedAt = Date.now();
  const spec = COLLECTION_SANITIZERS[name];
  const col = db.collection(name);

  let matchedCount = 0;
  let modifiedCount = 0;
  let ops: AnyBulkWriteOperation<Document>[] = [];

  for await (const doc of col.find(spec.filter).batchSize(options.batchSize)) {
    const update = spec.compute(doc);
    if (!update) continue;

    matchedCount += 1;
    if (options.dryRun) continue;

    ops.push({
      updateOne: {
        filter: { _id: doc._id },
        update,
      },
    });
    if (ops.length >= options.batchSize) {
      const res = await col.bulkWrite(ops, { ordered: false });
      modifiedCount += res.modifiedCount;
      ops = [];
    }
  }

  if (!options.dryRun && ops.length > 0) {
    const res = await col.bulkWrite(ops, { ordered: false });
    modifiedCount += res.modifiedCount;
  }

  return {
    collection: name,
    matchedCount,
    modifiedCount,
    durationMs: Date.now() - startedAt,
    dryRun: options.dryRun,
  };
}

/** Runs the legacy sanitization pipeline across the selected collections. */
export async function runLegacySanitize(
  options: SanitizeCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SanitizeCollectionResult[]> {
  const targetUri = resolveTargetMongoUri(env, options.targetUri);
  if (!options.allowNonLocalTarget && !isLocalMongoUri(targetUri)) {
    throw new Error(
      `Refusing to sanitize non-local target "${maskMongoUri(targetUri)}". Pass --allow-non-local-target if intentional.`,
    );
  }

  const { connectMongo } = await import("./mongo.js");
  const target = await connectMongo(targetUri, options.targetDbName ?? env.MONGODB_DB_NAME);

  console.info(`Target: ${maskMongoUri(targetUri)}`);
  if (options.dryRun) {
    console.info("Mode: DRY RUN (no writes will be performed)");
  }

  try {
    const collections = options.collections ?? [...SANITIZABLE_COLLECTIONS];
    const results: SanitizeCollectionResult[] = [];

    for (const [index, name] of collections.entries()) {
      const result = await sanitizeCollection(target.db, name, {
        dryRun: options.dryRun,
        batchSize: options.batchSize,
      });
      results.push(result);
      const prefix = `[${index + 1}/${collections.length}]`;
      if (result.dryRun) {
        console.info(`${prefix} ${name}: ${result.matchedCount} docs would be sanitized`);
      } else {
        console.info(
          `${prefix} ${name}: ${result.modifiedCount}/${result.matchedCount} docs sanitized (${result.durationMs}ms)`,
        );
      }
    }

    return results;
  } finally {
    await target.client.close();
  }
}
