import { type Collection, MongoClient, ObjectId } from "mongodb";
import { loadServerEnv } from "../config/env.js";
import {
  ensureGalleryPhotoIndexes,
  GALLERY_PHOTOS_COLLECTION,
  type GalleryPhotoDocument,
} from "../repositories/galleryPhotos.js";
import {
  LEGACY_GALLERY_PHOTO_SEEDS,
  type LegacyGalleryPhotoSeedItem,
} from "./legacyGalleryPhotosSeed.js";

function buildLegacyGalleryPhotoDocument(
  seed: LegacyGalleryPhotoSeedItem,
  index: number,
  now: number,
): GalleryPhotoDocument {
  return {
    _id: new ObjectId(),
    id: seed.id,
    category: seed.category,
    title: seed.title,
    featured: Boolean(seed.featured),
    order: (index + 1) * 10,
    urlMobile: `/google/drive/fotos/mobile.${seed.file}`,
    urlTablet: `/google/drive/fotos/tablet.${seed.file}`,
    urlDesktop: `/google/drive/fotos/desktop.${seed.file}`,
    storage: "legacy_ftp",
    createdAt: now - index,
    updatedAt: now,
  };
}

async function syncLegacyGalleryPhoto(
  col: Collection<GalleryPhotoDocument>,
  doc: GalleryPhotoDocument,
  dryRun: boolean,
): Promise<"inserted" | "existing"> {
  if (dryRun) {
    const found = await col.findOne({ id: doc.id }, { projection: { _id: 1 } });
    return found ? "existing" : "inserted";
  }

  const res = await col.updateOne({ id: doc.id }, { $setOnInsert: doc }, { upsert: true });
  return res.upsertedCount > 0 ? "inserted" : "existing";
}

async function backfillLegacyGalleryPhotos(
  col: Collection<GalleryPhotoDocument>,
  dryRun: boolean,
): Promise<{ inserted: number; existing: number }> {
  const now = Date.now();
  let inserted = 0;
  let existing = 0;

  for (let i = 0; i < LEGACY_GALLERY_PHOTO_SEEDS.length; i += 1) {
    const seed = LEGACY_GALLERY_PHOTO_SEEDS[i]!;
    const doc = buildLegacyGalleryPhotoDocument(seed, i, now);
    const outcome = await syncLegacyGalleryPhoto(col, doc, dryRun);
    if (outcome === "inserted") inserted += 1;
    else existing += 1;
  }

  return { inserted, existing };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");

  const env = loadServerEnv();
  const client = new MongoClient(env.mongoUri);
  await client.connect();

  try {
    const db = client.db(env.mongoDbName);
    const col = db.collection<GalleryPhotoDocument>(GALLERY_PHOTOS_COLLECTION);
    if (!dryRun) {
      await ensureGalleryPhotoIndexes(db);
    }

    const { inserted, existing } = await backfillLegacyGalleryPhotos(col, dryRun);

    console.log(
      `[backfill-gallery-photos] ${dryRun ? "(dry-run) " : ""}total=${LEGACY_GALLERY_PHOTO_SEEDS.length} inserted=${inserted} alreadyExisting=${existing}`,
    );
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("[backfill-gallery-photos] Failed:", err);
  process.exitCode = 1;
});
