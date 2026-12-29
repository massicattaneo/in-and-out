import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Db } from "mongodb";
import { createMongoBackupZip } from "../../jobs/mongoFtpBackup.js";
import { copyCollectionDocs, type CollectionImportResult } from "../import-prod.js";
import { connectMongo } from "../mongo.js";
import type { BackupStepResult } from "./migrationTypes.js";

/** Legacy collections that are no longer used and should be excluded from sync and dropped on push. */
export const DEPRECATED_LEGACY_COLLECTIONS = [
  "booking-history",
  "favourites",
  "uploads",
  "newsletter",
] as const;

const DEPRECATED_LEGACY_SET = new Set<string>(DEPRECATED_LEGACY_COLLECTIONS);
const INTERNAL_EXCLUDED_COLLECTIONS = new Set([
  "sessions",
  "bruteforce-store",
  ...DEPRECATED_LEGACY_COLLECTIONS,
]);

export function formatBackupTimestamp(nowMs: number): string {
  const d = new Date(nowMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

export async function listCopyableCollections(
  db: Db,
  options: { collections?: string[]; exclude: string[] },
): Promise<string[]> {
  let names: string[];
  if (options.collections && options.collections.length > 0) {
    names = [...options.collections];
  } else {
    const listed = await db.listCollections({}, { nameOnly: true }).toArray();
    names = listed
      .map((item) => item.name)
      .filter((name) => !name.startsWith("system.") && !INTERNAL_EXCLUDED_COLLECTIONS.has(name))
      .sort((a, b) => a.localeCompare(b));
  }

  const excluded = new Set(options.exclude);
  return names.filter((name) => !excluded.has(name));
}

async function previewBackupCollections(db: Db, outputPath: string): Promise<BackupStepResult> {
  const listed = await db.listCollections({}, { nameOnly: true }).toArray();
  const names = listed
    .map((c) => c.name)
    .filter((name) => Boolean(name) && !name.startsWith("system."));
  let totalDocuments = 0;
  for (const name of names) {
    totalDocuments += await db.collection(name).countDocuments({});
  }
  console.info(
    `[1/4 backup] DRY RUN: would export ${names.length} collections (${totalDocuments} docs) to ${outputPath}`,
  );
  return {
    filePath: outputPath,
    collectionsCount: names.length,
    totalDocuments,
    zipBytes: 0,
    dryRun: true,
  };
}

/** Step 1: Dumps all non-system collections from production into a local EJSON `.zip` backup. */
export async function runBackupStep(params: {
  prodUri: string;
  prodDbName?: string;
  outputPath: string;
  dryRun: boolean;
  nowMs?: number;
}): Promise<BackupStepResult> {
  const nowMs = params.nowMs ?? Date.now();
  const prod = await connectMongo(params.prodUri, params.prodDbName);
  try {
    if (params.dryRun) {
      return await previewBackupCollections(prod.db, params.outputPath);
    }

    await mkdir(path.dirname(params.outputPath), { recursive: true });
    const stats = await createMongoBackupZip({
      db: prod.db,
      outputPath: params.outputPath,
      nowMs,
    });
    const mb = (stats.zipBytes / (1024 * 1024)).toFixed(2);
    console.info(
      `[1/4 backup] Saved ${params.outputPath} (${mb} MB, ${stats.collectionsCount} collections, ${stats.totalDocuments} docs).`,
    );
    return {
      filePath: params.outputPath,
      ...stats,
      dryRun: false,
    };
  } finally {
    await prod.client.close();
  }
}

async function dropStaleLocalCollections(
  localDb: Db,
  sourceCollections: readonly string[],
): Promise<void> {
  const sourceSet = new Set(sourceCollections);
  const localListed = await localDb.listCollections({}, { nameOnly: true }).toArray();
  const extraLocal = localListed
    .map((c) => c.name)
    .filter((name) => !name.startsWith("system.") && !sourceSet.has(name));
  for (const extraName of extraLocal) {
    await localDb
      .collection(extraName)
      .drop()
      .catch(() => {});
    console.info(`[2/4 pull] Dropped stale local collection: ${extraName}`);
  }
}

/** Step 2: Clones production collections into the local MongoDB instance. */
export async function runPullStep(params: {
  prodUri: string;
  prodDbName?: string;
  localUri: string;
  localDbName?: string;
  collections?: string[];
  exclude: string[];
  cleanLocal: boolean;
  batchSize: number;
  dryRun: boolean;
}): Promise<CollectionImportResult[]> {
  const prod = await connectMongo(params.prodUri, params.prodDbName);
  const local = await connectMongo(params.localUri, params.localDbName);

  try {
    const sourceCollections = await listCopyableCollections(prod.db, {
      collections: params.collections,
      exclude: params.exclude,
    });

    if (params.cleanLocal && !params.collections && !params.dryRun) {
      await dropStaleLocalCollections(local.db, sourceCollections);
    }

    const results: CollectionImportResult[] = [];
    for (const [index, name] of sourceCollections.entries()) {
      const result = await copyCollectionDocs(
        prod.db.collection(name),
        local.db.collection(name),
        name,
        { dryRun: params.dryRun, batchSize: params.batchSize },
      );
      results.push(result);
      const prefix = `[2/4 pull ${index + 1}/${sourceCollections.length}]`;
      if (result.dryRun) {
        console.info(`${prefix} ${name}: ${result.sourceCount} docs (dry-run)`);
      } else {
        console.info(
          `${prefix} ${name}: ${result.insertedCount}/${result.sourceCount} docs copied (${result.durationMs}ms)`,
        );
      }
    }

    return results;
  } finally {
    await Promise.allSettled([prod.client.close(), local.client.close()]);
  }
}

export async function dropDeprecatedProdCollections(prodDb: Db, dryRun: boolean): Promise<void> {
  const prodListed = await prodDb.listCollections({}, { nameOnly: true }).toArray();
  const existingDeprecated = prodListed
    .map((c) => c.name)
    .filter((name) => DEPRECATED_LEGACY_SET.has(name));

  for (const deprecatedName of existingDeprecated) {
    if (dryRun) {
      console.info(`[4/4 push] DRY RUN: would drop deprecated legacy collection: ${deprecatedName}`);
      continue;
    }
    await prodDb
      .collection(deprecatedName)
      .drop()
      .catch(() => {});
    console.info(`[4/4 push] Dropped deprecated legacy collection: ${deprecatedName}`);
  }
}

/** Step 4: Pushes the migrated local collections back to production and verifies counts. */
export async function runPushStep(params: {
  localUri: string;
  localDbName?: string;
  prodUri: string;
  prodDbName?: string;
  collections?: string[];
  exclude: string[];
  batchSize: number;
  dryRun: boolean;
}): Promise<CollectionImportResult[]> {
  const local = await connectMongo(params.localUri, params.localDbName);
  const prod = await connectMongo(params.prodUri, params.prodDbName);

  try {
    const collections = await listCopyableCollections(local.db, {
      collections: params.collections,
      exclude: params.exclude,
    });

    const results: CollectionImportResult[] = [];
    for (const [index, name] of collections.entries()) {
      const result = await copyCollectionDocs(
        local.db.collection(name),
        prod.db.collection(name),
        name,
        { dryRun: params.dryRun, batchSize: params.batchSize },
      );
      if (!result.dryRun && result.insertedCount !== result.sourceCount) {
        throw new Error(
          `Push verification failed for collection "${name}": expected ${result.sourceCount} docs, inserted ${result.insertedCount}.`,
        );
      }
      results.push(result);
      const prefix = `[4/4 push ${index + 1}/${collections.length}]`;
      if (result.dryRun) {
        console.info(`${prefix} ${name}: ${result.sourceCount} docs (dry-run)`);
      } else {
        console.info(
          `${prefix} ${name}: ${result.insertedCount}/${result.sourceCount} docs pushed (${result.durationMs}ms)`,
        );
      }
    }

    if (!params.collections) {
      await dropDeprecatedProdCollections(prod.db, params.dryRun);
    }

    return results;
  } finally {
    await Promise.allSettled([local.client.close(), prod.client.close()]);
  }
}
