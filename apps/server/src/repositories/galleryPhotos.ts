import {
  type AdminDeleteGalleryPhotoResult,
  type AdminGalleryPhoto,
  type AdminUpdateGalleryPhotoInput,
  type GalleryCategoryId,
  type GalleryLocalizedTitle,
  type GalleryPhotoStorage,
  type PublicGalleryPhoto,
  adminGalleryPhotoSchema,
  publicGalleryPhotoSchema,
  trimSlashes,
} from "@in-and-out/domain";
import { Client as BasicFtpClient } from "basic-ftp";
import { ObjectId, type Db } from "mongodb";
import type { FtpBackupConfig } from "../jobs/mongoFtpBackup.js";
import { MEDIA_ASSETS_COLLECTION } from "../routes/adminWorkerPhoto.js";

export const GALLERY_PHOTOS_COLLECTION = "gallery_photos";

export interface GalleryPhotoDocument {
  _id: ObjectId;
  id: string;
  category: GalleryCategoryId;
  title: GalleryLocalizedTitle;
  featured: boolean;
  order: number;
  urlMobile: string;
  urlTablet: string;
  urlDesktop: string;
  storage: GalleryPhotoStorage;
  createdAt: number;
  updatedAt: number;
}

export interface GalleryFtpDeleteConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  secure: boolean | "implicit";
  photosRemoteRoot: string;
}

export interface DeleteGalleryPhotoOptions {
  ftp?: GalleryFtpDeleteConfig;
  removeFtpPaths?: (paths: readonly string[]) => Promise<{ deleted: string[]; errors: string[] }>;
}

let galleryIndexesEnsured = false;

export async function ensureGalleryPhotoIndexes(db: Db): Promise<void> {
  if (galleryIndexesEnsured) return;
  const col = db.collection<GalleryPhotoDocument>(GALLERY_PHOTOS_COLLECTION);
  if (typeof col.createIndex !== "function") return;
  galleryIndexesEnsured = true;
  await Promise.all([
    col.createIndex({ id: 1 }, { unique: true }).catch(() => {}),
    col.createIndex({ order: 1, createdAt: -1 }).catch(() => {}),
    col.createIndex({ category: 1, order: 1 }).catch(() => {}),
  ]);
}

function toPublicPhoto(raw: Record<string, unknown>): PublicGalleryPhoto | null {
  const parsed = publicGalleryPhotoSchema.safeParse({
    id: raw.id,
    category: raw.category,
    title: raw.title,
    featured: raw.featured ?? false,
    order: raw.order ?? 0,
    urlMobile: raw.urlMobile,
    urlTablet: raw.urlTablet,
    urlDesktop: raw.urlDesktop,
  });
  return parsed.success ? parsed.data : null;
}

function toAdminPhoto(raw: Record<string, unknown>): AdminGalleryPhoto | null {
  const parsed = adminGalleryPhotoSchema.safeParse({
    id: raw.id,
    category: raw.category,
    title: raw.title,
    featured: raw.featured ?? false,
    order: raw.order ?? 0,
    urlMobile: raw.urlMobile,
    urlTablet: raw.urlTablet,
    urlDesktop: raw.urlDesktop,
    storage: raw.storage ?? "media_assets",
    createdAt: raw.createdAt ?? Date.now(),
    updatedAt: raw.updatedAt ?? Date.now(),
  });
  return parsed.success ? parsed.data : null;
}

export async function listPublicGalleryPhotos(db: Db): Promise<PublicGalleryPhoto[]> {
  const docs = await db
    .collection(GALLERY_PHOTOS_COLLECTION)
    .find({})
    .sort({ order: 1, createdAt: -1 })
    .toArray();

  const items: PublicGalleryPhoto[] = [];
  for (const doc of docs) {
    const parsed = toPublicPhoto(doc as Record<string, unknown>);
    if (parsed) items.push(parsed);
  }
  return items;
}

export async function listAdminGalleryPhotos(db: Db): Promise<AdminGalleryPhoto[]> {
  const docs = await db
    .collection(GALLERY_PHOTOS_COLLECTION)
    .find({})
    .sort({ order: 1, createdAt: -1 })
    .toArray();

  const items: AdminGalleryPhoto[] = [];
  for (const doc of docs) {
    const parsed = toAdminPhoto(doc as Record<string, unknown>);
    if (parsed) items.push(parsed);
  }
  return items;
}

export async function getNextGalleryPhotoOrder(db: Db): Promise<number> {
  const first = await db
    .collection(GALLERY_PHOTOS_COLLECTION)
    .find({})
    .sort({ order: 1 })
    .limit(1)
    .toArray();
  const minOrder = typeof first[0]?.order === "number" ? first[0].order : 10;
  return Math.max(0, minOrder - 1);
}

