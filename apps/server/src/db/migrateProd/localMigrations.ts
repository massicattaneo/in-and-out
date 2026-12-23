import { getAdminMadridParts } from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { backfillAllClientStats } from "../../jobs/clientStats.js";
import { importLegacyWorkerHolidays } from "../../repositories/adminWorkerHolidays.js";
import {
  ensureGalleryPhotoIndexes,
  GALLERY_PHOTOS_COLLECTION,
  type GalleryPhotoDocument,
} from "../../repositories/galleryPhotos.js";
import { LEGACY_GALLERY_PHOTO_SEEDS } from "../../scripts/legacyGalleryPhotosSeed.js";
import { connectMongo } from "../mongo.js";
import { runLegacySanitize } from "../sanitize-legacy.js";
import { runBeautyPartiesTranslation } from "../translate-beauty-parties.js";
import { runBonusesTranslation } from "../translate-bonuses.js";
import { runNewsTranslation } from "../translate-news.js";
import { runProductsTranslation } from "../translate-products.js";
import { runTreatmentsTranslation } from "../translate-treatments.js";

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

async function runWorkerHolidaysBackfill(params: {
  localUri: string;
  targetDbName?: string;
  dryRun: boolean;
  holidayYears?: number[];
}): Promise<void> {
  const years = params.holidayYears ?? [getAdminMadridParts(Date.now()).year];
  console.info(`[3/4 migrate] 3.2 Migrating worker holidays for year(s): ${years.join(", ")}...`);
  if (params.dryRun) {
    console.info(
      "[3/4 migrate] DRY RUN: skipping worker holidays write (importLegacyWorkerHolidays).",
    );
    return;
  }

  const local = await connectMongo(params.localUri, params.targetDbName);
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

async function runEnglishTranslationsBackfill(params: {
  localUri: string;
  targetDbName?: string;
  dryRun: boolean;
  forceTranslations: boolean;
  batchSize: number;
  env: NodeJS.ProcessEnv;
}): Promise<void> {
  console.info("[3/4 migrate] 3.3 Backfilling EN translations...");
  const translateOptions = {
    help: false,
    dryRun: params.dryRun,
    force: params.forceTranslations,
    allowNonLocalTarget: false,
    batchSize: Math.min(params.batchSize, 100),
    targetUri: params.localUri,
    targetDbName: params.targetDbName,
  };
  await runTreatmentsTranslation(translateOptions, params.env);
  await runProductsTranslation(translateOptions, params.env);
  await runBonusesTranslation(translateOptions, params.env);
  await runBeautyPartiesTranslation(translateOptions, params.env);
  await runNewsTranslation(translateOptions, params.env);
}

async function runClientStatsAndGalleryBackfill(params: {
  localUri: string;
  targetDbName?: string;
  dryRun: boolean;
  statsBatchSize: number;
}): Promise<void> {
  console.info("[3/4 migrate] 3.4 Backfilling client stats & gallery photos...");
  const local = await connectMongo(params.localUri, params.targetDbName);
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

  await runWorkerHolidaysBackfill({
    localUri: params.localUri,
    targetDbName,
    dryRun: params.dryRun,
    holidayYears: params.holidayYears,
  });

  await runEnglishTranslationsBackfill({
    localUri: params.localUri,
    targetDbName,
    dryRun: params.dryRun,
    forceTranslations: params.forceTranslations,
    batchSize: params.batchSize,
    env: params.env,
  });

  await runClientStatsAndGalleryBackfill({
    localUri: params.localUri,
    targetDbName,
    dryRun: params.dryRun,
    statsBatchSize: params.statsBatchSize,
  });
}
