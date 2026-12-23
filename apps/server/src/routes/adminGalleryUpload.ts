import { galleryCategoryIdSchema, trimChar, type getPinoLogger } from "@in-and-out/domain";
import { randomUUID } from "crypto";
import type { Context, Hono } from "hono";
import { Binary, ObjectId, type Db } from "mongodb";
import sharp from "sharp";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { resolveDesktopSessionFromRequest } from "../auth/desktopSessionCookie.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";
import {
  createAdminGalleryPhoto,
  getNextGalleryPhotoOrder,
} from "../repositories/galleryPhotos.js";
import { MEDIA_ASSETS_COLLECTION } from "./adminWorkerPhoto.js";

const MAX_GALLERY_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const GALLERY_VARIANT_WIDTHS = {
  mobile: 480,
  tablet: 960,
  desktop: 1600,
} as const;

export interface GalleryImageVariants {
  mobile: Buffer;
  tablet: Buffer;
  desktop: Buffer;
}

/** Generates auto-oriented progressive JPEG variants (mobile 480w, tablet 960w, desktop 1600w). */
export async function generateGalleryImageVariants(
  inputBuffer: Buffer,
): Promise<GalleryImageVariants> {
  const base = sharp(inputBuffer, { failOn: "none" }).rotate();
  const [mobile, tablet, desktop] = await Promise.all([
    base
      .clone()
      .resize({ width: GALLERY_VARIANT_WIDTHS.mobile, withoutEnlargement: true })
      .jpeg({ quality: 82, progressive: true, mozjpeg: true })
      .toBuffer(),
    base
      .clone()
      .resize({ width: GALLERY_VARIANT_WIDTHS.tablet, withoutEnlargement: true })
      .jpeg({ quality: 84, progressive: true, mozjpeg: true })
      .toBuffer(),
    base
      .clone()
      .resize({ width: GALLERY_VARIANT_WIDTHS.desktop, withoutEnlargement: true })
      .jpeg({ quality: 86, progressive: true, mozjpeg: true })
      .toBuffer(),
  ]);

  return { mobile, tablet, desktop };
}

export interface RegisterAdminGalleryUploadRouteOptions {
  db?: Db;
  desktopSessionTokens: DesktopSessionTokenService;
  webmasterEmail?: string;
  logger: ReturnType<typeof getPinoLogger>;
}

function slugifyFilePart(value: string): string {
  const slug = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  return trimChar(slug, "-").slice(0, 48);
}

type GalleryCategoryId = ReturnType<typeof galleryCategoryIdSchema.parse>;

interface ParsedGalleryUploadPayload {
  file: File;
  category: GalleryCategoryId;
  titleEs: string;
  titleEn: string;
  featured: boolean;
  parsedOrder: number;
}

interface GalleryVariantUrls {
  mobile: string;
  tablet: string;
  desktop: string;
}

