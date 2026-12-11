import { adminMediaFolderSchema, type getPinoLogger } from "@in-and-out/domain";
import { randomUUID } from "crypto";
import type { Hono } from "hono";
import { Binary, ObjectId, type Db } from "mongodb";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";
import { MEDIA_ASSETS_COLLECTION } from "./adminWorkerPhoto.js";

const MAX_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export interface RegisterAdminMediaUploadRouteOptions {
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

/**
 * Registers `POST /api/admin/media/upload` for uploading admin images (workers, treatments,
 * products, promotions, news, beauty-parties) into MongoDB (`media_assets`), served via
 * `mediaProxy` under `/uploads/<folder>/*`.
 */
export function registerAdminMediaUploadRoute(
  app: Hono,
  options: RegisterAdminMediaUploadRouteOptions,
): void {
  let indexEnsured = false;

  app.post("/api/admin/media/upload", async (c) => {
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

    const folderEntry = formData.get("folder");
    const parsedFolder = adminMediaFolderSchema.safeParse(
      typeof folderEntry === "string" ? folderEntry.trim() : "",
    );
    if (!parsedFolder.success) {
      return c.json(
        {
          error:
            "Carpeta no válida. Usa: workers, treatments, products, promotions, news o beauty-parties.",
        },
        400,
      );
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return c.json({ error: "Missing image file field ('file')" }, 400);
    }

    const ext = ALLOWED_MIME_TO_EXT[fileEntry.type];
    if (!ext) {
      return c.json({ error: "Formato no soportado. Usa JPEG, PNG o WebP." }, 400);
    }

    if (fileEntry.size <= 0 || fileEntry.size > MAX_MEDIA_BYTES) {
      return c.json({ error: "La imagen debe pesar entre 1 byte y 5 MB." }, 400);
    }

    try {
      const arrayBuffer = await fileEntry.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const path = `/uploads/${parsedFolder.data}/${randomUUID()}.${ext}`;
      const collection = options.db.collection(MEDIA_ASSETS_COLLECTION);

      if (!indexEnsured && typeof collection.createIndex === "function") {
        indexEnsured = true;
        await collection.createIndex({ path: 1 }, { unique: true }).catch(() => {
          // Ignore index errors on restricted or mocked DBs.
        });
      }

      await collection.insertOne({
        _id: new ObjectId(),
        path,
        folder: parsedFolder.data,
        contentType: fileEntry.type,
        data: new Binary(buffer),
        size: buffer.byteLength,
        created: Date.now(),
        createdBy: activeUser.id,
      });

      return c.json(
        {
          path,
          folder: parsedFolder.data,
          contentType: fileEntry.type,
          size: buffer.byteLength,
        },
        201,
      );
    } catch (error) {
      options.logger.error({ err: error }, "Failed to upload admin media asset");
      return c.json({ error: "No se pudo guardar la imagen" }, 500);
    }
  });
}
