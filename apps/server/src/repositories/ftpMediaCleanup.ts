import {
  type AdminFtpFolderSummary,
  type AdminFtpImagesAuditOutput,
  type AdminFtpImagesCleanupOutput,
  type AdminFtpUnusedImageItem,
} from "@in-and-out/domain";
import { Client as BasicFtpClient, FileType } from "basic-ftp";
import type { Db } from "mongodb";
import type { GalleryFtpDeleteConfig } from "./galleryPhotos.js";

const ALL_MANAGED_PREFIXES = ["google/drive", "uploads", "wp-uploads"] as const;
const FTP_CLEANUP_PREFIXES = ["uploads"] as const;
const FTP_TIMEOUT_MS = 90_000;
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".svg", ".ico"]);
const ALL_MEDIA_PATH_REGEX =
  /(?:https?:\/\/photos\.inandoutbelleza\.es)?(\/(?:google\/drive|uploads|wp-uploads)\/[^\s"'<>)]+)/gi;

/** All live MongoDB collections that can store public or operational media URLs. */
const REFERENCING_COLLECTIONS = [
  { name: "treatments", skipDeleted: true },
  { name: "products", skipDeleted: true },
  { name: "promotions", skipDeleted: true },
  { name: "news", skipDeleted: true },
  { name: "beautyParties", skipDeleted: true },
  { name: "bonusCards", skipDeleted: true },
  { name: "gallery_photos", skipDeleted: false },
  { name: "workers", skipDeleted: true },
  { name: "newsletter_campaigns", skipDeleted: false },
  { name: "centers", skipDeleted: false },
  { name: "settings", skipDeleted: false },
  { name: "comments", skipDeleted: false },
  { name: "orders", skipDeleted: false },
] as const;

export interface FtpDirEntry {
  name: string;
  isDirectory: boolean;
  isFile: boolean;
  size: number;
  modifiedAt: string | null;
}

export interface FtpMediaTransport {
  listDir: (remoteDir: string) => Promise<FtpDirEntry[]>;
  removeFile: (remotePath: string) => Promise<void>;
  close: () => void;
}

export interface FtpMediaCleanupOptions {
  createTransport?: (config: GalleryFtpDeleteConfig) => Promise<FtpMediaTransport>;
}

function isNotFoundFtpError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /\b550\b|not found|no such file|failed to change directory/i.test(message);
}

function hasImageExtension(filePath: string): boolean {
  const dotIdx = filePath.lastIndexOf(".");
  if (dotIdx === -1) return false;
  return IMAGE_EXTENSIONS.has(filePath.slice(dotIdx).toLowerCase());
}

function normalizeManagedPath(
  rawPath: string,
  allowedPrefixes: readonly string[],
): string | null {
  const trimmed = rawPath.trim().replace(/^https?:\/\/photos\.inandoutbelleza\.es/i, "");
  const withoutQuery = trimmed.split(/[?#]/, 1)[0] ?? "";
  let decoded: string;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    decoded = withoutQuery;
  }

  const collapsed = decoded.replace(/\/{2,}/g, "/");
  if (!collapsed.startsWith("/") || collapsed.includes("..") || collapsed.includes("\\")) {
    return null;
  }
  const relative = collapsed.slice(1);
  return allowedPrefixes.some((prefix) => relative.startsWith(`${prefix}/`)) ? collapsed : null;
}

export function normalizeMediaPath(rawPath: string): string | null {
  return normalizeManagedPath(rawPath, FTP_CLEANUP_PREFIXES);
}

export function normalizeAnyManagedMediaPath(rawPath: string): string | null {
  return normalizeManagedPath(rawPath, ALL_MANAGED_PREFIXES);
}

function collectMediaPathsFromValue(value: unknown, target: Set<string>): void {
  if (typeof value === "string") {
    for (const match of value.matchAll(ALL_MEDIA_PATH_REGEX)) {
      const normalized = normalizeAnyManagedMediaPath(match[1] ?? "");
      if (!normalized) continue;
      target.add(normalized);
      target.add(normalized.toLowerCase());
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectMediaPathsFromValue(item, target);
    return;
  }
  if (value && typeof value === "object") {
    for (const nested of Object.values(value)) collectMediaPathsFromValue(nested, target);
  }
}

/** Collects every `/google/drive/*`, `/uploads/*`, and `/wp-uploads/*` path referenced by live MongoDB docs. */
export async function collectProductionReferencedMediaPaths(db: Db): Promise<Set<string>> {
  const referenced = new Set<string>();
  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = new Set(existing.map((col) => col.name));

  for (const spec of REFERENCING_COLLECTIONS) {
    if (!existingNames.has(spec.name)) continue;
    const filter = spec.skipDeleted ? { deleted: { $ne: true }, isDeleted: { $ne: true } } : {};
    const docs = await db.collection(spec.name).find(filter).toArray();
    for (const doc of docs) collectMediaPathsFromValue(doc, referenced);
  }
  return referenced;
}

async function createBasicFtpTransport(
  config: GalleryFtpDeleteConfig,
): Promise<FtpMediaTransport> {
  const client = new BasicFtpClient(FTP_TIMEOUT_MS);
  await client.access({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    secure: config.secure,
  });

  return {
    async listDir(remoteDir: string): Promise<FtpDirEntry[]> {
      const absDir = remoteDir.startsWith("/") ? remoteDir : `/${remoteDir}`;
      await client.cd(absDir);
      const entries = await client.list();
      return entries.map((entry) => ({
        name: entry.name,
        isDirectory: entry.type === FileType.Directory,
        isFile: entry.type === FileType.File,
        size: Number.isFinite(entry.size) && entry.size > 0 ? entry.size : 0,
        modifiedAt: entry.modifiedAt ? entry.modifiedAt.toISOString() : null,
      }));
    },
    async removeFile(remotePath: string): Promise<void> {
      const absPath = remotePath.startsWith("/") ? remotePath : `/${remotePath}`;
      await client.remove(absPath);
    },
    close: () => client.close(),
  };
}

function buildRemotePath(photosRemoteRoot: string, relativePath: string): string {
  const cleanedRoot = photosRemoteRoot.replace(/^\/+|\/+$/g, "");
  const cleanedRel = relativePath.replace(/^\/+/, "");
  return cleanedRoot ? `/${cleanedRoot}/${cleanedRel}` : `/${cleanedRel}`;
}

function resolveDisplayFolder(mediaPath: string): string {
  const parts = mediaPath.replace(/^\/+/, "").split("/");
  if (parts.length <= 2) return parts[0] ?? "uploads";
  return `${parts[0]}/${parts[1]}`;
}

interface WalkContext {
  transport: FtpMediaTransport;
  photosRemoteRoot: string;
  collected: AdminFtpUnusedImageItem[];
  warnings: string[];
}

async function walkRemotePrefix(
  ctx: WalkContext,
  relativeDir: string,
  depth: number,
): Promise<void> {
  if (depth > 8) return;
  const remoteDir = buildRemotePath(ctx.photosRemoteRoot, relativeDir);
  let entries: FtpDirEntry[];
  try {
    entries = await ctx.transport.listDir(remoteDir);
  } catch (err) {
    if (!isNotFoundFtpError(err)) {
      const message = err instanceof Error ? err.message : String(err);
      ctx.warnings.push(`${remoteDir}: ${message}`);
    }
    return;
  }

  for (const entry of entries) {
    if (!entry.name || entry.name === "." || entry.name === "..") continue;
    const nextRel = `${relativeDir}/${entry.name}`;
    if (entry.isDirectory) {
      await walkRemotePrefix(ctx, nextRel, depth + 1);
    } else if (entry.isFile && hasImageExtension(entry.name)) {
      const mediaPath = `/${nextRel}`;
      ctx.collected.push({
        mediaPath,
        remotePath: buildRemotePath(ctx.photosRemoteRoot, nextRel),
        folder: resolveDisplayFolder(mediaPath),
        sizeBytes: entry.size,
        modifiedAt: entry.modifiedAt,
      });
    }
  }
}

function buildFolderBreakdown(
  allImages: readonly AdminFtpUnusedImageItem[],
  unusedSet: ReadonlySet<string>,
): AdminFtpFolderSummary[] {
  const byFolder = new Map<string, AdminFtpFolderSummary>();
  for (const item of allImages) {
    const current = byFolder.get(item.folder) ?? {
      folder: item.folder,
      totalCount: 0,
      referencedBytes: 0,
      unusedCount: 0,
      unusedBytes: 0,
    };
    current.totalCount += 1;
    if (unusedSet.has(item.mediaPath)) {
      current.unusedCount += 1;
      current.unusedBytes += item.sizeBytes;
    } else {
      current.referencedBytes += item.sizeBytes;
    }
    byFolder.set(item.folder, current);
  }
  return Array.from(byFolder.values()).sort(
    (a, b) => b.unusedCount - a.unusedCount || a.folder.localeCompare(b.folder),
  );
}

/** Scans managed FTP image folders and returns every image not referenced in live MongoDB collections. */
export async function auditUnusedFtpImages(
  db: Db,
  config: GalleryFtpDeleteConfig | undefined,
  options: FtpMediaCleanupOptions = {},
): Promise<AdminFtpImagesAuditOutput> {
  if (!config) {
    return {
      ftpConfigured: false,
      photosRemoteRoot: "",
      scannedFolders: [],
      totalFtpImages: 0,
      referencedCount: 0,
      referencedTotalBytes: 0,
      unusedCount: 0,
      unusedTotalBytes: 0,
      folderBreakdown: [],
      unusedFiles: [],
      warnings: ["Las credenciales FTP no están configuradas en el servidor."],
    };
  }

  const referenced = await collectProductionReferencedMediaPaths(db);
  const createTransport = options.createTransport ?? createBasicFtpTransport;
  const transport = await createTransport(config);
  const allImages: AdminFtpUnusedImageItem[] = [];
  const warnings: string[] = [];

  try {
    const ctx: WalkContext = { transport, photosRemoteRoot: config.photosRemoteRoot, collected: allImages, warnings };
    for (const prefix of FTP_CLEANUP_PREFIXES) {
      await walkRemotePrefix(ctx, prefix, 0);
    }
  } finally {
    transport.close();
  }

  const unusedFiles = allImages
    .filter((item) => !referenced.has(item.mediaPath) && !referenced.has(item.mediaPath.toLowerCase()))
    .sort((a, b) => a.folder.localeCompare(b.folder) || a.mediaPath.localeCompare(b.mediaPath));
  const unusedSet = new Set(unusedFiles.map((f) => f.mediaPath));
  const unusedTotalBytes = unusedFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
  const allTotalBytes = allImages.reduce((sum, f) => sum + f.sizeBytes, 0);

  return {
    ftpConfigured: true,
    photosRemoteRoot: config.photosRemoteRoot,
    scannedFolders: [...FTP_CLEANUP_PREFIXES],
    totalFtpImages: allImages.length,
    referencedCount: allImages.length - unusedFiles.length,
    referencedTotalBytes: allTotalBytes - unusedTotalBytes,
    unusedCount: unusedFiles.length,
    unusedTotalBytes,
    folderBreakdown: buildFolderBreakdown(allImages, unusedSet),
    unusedFiles,
    warnings,
  };
}

function classifyPathsForDeletion(
  mediaPaths: readonly string[],
  referenced: ReadonlySet<string>,
): { toDelete: string[]; skippedReferencedCount: number; skippedInvalidCount: number } {
  const seen = new Set<string>();
  const toDelete: string[] = [];
  let skippedReferencedCount = 0;
  let skippedInvalidCount = 0;

  for (const raw of mediaPaths) {
    const normalized = normalizeMediaPath(raw);
    if (!normalized || !hasImageExtension(normalized)) {
      skippedInvalidCount += 1;
      continue;
    }
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    if (referenced.has(normalized) || referenced.has(normalized.toLowerCase())) {
      skippedReferencedCount += 1;
      continue;
    }
    toDelete.push(normalized);
  }

  return { toDelete, skippedReferencedCount, skippedInvalidCount };
}

async function removeRemoteImageSafely(
  transport: FtpMediaTransport,
  remotePath: string,
): Promise<{ deleted: boolean; error?: string }> {
  try {
    await transport.removeFile(remotePath);
    return { deleted: true };
  } catch (err) {
    if (isNotFoundFtpError(err)) return { deleted: false };
    return { deleted: false, error: `${remotePath}: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Deletes confirmed unused image paths from FTP after re-verifying against live MongoDB references. */
export async function cleanupUnusedFtpImages(
  db: Db,
  config: GalleryFtpDeleteConfig | undefined,
  mediaPaths: readonly string[],
  options: FtpMediaCleanupOptions = {},
): Promise<AdminFtpImagesCleanupOutput> {
  if (!config) throw new Error("Las credenciales FTP no están configuradas en el servidor.");

  const referenced = await collectProductionReferencedMediaPaths(db);
  if (referenced.size === 0) {
    throw new Error("Seguridad: no se detectaron referencias de imágenes en producción; limpieza cancelada.");
  }

  const { toDelete, skippedReferencedCount, skippedInvalidCount } = classifyPathsForDeletion(mediaPaths, referenced);
  if (toDelete.length === 0) {
    return { deletedCount: 0, skippedReferencedCount, skippedInvalidCount, errors: [] };
  }

  const createTransport = options.createTransport ?? createBasicFtpTransport;
  const transport = await createTransport(config);
  let deletedCount = 0;
  const errors: string[] = [];

  try {
    for (const mediaPath of toDelete) {
      const remotePath = buildRemotePath(config.photosRemoteRoot, mediaPath);
      const outcome = await removeRemoteImageSafely(transport, remotePath);
      if (outcome.deleted) deletedCount += 1;
      if (outcome.error) errors.push(outcome.error);
    }
  } finally {
    transport.close();
  }

  return { deletedCount, skippedReferencedCount, skippedInvalidCount, errors };
}
