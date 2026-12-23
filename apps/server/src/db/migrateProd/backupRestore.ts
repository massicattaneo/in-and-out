import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { BSON, type Document } from "mongodb";
import type { CollectionLike } from "../import-prod.js";
import type { RestoreCollectionResult } from "./migrationTypes.js";

interface RestorableArchiveEntry {
  entryName: string;
  collectionName: string;
}

function selectRestorableEntries(
  zip: JSZip,
  options: { excluded: ReadonlySet<string>; allowed: ReadonlySet<string> | null },
): RestorableArchiveEntry[] {
  const ndjsonEntries = Object.keys(zip.files)
    .filter((name) => name.endsWith(".ndjson") && !zip.files[name]?.dir)
    .sort((a, b) => a.localeCompare(b));

  const selected: RestorableArchiveEntry[] = [];
  for (const entryName of ndjsonEntries) {
    const collectionName = entryName.slice(0, -".ndjson".length);
    if (collectionName.startsWith("system.") || options.excluded.has(collectionName)) {
      continue;
    }
    if (options.allowed && !options.allowed.has(collectionName)) {
      continue;
    }
    selected.push({ entryName, collectionName });
  }
  return selected;
}

async function replaceCollectionFromEjsonLines(params: {
  collection: CollectionLike;
  lines: readonly string[];
  batchSize: number;
}): Promise<number> {
  await params.collection.deleteMany({});

  let insertedCount = 0;
  let batch: Document[] = [];
  for (const line of params.lines) {
    const doc = BSON.EJSON.parse(line, { relaxed: false }) as Document;
    batch.push(doc);
    if (batch.length >= params.batchSize) {
      await params.collection.insertMany(batch, { ordered: true });
      insertedCount += batch.length;
      batch = [];
    }
  }
  if (batch.length > 0) {
    await params.collection.insertMany(batch, { ordered: true });
    insertedCount += batch.length;
  }
  return insertedCount;
}

/** Restores an EJSON NDJSON `.zip` backup (created by `backup` or `db:backup:ftp`) into a target DB. */
export async function restoreMongoBackupZip(params: {
  zipPath: string;
  getCollection: (name: string) => CollectionLike;
  collections?: string[];
  exclude?: string[];
  batchSize?: number;
  dryRun?: boolean;
}): Promise<RestoreCollectionResult[]> {
  const batchSize = params.batchSize ?? 1000;
  const dryRun = params.dryRun ?? false;
  const excluded = new Set(params.exclude ?? []);
  const allowed = params.collections?.length ? new Set(params.collections) : null;

  const buffer = await readFile(params.zipPath);
  const zip = await JSZip.loadAsync(buffer);
  const entries = selectRestorableEntries(zip, { excluded, allowed });

  const results: RestoreCollectionResult[] = [];
  for (const { entryName, collectionName } of entries) {
    const content = await zip.files[entryName]!.async("string");
    const lines = content
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (dryRun) {
      results.push({
        collection: collectionName,
        sourceCount: lines.length,
        insertedCount: 0,
        dryRun: true,
      });
      continue;
    }

    const insertedCount = await replaceCollectionFromEjsonLines({
      collection: params.getCollection(collectionName),
      lines,
      batchSize,
    });

    results.push({
      collection: collectionName,
      sourceCount: lines.length,
      insertedCount,
      dryRun: false,
    });
  }

  return results;
}