function readFormString(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function authorizeAdminGalleryUpload(
  headers: Headers,
  options: RegisterAdminGalleryUploadRouteOptions,
): Promise<
  { ok: true; db: Db; adminId: string } | { ok: false; error: string; status: 401 | 503 }
> {
  if (!options.db) {
    return { ok: false, error: "Database connection unavailable", status: 503 };
  }

  const desktopSession = resolveDesktopSessionFromRequest(
    headers,
    options.desktopSessionTokens,
    "admin",
  );
  if (!desktopSession || desktopSession.kind !== "admin") {
    return { ok: false, error: "Admin authentication required", status: 401 };
  }

  const activeUser = await resolveActiveDesktopSessionUser(options.db, desktopSession, {
    webmasterEmail: options.webmasterEmail,
  });
  if (!activeUser || activeUser.kind !== "admin") {
    return { ok: false, error: "Admin session expired or invalid", status: 401 };
  }

  return { ok: true, db: options.db, adminId: activeUser.id };
}

function validateGalleryImageFile(
  form: FormData,
): { ok: true; file: File } | { ok: false; error: string } {
  const fileEntry = form.get("file");
  if (!(fileEntry instanceof File)) {
    return { ok: false, error: "Falta el archivo de imagen ('file')." };
  }

  if (!ALLOWED_MIME_TYPES.has(fileEntry.type)) {
    return { ok: false, error: "Formato no soportado. Usa JPEG, PNG o WebP." };
  }

  if (fileEntry.size <= 0 || fileEntry.size > MAX_GALLERY_UPLOAD_BYTES) {
    return { ok: false, error: "La imagen debe pesar entre 1 byte y 10 MB." };
  }

  return { ok: true, file: fileEntry };
}

function parseGalleryUploadPayload(
  form: FormData,
): { ok: true; payload: ParsedGalleryUploadPayload } | { ok: false; error: string } {
  const fileResult = validateGalleryImageFile(form);
  if (!fileResult.ok) {
    return fileResult;
  }

  const parsedCategory = galleryCategoryIdSchema.safeParse(readFormString(form, "category"));
  if (!parsedCategory.success) {
    return { ok: false, error: "Categoría no válida." };
  }

  const titleEs = readFormString(form, "titleEs");
  if (!titleEs || titleEs.length > 200) {
    return { ok: false, error: "El título en español es obligatorio (máx. 200 caracteres)." };
  }

  const rawTitleEn = readFormString(form, "titleEn");
  const titleEn = rawTitleEn.length > 0 ? rawTitleEn.slice(0, 200) : titleEs;
  const rawFeatured = form.get("featured");
  const featured = rawFeatured === "true" || rawFeatured === "1";
  const rawOrder = readFormString(form, "order");
  const parsedOrder = rawOrder.length > 0 ? Number(rawOrder) : Number.NaN;

  return {
    ok: true,
    payload: {
      file: fileResult.file,
      category: parsedCategory.data,
      titleEs,
      titleEn,
      featured,
      parsedOrder,
    },
  };
}

function buildGalleryVariantMediaDocs(params: {
  variants: GalleryImageVariants;
  urls: GalleryVariantUrls;
  now: number;
  createdBy: string;
}) {
  const { variants, urls, now, createdBy } = params;
  return (["mobile", "tablet", "desktop"] as const).map((sizeKey) => ({
    _id: new ObjectId(),
    path: urls[sizeKey],
    folder: "fotos",
    contentType: "image/jpeg",
    data: new Binary(variants[sizeKey]),
    size: variants[sizeKey].byteLength,
    created: now,
    createdBy,
  }));
}

async function storeGalleryUpload(params: {
  db: Db;
  adminId: string;
  payload: ParsedGalleryUploadPayload;
  ensureMediaIndex: (db: Db) => Promise<void>;
}) {
  const { db, adminId, payload, ensureMediaIndex } = params;
  const inputBuffer = Buffer.from(await payload.file.arrayBuffer());
  const variants = await generateGalleryImageVariants(inputBuffer);

  const shortUid = randomUUID().slice(0, 8);
  const slug = slugifyFilePart(payload.titleEs) || "foto";
  const photoId = `${slug}-${shortUid}`;
  const baseFileName = `${photoId}.jpg`;
  const urls: GalleryVariantUrls = {
    mobile: `/uploads/fotos/mobile.${baseFileName}`,
    tablet: `/uploads/fotos/tablet.${baseFileName}`,
    desktop: `/uploads/fotos/desktop.${baseFileName}`,
  };

  await ensureMediaIndex(db);
  const now = Date.now();
  await db
    .collection(MEDIA_ASSETS_COLLECTION)
    .insertMany(buildGalleryVariantMediaDocs({ variants, urls, now, createdBy: adminId }));

  const order =
    Number.isInteger(payload.parsedOrder) && payload.parsedOrder >= 0
      ? payload.parsedOrder
      : await getNextGalleryPhotoOrder(db);

  const photo = await createAdminGalleryPhoto(db, {
    id: photoId,
    category: payload.category,
    title: { es: payload.titleEs, en: payload.titleEn },
    featured: payload.featured,
    order,
    urlMobile: urls.mobile,
    urlTablet: urls.tablet,
    urlDesktop: urls.desktop,
    storage: "media_assets",
    createdAt: now,
    updatedAt: now,
  });

  return {
    photo,
    sizes: {
      mobile: variants.mobile.byteLength,
      tablet: variants.tablet.byteLength,
      desktop: variants.desktop.byteLength,
    },
  };
}

async function handleAdminGalleryUpload(
  c: Context,
  options: RegisterAdminGalleryUploadRouteOptions,
  ensureMediaIndex: (db: Db) => Promise<void>,
) {
  const auth = await authorizeAdminGalleryUpload(c.req.raw.headers, options);
  if (!auth.ok) {
    return c.json({ error: auth.error }, auth.status);
  }

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: "Expected multipart/form-data payload" }, 400);
  }

  const parsed = parseGalleryUploadPayload(form);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  try {
    const result = await storeGalleryUpload({
      db: auth.db,
      adminId: auth.adminId,
      payload: parsed.payload,
      ensureMediaIndex,
    });
    return c.json(result, 201);
  } catch (error) {
    options.logger.error({ err: error }, "Failed to process and upload gallery photo");
    return c.json({ error: "No se pudo procesar o guardar la imagen." }, 500);
  }
}

/**
 * Registers `POST /api/admin/gallery/upload` which automatically generates mobile (480w),
 * tablet (960w), and desktop (1600w) JPEG variants in `media_assets` and inserts the
 * corresponding document into `gallery_photos`.
 */
export function registerAdminGalleryUploadRoute(
  app: Hono,
  options: RegisterAdminGalleryUploadRouteOptions,
): void {
  let mediaIndexEnsured = false;

  const ensureMediaIndex = async (db: Db): Promise<void> => {
    const mediaCol = db.collection(MEDIA_ASSETS_COLLECTION);
    if (!mediaIndexEnsured && typeof mediaCol.createIndex === "function") {
      mediaIndexEnsured = true;
      await mediaCol.createIndex({ path: 1 }, { unique: true }).catch(() => {});
    }
  };

  app.post("/api/admin/gallery/upload", (c) =>
    handleAdminGalleryUpload(c, options, ensureMediaIndex),
  );
}
