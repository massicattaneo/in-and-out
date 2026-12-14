import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { getAdminMadridParts } from "@in-and-out/domain";
import JSZip from "jszip";
import { BSON, ObjectId, type Db, type Document } from "mongodb";
import { backfillAllClientStats } from "../jobs/clientStats.js";
import { createMongoBackupZip } from "../jobs/mongoFtpBackup.js";
import { importLegacyWorkerHolidays } from "../repositories/adminWorkerHolidays.js";
import {
  ensureGalleryPhotoIndexes,
  GALLERY_PHOTOS_COLLECTION,
  type GalleryPhotoDocument,
} from "../repositories/galleryPhotos.js";
import { LEGACY_GALLERY_PHOTO_SEEDS } from "../scripts/legacyGalleryPhotosSeed.js";
import {
  copyCollectionDocs,
  isLocalMongoUri,
  maskMongoUri,
  resolveProdMongoUri,
  resolveTargetMongoUri,
  type CollectionImportResult,
  type CollectionLike,
} from "./import-prod.js";
import { connectMongo } from "./mongo.js";
import { runLegacySanitize } from "./sanitize-legacy.js";
import { runBeautyPartiesTranslation } from "./translate-beauty-parties.js";
import { runBonusesTranslation } from "./translate-bonuses.js";
import { runNewsTranslation } from "./translate-news.js";
import { runProductsTranslation } from "./translate-products.js";
import { runTreatmentsTranslation } from "./translate-treatments.js";

export const MIGRATION_STEPS = ["backup", "pull", "migrate", "push"] as const;
export type MigrationStep = (typeof MIGRATION_STEPS)[number];
export type WorkflowStep = MigrationStep | "restore";

const INTERNAL_EXCLUDED_COLLECTIONS = new Set(["sessions", "bruteforce-store"]);
const DEFAULT_SAFE_STEPS: WorkflowStep[] = ["backup", "pull", "migrate"];

export interface MigrateProdCliOptions {
  help: boolean;
  dryRun: boolean;
  steps: WorkflowStep[];
  confirmPushToProd: boolean;
  skipPrePushBackup: boolean;
  cleanLocal: boolean;
  forceTranslations: boolean;
  batchSize: number;
  statsBatchSize: number;
  holidayYears?: number[];
  collections?: string[];
  exclude: string[];
  prodUri?: string;
  prodDbName?: string;
  localUri?: string;
  localDbName?: string;
  backupDir: string;
  backupFile?: string;
  restoreFile?: string;
  restoreTarget: "local" | "prod";
}

export interface BackupStepResult {
  filePath: string;
  collectionsCount: number;
  totalDocuments: number;
  zipBytes: number;
  dryRun: boolean;
}

export interface RestoreCollectionResult {
  collection: string;
  sourceCount: number;
  insertedCount: number;
  dryRun: boolean;
}

export interface MigrateProdResult {
  backup?: BackupStepResult;
  pull?: CollectionImportResult[];
  push?: CollectionImportResult[];
  restore?: RestoreCollectionResult[];
  executedSteps: WorkflowStep[];
}

