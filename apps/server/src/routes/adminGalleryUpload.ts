import { galleryCategoryIdSchema, type getPinoLogger } from "@in-and-out/domain";
import { randomUUID } from "crypto";
import type { Hono } from "hono";
import { Binary, ObjectId, type Db } from "mongodb";
import sharp from "sharp";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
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

function extractBearerToken(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function slugifyFilePart(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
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

  app.post("/api/admin/gallery/upload", async (c) => {
    if (!options.db) {
      return c.json({ error: "Database connection unavailable" }, 503);
    }

    const bearer = extractBearerToken(c.req.raw.headers);
    const desktopSession = bearer ? options.desktopSessionTokens.verifyToken(bearer) : null;
    if (!desktopSession || desktopSession.kind !== "admin") {
      return c.json({ error: "Admin authentication required" }, 401);
    }

    const activeUser = await resolveActiveDesktopSessionUser(options.db, desktopSession, {
      webmasterEmail: options.webmasterEmail,
    });
    if (!activeUser || activeUser.kind !== "admin") {
      return c.json({ error: "Admin session expired or invalid" }, 401);
    }

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: "Expected multipart/form-data payload" }, 400);
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return c.json({ error: "Falta el archivo de imagen ('file')." }, 400);
    }

    if (!ALLOWED_MIME_TYPES.has(fileEntry.type)) {
      return c.json({ error: "Formato no soportado. Usa JPEG, PNG o WebP." }, 400);
    }

    if (fileEntry.size <= 0 || fileEntry.size > MAX_GALLERY_UPLOAD_BYTES) {
      return c.json({ error: "La imagen debe pesar entre 1 byte y 10 MB." }, 400);
    }

    const rawCategory = formData.get("category");
    const parsedCategory = galleryCategoryIdSchema.safeParse(
      typeof rawCategory === "string" ? rawCategory.trim() : "",
    );
    if (!parsedCategory.success) {
      return c.json({ error: "Categoría no válida." }, 400);
    }

    const rawTitleEs = formData.get("titleEs");
    const titleEs = typeof rawTitleEs === "string" ? rawTitleEs.trim() : "";
    if (!titleEs || titleEs.length > 200) {
      return c.json({ error: "El título en español es obligatorio (máx. 200 caracteres)." }, 400);
    }

    const rawTitleEn = formData.get("titleEn");
    const titleEn =
      typeof rawTitleEn === "string" && rawTitleEn.trim().length > 0
        ? rawTitleEn.trim().slice(0, 200)
        : titleEs;

    const rawFeatured = formData.get("featured");
    const featured = rawFeatured === "true" || rawFeatured === "1";

    const rawOrder = formData.get("order");
    const parsedOrder =
      typeof rawOrder === "string" && rawOrder.trim().length > 0 ? Number(rawOrder) : Number.NaN;

    try {
      const inputBuffer = Buffer.from(await fileEntry.arrayBuffer());
      const variants = await generateGalleryImageVariants(inputBuffer);

      const shortUid = randomUUID().slice(0, 8);
      const slug = slugifyFilePart(titleEs) || "foto";
      const photoId = `${slug}-${shortUid}`;
      const baseFileName = `${photoId}.jpg`;

      const urlMobile = `/uploads/fotos/mobile.${baseFileName}`;
      const urlTablet = `/uploads/fotos/tablet.${baseFileName}`;
      const urlDesktop = `/uploads/fotos/desktop.${baseFileName}`;

      const mediaCol = options.db.collection(MEDIA_ASSETS_COLLECTION);
      if (!mediaIndexEnsured && typeof mediaCol.createIndex === "function") {
        mediaIndexEnsured = true;
        await mediaCol.createIndex({ path: 1 }, { unique: true }).catch(() => {});
      }

      const now = Date.now();
      await mediaCol.insertMany([
        {
          _id: new ObjectId(),
          path: urlMobile,
          folder: "fotos",
          contentType: "image/jpeg",
          data: new Binary(variants.mobile),
          size: variants.mobile.byteLength,
          created: now,
          createdBy: activeUser.id,
        },
        {
          _id: new ObjectId(),
          path: urlTablet,
          folder: "fotos",
          contentType: "image/jpeg",
          data: new Binary(variants.tablet),
          size: variants.tablet.byteLength,
          created: now,
          createdBy: activeUser.id,
        },
        {
          _id: new ObjectId(),
          path: urlDesktop,
          folder: "fotos",
          contentType: "image/jpeg",
          data: new Binary(variants.desktop),
          size: variants.desktop.byteLength,
          created: now,
          createdBy: activeUser.id,
        },
      ]);

      const order = Number.isInteger(parsedOrder) && parsedOrder >= 0
        ? parsedOrder
        : await getNextGalleryPhotoOrder(options.db);

      const photo = await createAdminGalleryPhoto(options.db, {
        id: photoId,
        category: parsedCategory.data,
        title: { es: titleEs, en: titleEn },
        featured,
        order,
        urlMobile,
        urlTablet,
        urlDesktop,
        storage: "media_assets",
        createdAt: now,
        updatedAt: now,
      });

      return c.json(
        {
          photo,
          sizes: {
            mobile: variants.mobile.byteLength,
            tablet: variants.tablet.byteLength,
            desktop: variants.desktop.byteLength,
          },
        },
        201,
      );
    } catch (error) {
      options.logger.error({ err: error }, "Failed to process and upload gallery photo");
      return c.json({ error: "No se pudo procesar o guardar la imagen." }, 500);
    }
  });
}
