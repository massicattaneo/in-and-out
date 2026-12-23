import { adminMediaFolderSchema, type getPinoLogger } from "@in-and-out/domain";
import { randomUUID } from "crypto";
import type { Context, Hono } from "hono";
import { Binary, ObjectId, type Db } from "mongodb";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { resolveDesktopSessionFromRequest } from "../auth/desktopSessionCookie.js";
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

type AdminMediaFolder = ReturnType<typeof adminMediaFolderSchema.parse>;

interface ParsedAdminMediaPayload {
  folder: AdminMediaFolder;
  file: File;
  ext: string;
}

async function authorizeAdminMediaUpload(
  headers: Headers,
  options: RegisterAdminMediaUploadRouteOptions,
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

function parseAdminMediaPayload(
  form: FormData,
): { ok: true; payload: ParsedAdminMediaPayload } | { ok: false; error: string } {
  const folderEntry = form.get("folder");
  const parsedFolder = adminMediaFolderSchema.safeParse(
    typeof folderEntry === "string" ? folderEntry.trim() : "",
  );
  if (!parsedFolder.success) {
    return {
      ok: false,
      error:
        "Carpeta no válida. Usa: workers, treatments, products, promotions, news o beauty-parties.",
    };
  }

  const fileEntry = form.get("file");
  if (!(fileEntry instanceof File)) {
    return { ok: false, error: "Missing image file field ('file')" };
  }

  const ext = ALLOWED_MIME_TO_EXT[fileEntry.type];
  if (!ext) {
    return { ok: false, error: "Formato no soportado. Usa JPEG, PNG o WebP." };
  }

  if (fileEntry.size <= 0 || fileEntry.size > MAX_MEDIA_BYTES) {
    return { ok: false, error: "La imagen debe pesar entre 1 byte y 5 MB." };
  }

  return { ok: true, payload: { folder: parsedFolder.data, file: fileEntry, ext } };
}

async function storeAdminMediaAsset(params: {
  db: Db;
  adminId: string;
  payload: ParsedAdminMediaPayload;
  ensureMediaIndex: (db: Db) => Promise<void>;
}) {
  const { db, adminId, payload, ensureMediaIndex } = params;
  const buffer = Buffer.from(await payload.file.arrayBuffer());
  const path = `/uploads/${payload.folder}/${randomUUID()}.${payload.ext}`;

  await ensureMediaIndex(db);
  await db.collection(MEDIA_ASSETS_COLLECTION).insertOne({
    _id: new ObjectId(),
    path,
    folder: payload.folder,
    contentType: payload.file.type,
    data: new Binary(buffer),
    size: buffer.byteLength,
    created: Date.now(),
    createdBy: adminId,
  });

  return {
    path,
    folder: payload.folder,
    contentType: payload.file.type,
    size: buffer.byteLength,
  };
}

async function handleAdminMediaUpload(
  c: Context,
  options: RegisterAdminMediaUploadRouteOptions,
  ensureMediaIndex: (db: Db) => Promise<void>,
) {
  const auth = await authorizeAdminMediaUpload(c.req.raw.headers, options);
  if (!auth.ok) {
    return c.json({ error: auth.error }, auth.status);
  }

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ error: "Expected multipart/form-data payload" }, 400);
  }

  const parsed = parseAdminMediaPayload(form);
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }

  try {
    const asset = await storeAdminMediaAsset({
      db: auth.db,
      adminId: auth.adminId,
      payload: parsed.payload,
      ensureMediaIndex,
    });
    return c.json(asset, 201);
  } catch (error) {
    options.logger.error({ err: error }, "Failed to upload admin media asset");
    return c.json({ error: "No se pudo guardar la imagen" }, 500);
  }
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

  const ensureMediaIndex = async (db: Db): Promise<void> => {
    const collection = db.collection(MEDIA_ASSETS_COLLECTION);
    if (!indexEnsured && typeof collection.createIndex === "function") {
      indexEnsured = true;
      await collection.createIndex({ path: 1 }, { unique: true }).catch(() => {
        // Ignore index errors on restricted or mocked DBs.
      });
    }
  };

  app.post("/api/admin/media/upload", (c) => handleAdminMediaUpload(c, options, ensureMediaIndex));
}
