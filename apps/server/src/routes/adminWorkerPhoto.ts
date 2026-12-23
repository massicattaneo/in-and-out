import type { getPinoLogger } from "@in-and-out/domain";
import { randomUUID } from "crypto";
import type { Context, Hono } from "hono";
import { Binary, ObjectId, type Db } from "mongodb";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { resolveDesktopSessionFromRequest } from "../auth/desktopSessionCookie.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const MEDIA_ASSETS_COLLECTION = "media_assets";

export interface RegisterAdminWorkerPhotoRouteOptions {
  db?: Db;
  desktopSessionTokens: DesktopSessionTokenService;
  webmasterEmail?: string;
  logger: ReturnType<typeof getPinoLogger>;
}

interface MediaAssetsIndexState {
  ensured: boolean;
}

type AdminPhotoAuthResult =
  { ok: true; userId: string } | { ok: false; status: 401; error: string };

type ValidatedWorkerPhotoResult =
  { ok: true; file: File; extension: string } | { ok: false; status: 400; error: string };

/**
 * Registers `POST /api/admin/workers/photo` for uploading worker profile images
 * into MongoDB (`media_assets`), served via `mediaProxy` under `/uploads/workers/*`.
 */
export function registerAdminWorkerPhotoRoute(
  app: Hono,
  options: RegisterAdminWorkerPhotoRouteOptions,
): void {
  const indexState: MediaAssetsIndexState = { ensured: false };

  app.post("/api/admin/workers/photo", (c) => handleAdminWorkerPhotoUpload(c, options, indexState));
}

async function handleAdminWorkerPhotoUpload(
  c: Context,
  options: RegisterAdminWorkerPhotoRouteOptions,
  indexState: MediaAssetsIndexState,
): Promise<Response> {
  if (!options.db) {
    return c.json({ error: "Database connection unavailable" }, 503);
  }

  const authResult = await authenticateAdminPhotoUploader(c.req.raw.headers, options.db, options);
  if (!authResult.ok) {
    return c.json({ error: authResult.error }, authResult.status);
  }

  const photoResult = await extractValidatedWorkerPhoto(c);
  if (!photoResult.ok) {
    return c.json({ error: photoResult.error }, photoResult.status);
  }

  try {
    const storedAsset = await persistWorkerPhotoAsset({
      db: options.db,
      file: photoResult.file,
      extension: photoResult.extension,
      createdBy: authResult.userId,
      indexState,
    });
    return c.json(storedAsset, 201);
  } catch (error) {
    options.logger.error({ err: error }, "Failed to upload worker profile photo");
    return c.json({ error: "No se pudo guardar la imagen" }, 500);
  }
}

async function authenticateAdminPhotoUploader(
  headers: Headers,
  db: Db,
  options: RegisterAdminWorkerPhotoRouteOptions,
): Promise<AdminPhotoAuthResult> {
  const desktopSession = resolveDesktopSessionFromRequest(
    headers,
    options.desktopSessionTokens,
    "admin",
  );
  if (!desktopSession || desktopSession.kind !== "admin") {
    return { ok: false, status: 401, error: "Admin authentication required" };
  }

  const activeUser = await resolveActiveDesktopSessionUser(db, desktopSession, {
    webmasterEmail: options.webmasterEmail,
  });
  if (!activeUser || activeUser.kind !== "admin") {
    return { ok: false, status: 401, error: "Admin session expired or invalid" };
  }

  return { ok: true, userId: activeUser.id };
}

async function extractValidatedWorkerPhoto(c: Context): Promise<ValidatedWorkerPhotoResult> {
  let multipartForm: FormData;
  try {
    multipartForm = await c.req.formData();
  } catch {
    return { ok: false, status: 400, error: "Expected multipart/form-data payload" };
  }

  const fileEntry = multipartForm.get("file");
  if (!(fileEntry instanceof File)) {
    return { ok: false, status: 400, error: "Missing image file field ('file')" };
  }

  const extension = ALLOWED_MIME_TO_EXT[fileEntry.type];
  if (!extension) {
    return { ok: false, status: 400, error: "Formato no soportado. Usa JPEG, PNG o WebP." };
  }

  if (fileEntry.size <= 0 || fileEntry.size > MAX_PHOTO_BYTES) {
    return { ok: false, status: 400, error: "La imagen debe pesar entre 1 byte y 5 MB." };
  }

  return { ok: true, file: fileEntry, extension };
}

async function persistWorkerPhotoAsset(params: {
  db: Db;
  file: File;
  extension: string;
  createdBy: string;
  indexState: MediaAssetsIndexState;
}): Promise<{ path: string; contentType: string; size: number }> {
  const arrayBuffer = await params.file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const path = `/uploads/workers/${randomUUID()}.${params.extension}`;
  const collection = params.db.collection(MEDIA_ASSETS_COLLECTION);

  if (!params.indexState.ensured && typeof collection.createIndex === "function") {
    params.indexState.ensured = true;
    await collection.createIndex({ path: 1 }, { unique: true }).catch(() => {
      // Ignore index errors on restricted or mocked DBs.
    });
  }

  await collection.insertOne({
    _id: new ObjectId(),
    path,
    contentType: params.file.type,
    data: new Binary(buffer),
    size: buffer.byteLength,
    created: Date.now(),
    createdBy: params.createdBy,
  });

  return {
    path,
    contentType: params.file.type,
    size: buffer.byteLength,
  };
}