export async function createAdminGalleryPhoto(
  db: Db,
  input: Omit<GalleryPhotoDocument, "_id">,
): Promise<AdminGalleryPhoto> {
  await ensureGalleryPhotoIndexes(db);
  const doc: GalleryPhotoDocument = {
    _id: new ObjectId(),
    ...input,
  };
  await db.collection<GalleryPhotoDocument>(GALLERY_PHOTOS_COLLECTION).insertOne(doc);
  return {
    id: doc.id,
    category: doc.category,
    title: doc.title,
    featured: doc.featured,
    order: doc.order,
    urlMobile: doc.urlMobile,
    urlTablet: doc.urlTablet,
    urlDesktop: doc.urlDesktop,
    storage: doc.storage,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function updateAdminGalleryPhoto(
  db: Db,
  input: AdminUpdateGalleryPhotoInput,
): Promise<AdminGalleryPhoto | null> {
  const now = Date.now();
  const res = await db.collection(GALLERY_PHOTOS_COLLECTION).findOneAndUpdate(
    { id: input.id },
    {
      $set: {
        category: input.category,
        title: {
          es: input.title.es.trim(),
          en: input.title.en.trim(),
        },
        featured: input.featured,
        order: input.order,
        updatedAt: now,
      },
    },
    { returnDocument: "after" },
  );
  if (!res) return null;
  return toAdminPhoto(res as Record<string, unknown>);
}

export function buildGalleryFtpDeleteConfig(
  ftpBackup?: FtpBackupConfig,
  photosRemoteRoot = process.env.FTP_PHOTOS_REMOTE_DIR ?? "photos",
): GalleryFtpDeleteConfig | undefined {
  if (!ftpBackup) return undefined;
  return {
    host: ftpBackup.host,
    port: ftpBackup.port,
    user: ftpBackup.user,
    password: ftpBackup.password,
    secure: ftpBackup.secure,
    photosRemoteRoot: trimSlashes(photosRemoteRoot.trim()),
  };
}

async function removeSingleFileFromFtp(
  client: BasicFtpClient,
  remotePath: string,
): Promise<{ deleted?: string; error?: string }> {
  try {
    await client.remove(remotePath);
    return { deleted: remotePath };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Ignore 550 "No such file" since media may only exist in MongoDB media_assets.
    if (/550|not found|no such file/i.test(message)) {
      return {};
    }
    return { error: `${remotePath}: ${message}` };
  }
}

async function removeFilesFromFtp(
  config: GalleryFtpDeleteConfig,
  mediaPaths: readonly string[],
): Promise<{ deleted: string[]; errors: string[] }> {
  const deleted: string[] = [];
  const errors: string[] = [];
  const client = new BasicFtpClient(30_000);
  try {
    await client.access({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      secure: config.secure,
    });

    for (const mediaPath of mediaPaths) {
      const cleaned = mediaPath.replace(/^\/+/, "");
      const remotePath = config.photosRemoteRoot
        ? `${config.photosRemoteRoot}/${cleaned}`
        : cleaned;
      const result = await removeSingleFileFromFtp(client, remotePath);
      if (result.deleted) deleted.push(result.deleted);
      if (result.error) errors.push(result.error);
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  } finally {
    client.close();
  }
  return { deleted, errors };
}

export async function deleteAdminGalleryPhoto(
  db: Db,
  id: string,
  options: DeleteGalleryPhotoOptions = {},
): Promise<AdminDeleteGalleryPhotoResult | null> {
  const existing = await db.collection(GALLERY_PHOTOS_COLLECTION).findOne({ id });
  if (!existing) return null;

  const paths = Array.from(
    new Set(
      [existing.urlMobile, existing.urlTablet, existing.urlDesktop].filter(
        (p): p is string => typeof p === "string" && p.trim().length > 0,
      ),
    ),
  );

  await db.collection(GALLERY_PHOTOS_COLLECTION).deleteOne({ id });

  let deletedMediaAssets = 0;
  if (paths.length > 0) {
    const mediaRes = await db
      .collection(MEDIA_ASSETS_COLLECTION)
      .deleteMany({ path: { $in: paths } });
    deletedMediaAssets = mediaRes.deletedCount ?? 0;
  }

  let deletedFtpFiles: string[] = [];
  let ftpErrors: string[] = [];
  if (paths.length > 0) {
    if (options.removeFtpPaths) {
      const res = await options.removeFtpPaths(paths);
      deletedFtpFiles = res.deleted;
      ftpErrors = res.errors;
    } else if (options.ftp) {
      const res = await removeFilesFromFtp(options.ftp, paths);
      deletedFtpFiles = res.deleted;
      ftpErrors = res.errors;
    }
  }

  return {
    id,
    deletedMediaAssets,
    deletedFtpFiles,
    ftpErrors,
  };
}
