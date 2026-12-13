import { MongoClient, ObjectId } from "mongodb";
import { loadServerEnv } from "../config/env.js";
import {
  ensureGalleryPhotoIndexes,
  GALLERY_PHOTOS_COLLECTION,
  type GalleryPhotoDocument,
} from "../repositories/galleryPhotos.js";
import { LEGACY_GALLERY_PHOTO_SEEDS } from "./legacyGalleryPhotosSeed.js";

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

      const res = await col.updateOne(
        { id: seed.id },
        { $setOnInsert: doc },
        { upsert: true },
      );
      if (res.upsertedCount > 0) inserted += 1;
      else existing += 1;
    }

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