function splitCsvArg(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseStepsArg(raw: string): WorkflowStep[] {
  const parts = splitCsvArg(raw).map((part) => part.toLowerCase());
  if (parts.length === 0) {
    throw new Error(`Invalid --step/--steps value: "${raw}".`);
  }

  const expanded: WorkflowStep[] = [];
  for (const part of parts) {
    if (part === "all") {
      expanded.push(...MIGRATION_STEPS);
    } else if (
      part === "backup" ||
      part === "pull" ||
      part === "migrate" ||
      part === "push" ||
      part === "restore"
    ) {
      expanded.push(part);
    } else {
      throw new Error(
        `Unknown step "${part}". Supported steps: backup, pull, migrate, push, all, restore.`,
      );
    }
  }

  return [...new Set(expanded)];
}

function parseHolidayYearsArg(raw: string): number[] {
  const years = splitCsvArg(raw).map((item) => {
    const parsed = Number(item);
    if (!Number.isInteger(parsed) || parsed < 2000 || parsed > 2100) {
      throw new Error(
        `Invalid year "${item}" in --holiday-years. Expected YYYY between 2000-2100.`,
      );
    }
    return parsed;
  });
  if (years.length === 0) {
    throw new Error("Expected at least one year in --holiday-years.");
  }
  return [...new Set(years)];
}

function formatBackupTimestamp(nowMs: number): string {
  const d = new Date(nowMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** Parses CLI flags for the 4-phase MongoDB migration orchestrator. */
export function parseMigrateProdArgs(argv: readonly string[]): MigrateProdCliOptions {
  const options: MigrateProdCliOptions = {
    help: false,
    dryRun: false,
    steps: [...DEFAULT_SAFE_STEPS],
    confirmPushToProd: false,
    skipPrePushBackup: false,
    cleanLocal: true,
    forceTranslations: false,
    batchSize: 1000,
    statsBatchSize: 200,
    exclude: [],
    backupDir: path.resolve(process.cwd(), "backups"),
    restoreTarget: "local",
  };

  for (const arg of argv) {
    if (arg === "--") {
      continue;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--confirm-push-to-prod") {
      options.confirmPushToProd = true;
    } else if (arg === "--skip-pre-push-backup") {
      options.skipPrePushBackup = true;
    } else if (arg === "--no-clean-local") {
      options.cleanLocal = false;
    } else if (arg === "--force-translations") {
      options.forceTranslations = true;
    } else if (arg.startsWith("--step=")) {
      options.steps = parseStepsArg(arg.slice("--step=".length));
    } else if (arg.startsWith("--steps=")) {
      options.steps = parseStepsArg(arg.slice("--steps=".length));
    } else if (arg.startsWith("--collections=")) {
      options.collections = splitCsvArg(arg.slice("--collections=".length));
    } else if (arg.startsWith("--exclude=")) {
      options.exclude.push(...splitCsvArg(arg.slice("--exclude=".length)));
    } else if (arg.startsWith("--prod-uri=")) {
      options.prodUri = arg.slice("--prod-uri=".length);
    } else if (arg.startsWith("--prod-db=")) {
      options.prodDbName = arg.slice("--prod-db=".length);
    } else if (arg.startsWith("--local-uri=")) {
      options.localUri = arg.slice("--local-uri=".length);
    } else if (arg.startsWith("--local-db=")) {
      options.localDbName = arg.slice("--local-db=".length);
    } else if (arg.startsWith("--backup-dir=")) {
      options.backupDir = path.resolve(arg.slice("--backup-dir=".length));
    } else if (arg.startsWith("--backup-file=")) {
      options.backupFile = path.resolve(arg.slice("--backup-file=".length));
    } else if (arg.startsWith("--restore-file=")) {
      options.restoreFile = path.resolve(arg.slice("--restore-file=".length));
    } else if (arg.startsWith("--restore-target=")) {
      const target = arg.slice("--restore-target=".length).toLowerCase();
      if (target !== "local" && target !== "prod") {
        throw new Error(`Invalid --restore-target="${target}". Expected "local" or "prod".`);
      }
      options.restoreTarget = target;
    } else if (arg.startsWith("--holiday-years=")) {
      options.holidayYears = parseHolidayYearsArg(arg.slice("--holiday-years=".length));
    } else if (arg.startsWith("--batch-size=")) {
      const parsed = Number(arg.slice("--batch-size=".length));
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --batch-size value: "${arg}". Expected a positive integer.`);
      }
      options.batchSize = parsed;
    } else if (arg.startsWith("--stats-batch-size=")) {
      const parsed = Number(arg.slice("--stats-batch-size=".length));
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid --stats-batch-size value: "${arg}". Expected a positive integer.`);
      }
      options.statsBatchSize = parsed;
    } else {
      throw new Error(`Unknown CLI argument: "${arg}". Pass --help to see supported options.`);
    }
  }

  return options;
}

/** Validates URI safety and explicit confirmation before touching local or production databases. */
export function assertSafeMigrationConfig(params: {
  options: MigrateProdCliOptions;
  prodUri?: string;
  localUri?: string;
}): void {
  const { options, prodUri, localUri } = params;
  const needsLocal =
    options.steps.includes("pull") ||
    options.steps.includes("migrate") ||
    options.steps.includes("push") ||
    (options.steps.includes("restore") && options.restoreTarget === "local");
  const needsProd =
    options.steps.includes("backup") ||
    options.steps.includes("pull") ||
    options.steps.includes("push") ||
    (options.steps.includes("restore") && options.restoreTarget === "prod");

  if (needsLocal && localUri && !isLocalMongoUri(localUri)) {
    throw new Error(
      `Refusing to use non-local URI "${maskMongoUri(localUri)}" as the local workspace database.`,
    );
  }

  if (needsLocal && needsProd && prodUri && localUri && prodUri === localUri) {
    throw new Error(
      "Refusing to run migration when production and local MongoDB URIs are identical.",
    );
  }

  if (options.steps.includes("push") && !options.dryRun && !options.confirmPushToProd) {
    throw new Error(
      "Refusing to overwrite production MongoDB without --confirm-push-to-prod. " +
        "Verify the migrated local database first, then re-run with --step=push --confirm-push-to-prod (or add --dry-run to preview).",
    );
  }

  if (options.steps.includes("restore")) {
    if (!options.restoreFile) {
      throw new Error("Step 'restore' requires --restore-file=<path-to-backup.zip>.");
    }
    if (options.restoreTarget === "prod" && !options.dryRun && !options.confirmPushToProd) {
      throw new Error(
        "Refusing to restore a backup into production without --confirm-push-to-prod.",
      );
    }
  }
}

async function listCopyableCollections(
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
      const listed = await prod.db.listCollections({}, { nameOnly: true }).toArray();
      const names = listed
        .map((c) => c.name)
        .filter((name) => Boolean(name) && !name.startsWith("system."));
      let totalDocuments = 0;
      for (const name of names) {
        totalDocuments += await prod.db.collection(name).countDocuments({});
      }
      console.info(
        `[1/4 backup] DRY RUN: would export ${names.length} collections (${totalDocuments} docs) to ${params.outputPath}`,
      );
      return {
        filePath: params.outputPath,
        collectionsCount: names.length,
        totalDocuments,
        zipBytes: 0,
        dryRun: true,
      };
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
      const sourceSet = new Set(sourceCollections);
      const localListed = await local.db.listCollections({}, { nameOnly: true }).toArray();
      const extraLocal = localListed
        .map((c) => c.name)
        .filter((name) => !name.startsWith("system.") && !sourceSet.has(name));
      for (const extraName of extraLocal) {
        await local.db
          .collection(extraName)
          .drop()
          .catch(() => {});
        console.info(`[2/4 pull] Dropped stale local collection: ${extraName}`);
      }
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

async function backfillGalleryPhotosInDb(
  db: Db,
  dryRun: boolean,
): Promise<{
  inserted: number;
  existing: number;
}> {
  const col = db.collection<GalleryPhotoDocument>(GALLERY_PHOTOS_COLLECTION);
  if (!dryRun) {
    await ensureGalleryPhotoIndexes(db);
  }

  const now = Date.now();
  let inserted = 0;
  let existing = 0;

  for (let i = 0; i < LEGACY_GALLERY_PHOTO_SEEDS.length; i += 1) {
    const seed = LEGACY_GALLERY_PHOTO_SEEDS[i]!;
    const doc: GalleryPhotoDocument = {
      _id: new ObjectId(),
      id: seed.id,
      category: seed.category,
      title: seed.title,
      featured: Boolean(seed.featured),
      order: (i + 1) * 10,
      urlMobile: `/google/drive/fotos/mobile.${seed.file}`,
      urlTablet: `/google/drive/fotos/tablet.${seed.file}`,
      urlDesktop: `/google/drive/fotos/desktop.${seed.file}`,
      storage: "legacy_ftp",
      createdAt: now - i,
      updatedAt: now,
    };

    if (dryRun) {
      const found = await col.findOne({ id: seed.id }, { projection: { _id: 1 } });
      if (found) existing += 1;
      else inserted += 1;
      continue;
    }

    const res = await col.updateOne({ id: seed.id }, { $setOnInsert: doc }, { upsert: true });
    if (res.upsertedCount > 0) inserted += 1;
    else existing += 1;
  }

  return { inserted, existing };
}

/** Step 3: Executes all schema/data migrations and backfills locally in checklist order. */
export async function runLocalMigrateStep(params: {
  localUri: string;
  localDbName?: string;
  dryRun: boolean;
  forceTranslations: boolean;
  batchSize: number;
  statsBatchSize: number;
  holidayYears?: number[];
  env: NodeJS.ProcessEnv;
}): Promise<void> {
  const targetDbName = params.localDbName ?? params.env.MONGODB_DB_NAME;

  console.info("[3/4 migrate] 3.1 Sanitizing legacy collections...");
  await runLegacySanitize(
    {
      help: false,
      dryRun: params.dryRun,
      allowNonLocalTarget: false,
      batchSize: params.batchSize,
      targetUri: params.localUri,
      targetDbName,
    },
    params.env,
  );

  const years = params.holidayYears ?? [getAdminMadridParts(Date.now()).year];
  console.info(`[3/4 migrate] 3.2 Migrating worker holidays for year(s): ${years.join(", ")}...`);
  if (params.dryRun) {
    console.info(
      "[3/4 migrate] DRY RUN: skipping worker holidays write (importLegacyWorkerHolidays).",
    );
  } else {
    const local = await connectMongo(params.localUri, targetDbName);
    try {
      for (const year of years) {
        const res = await importLegacyWorkerHolidays(local.db, {
          year,
          createdBy: "cli:migrate-prod-db",
        });
        console.info(
          `[3/4 migrate] worker-holidays (${res.year}): inserted=${res.insertedCount}, skipped=${res.skippedCount}`,
        );
      }
    } finally {
      await local.client.close();
    }
  }

  console.info("[3/4 migrate] 3.3 Backfilling EN translations...");
  const translateOptions = {
    help: false,
    dryRun: params.dryRun,
    force: params.forceTranslations,
    allowNonLocalTarget: false,
    batchSize: Math.min(params.batchSize, 100),
    targetUri: params.localUri,
    targetDbName,
  };
  await runTreatmentsTranslation(translateOptions, params.env);
  await runProductsTranslation(translateOptions, params.env);
  await runBonusesTranslation(translateOptions, params.env);
  await runBeautyPartiesTranslation(translateOptions, params.env);
  await runNewsTranslation(translateOptions, params.env);

  console.info("[3/4 migrate] 3.4 Backfilling client stats & gallery photos...");
  const local = await connectMongo(params.localUri, targetDbName);
  try {
    const statsRes = await backfillAllClientStats({
      db: local.db,
      dryRun: params.dryRun,
      batchSize: params.statsBatchSize,
      onProgress({ batchIndex, processed, total, updated }) {
        console.info(
          `[3/4 migrate] client-stats [batch ${batchIndex}] ${processed}/${total} (${updated} ${params.dryRun ? "would update" : "updated"})`,
        );
      },
    });
    console.info(
      `[3/4 migrate] client-stats done: ${statsRes.clientsProcessed}/${statsRes.totalCandidates} processed, ${statsRes.clientsUpdated} ${statsRes.dryRun ? "would update" : "updated"}.`,
    );

    const galleryRes = await backfillGalleryPhotosInDb(local.db, params.dryRun);
    console.info(
      `[3/4 migrate] gallery_photos: ${params.dryRun ? "would insert" : "inserted"}=${galleryRes.inserted}, alreadyExisting=${galleryRes.existing}`,
    );
  } finally {
    await local.client.close();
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

    return results;
  } finally {
    await Promise.allSettled([local.client.close(), prod.client.close()]);
  }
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

  const ndjsonEntries = Object.keys(zip.files)
    .filter((name) => name.endsWith(".ndjson") && !zip.files[name]?.dir)
    .sort((a, b) => a.localeCompare(b));

  const results: RestoreCollectionResult[] = [];

  for (const entryName of ndjsonEntries) {
    const collectionName = entryName.slice(0, -".ndjson".length);
    if (collectionName.startsWith("system.") || excluded.has(collectionName)) {
      continue;
    }
    if (allowed && !allowed.has(collectionName)) {
      continue;
    }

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

    const col = params.getCollection(collectionName);
    await col.deleteMany({});

    let insertedCount = 0;
    let batch: Document[] = [];
    for (const line of lines) {
      const doc = BSON.EJSON.parse(line, { relaxed: false }) as Document;
      batch.push(doc);
      if (batch.length >= batchSize) {
        await col.insertMany(batch, { ordered: true });
        insertedCount += batch.length;
        batch = [];
      }
    }
    if (batch.length > 0) {
      await col.insertMany(batch, { ordered: true });
      insertedCount += batch.length;
    }

    results.push({
      collection: collectionName,
      sourceCount: lines.length,
      insertedCount,
      dryRun: false,
    });
  }

  return results;
}

export const MIGRATE_PROD_USAGE = `Usage: pnpm db:migrate:prod [options]

4-phase MongoDB migration workflow (backup -> pull -> migrate locally -> push to prod):
  1. backup   Dump production MongoDB to a local compressed EJSON .zip archive
  2. pull     Clone production MongoDB into the local MongoDB instance
  3. migrate  Run all migrations & backfills locally (sanitize, holidays, EN translations, stats, gallery)
  4. push     Push migrated local collections back to production (requires --confirm-push-to-prod)
  +  restore  Restore any .zip backup created by step 1 (rollback)

By default, runs steps 1-3 (backup,pull,migrate) and stops before touching production so you can
inspect the migrated local DB first.

Environment variables (e.g. in apps/server/.env.local):
  PROD_MONGODB_URI         Full production MongoDB connection string
  PROD_APP_CONFIG          EvenNode APP_CONFIG JSON ({"mongo":{"user":"...","hostString":"..."}})
  PROD_MONGO_PASSWORD      Password used with PROD_APP_CONFIG
  MONGODB_URI              Local MongoDB URI (default: mongodb://127.0.0.1:27017/in_and_out)
  MONGODB_DB_NAME          Optional local database name override

Options:
  --step=<name>            Single step or CSV: backup, pull, migrate, push, all, restore
  --steps=<a,b,c>          Alias for --step
  --dry-run                Preview counts and operations without writing data
  --confirm-push-to-prod   Explicit safety confirmation required to write to production
  --skip-pre-push-backup   Skip automatic pre-push safety backup when running --step=push standalone
  --no-clean-local         Keep extra local collections that do not exist in production during pull
  --force-translations     Overwrite existing valid translations.en entries during migrate
  --holiday-years=2026,... Comma-separated years for worker-holidays migration (default: current year)
  --collections=a,b,c      Limit pull/push/restore to specific collections
  --exclude=a,b            Exclude specific collections from pull/push/restore
  --batch-size=1000        Insert batch size for pull/push/restore (default: 1000)
  --stats-batch-size=200   Batch size for client stats backfill (default: 200)
  --prod-uri=<uri>         Override production MongoDB URI
  --prod-db=<name>         Override production database name
  --local-uri=<uri>        Override local MongoDB URI
  --local-db=<name>        Override local database name
  --backup-dir=<dir>       Directory where .zip backups are saved (default: ./backups)
  --backup-file=<path>     Exact output .zip path for the backup step
  --restore-file=<path>    Backup .zip path for --step=restore
  --restore-target=<t>     Target for restore: "local" (default) or "prod"
  -h, --help               Show this help message

Recommended 2-command workflow:
  # Phase A (safe — does NOT modify production):
  pnpm db:migrate:prod

  # Inspect & test locally, then Phase B (pushes local -> prod):
  pnpm db:migrate:prod -- --step=push --confirm-push-to-prod

  # Emergency rollback to prod from backup:
  pnpm db:migrate:prod -- --step=restore --restore-file=./backups/prod-backup-....zip --restore-target=prod --confirm-push-to-prod`;

/** Runs the configured MongoDB migration workflow steps in order. */
export async function runProdMigrationWorkflow(
  options: MigrateProdCliOptions,
  env: NodeJS.ProcessEnv = process.env,
): Promise<MigrateProdResult> {
  const needsProd =
    options.steps.includes("backup") ||
    options.steps.includes("pull") ||
    options.steps.includes("push") ||
    (options.steps.includes("restore") && options.restoreTarget === "prod");
  const needsLocal =
    options.steps.includes("pull") ||
    options.steps.includes("migrate") ||
    options.steps.includes("push") ||
    (options.steps.includes("restore") && options.restoreTarget === "local");

  const prodUri = needsProd ? resolveProdMongoUri(env, options.prodUri) : undefined;
  const localUri = needsLocal ? resolveTargetMongoUri(env, options.localUri) : undefined;

  assertSafeMigrationConfig({ options, prodUri, localUri });

  if (prodUri) console.info(`Prod DB:  ${maskMongoUri(prodUri)}`);
  if (localUri) console.info(`Local DB: ${maskMongoUri(localUri)}`);
  console.info(`Steps:    ${options.steps.join(" -> ")}${options.dryRun ? " (DRY RUN)" : ""}`);

  const result: MigrateProdResult = { executedSteps: [] };
  let backupDoneInThisRun = false;

  if (options.steps.includes("backup") && prodUri) {
    const outputPath =
      options.backupFile ??
      path.join(options.backupDir, `prod-backup-${formatBackupTimestamp(Date.now())}.zip`);
    result.backup = await runBackupStep({
      prodUri,
      prodDbName: options.prodDbName,
      outputPath,
      dryRun: options.dryRun,
    });
    backupDoneInThisRun = true;
    result.executedSteps.push("backup");
  }

  if (options.steps.includes("pull") && prodUri && localUri) {
    result.pull = await runPullStep({
      prodUri,
      prodDbName: options.prodDbName,
      localUri,
      localDbName: options.localDbName ?? env.MONGODB_DB_NAME,
      collections: options.collections,
      exclude: options.exclude,
      cleanLocal: options.cleanLocal,
      batchSize: options.batchSize,
      dryRun: options.dryRun,
    });
    result.executedSteps.push("pull");
  }

  if (options.steps.includes("migrate") && localUri) {
    await runLocalMigrateStep({
      localUri,
      localDbName: options.localDbName ?? env.MONGODB_DB_NAME,
      dryRun: options.dryRun,
      forceTranslations: options.forceTranslations,
      batchSize: options.batchSize,
      statsBatchSize: options.statsBatchSize,
      holidayYears: options.holidayYears,
      env,
    });
    result.executedSteps.push("migrate");
  }

  if (options.steps.includes("push") && localUri && prodUri) {
    if (!backupDoneInThisRun && !options.skipPrePushBackup) {
      const prePushPath =
        options.backupFile ??
        path.join(options.backupDir, `prod-pre-push-${formatBackupTimestamp(Date.now())}.zip`);
      console.info("[4/4 push] Taking automatic pre-push safety backup of production...");
      result.backup = await runBackupStep({
        prodUri,
        prodDbName: options.prodDbName,
        outputPath: prePushPath,
        dryRun: options.dryRun,
      });
    }

    result.push = await runPushStep({
      localUri,
      localDbName: options.localDbName ?? env.MONGODB_DB_NAME,
      prodUri,
      prodDbName: options.prodDbName,
      collections: options.collections,
      exclude: options.exclude,
      batchSize: options.batchSize,
      dryRun: options.dryRun,
    });
    result.executedSteps.push("push");
  }

  if (options.steps.includes("restore") && options.restoreFile) {
    const targetUri = options.restoreTarget === "prod" ? prodUri! : localUri!;
    const targetDbName =
      options.restoreTarget === "prod"
        ? options.prodDbName
        : (options.localDbName ?? env.MONGODB_DB_NAME);

    const conn = await connectMongo(targetUri, targetDbName);
    try {
      result.restore = await restoreMongoBackupZip({
        zipPath: options.restoreFile,
        getCollection: (name) => conn.db.collection(name),
        collections: options.collections,
        exclude: options.exclude,
        batchSize: options.batchSize,
        dryRun: options.dryRun,
      });
      for (const item of result.restore) {
        console.info(
          `[restore] ${item.collection}: ${item.dryRun ? `${item.sourceCount} docs (dry-run)` : `${item.insertedCount}/${item.sourceCount} docs restored`}`,
        );
      }
    } finally {
      await conn.client.close();
    }
    result.executedSteps.push("restore");
  }

  return result;
}
