import type {
  AdminFtpFolderSummary,
  AdminMongoMediaAuditOutput,
  AdminMongoMediaCleanupOutput,
  AdminMongoUnusedMediaItem,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { MEDIA_ASSETS_COLLECTION } from "../routes/adminWorkerPhoto.js";
import {
  collectProductionReferencedMediaPaths,
  normalizeAnyManagedMediaPath,
} from "./ftpMediaCleanup.js";

const DEFAULT_RECENT_GRACE_MS = 15 * 60 * 1000;

interface MediaAssetMetaDoc {
  path?: unknown;
  folder?: unknown;
  contentType?: unknown;
  size?: unknown;
  created?: unknown;
}

export interface MongoMediaCleanupOptions {
  nowMs?: number;
  recentGraceMs?: number;
}

function resolveAssetFolder(path: string, rawFolder: unknown): string {
  if (typeof rawFolder === "string" && rawFolder.trim().length > 0) {
    return rawFolder.trim();
  }
  const parts = path.replace(/^\/+/, "").split("/");
  if (parts.length >= 3) return `${parts[0]}/${parts[1]}`;
  return parts[0] ?? "uploads";
}

function toMetaItem(doc: MediaAssetMetaDoc): {
  item: AdminMongoUnusedMediaItem;
  createdMs: number | null;
} | null {
  if (typeof doc.path !== "string") return null;
  const normalized = normalizeAnyManagedMediaPath(doc.path);
  if (!normalized) return null;

  const sizeBytes = typeof doc.size === "number" && Number.isFinite(doc.size) && doc.size > 0
    ? Math.round(doc.size)
    : 0;
  const createdMs = typeof doc.created === "number" && Number.isFinite(doc.created)
    ? doc.created
    : null;

  return {
    createdMs,
    item: {
      path: normalized,
      folder: resolveAssetFolder(normalized, doc.folder),
      contentType: typeof doc.contentType === "string" ? doc.contentType : "application/octet-stream",
      sizeBytes,
      createdAt: createdMs !== null ? new Date(createdMs).toISOString() : null,
    },
  };
}

function buildFolderSummary(
  allItems: readonly AdminMongoUnusedMediaItem[],
  referencedPathSet: ReadonlySet<string>,
  unusedPathSet: ReadonlySet<string>,
): AdminFtpFolderSummary[] {
  const byFolder = new Map<string, AdminFtpFolderSummary>();
  for (const item of allItems) {
    const entry = byFolder.get(item.folder) ?? {
      folder: item.folder,
      totalCount: 0,
      referencedBytes: 0,
      unusedCount: 0,
      unusedBytes: 0,
    };
    entry.totalCount += 1;
    if (referencedPathSet.has(item.path)) {
      entry.referencedBytes += item.sizeBytes;
    } else if (unusedPathSet.has(item.path)) {
      entry.unusedCount += 1;
      entry.unusedBytes += item.sizeBytes;
    }
    byFolder.set(item.folder, entry);
  }
  return Array.from(byFolder.values()).sort(
    (a, b) => b.unusedCount - a.unusedCount || a.folder.localeCompare(b.folder),
  );
}

/** Scans MongoDB `media_assets` metadata and lists images not referenced by any live document. */
export async function auditUnusedMongoMediaAssets(
  db: Db,
  options: MongoMediaCleanupOptions = {},
): Promise<AdminMongoMediaAuditOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const graceMs = options.recentGraceMs ?? DEFAULT_RECENT_GRACE_MS;
  const [referenced, rawDocs] = await Promise.all([
    collectProductionReferencedMediaPaths(db),
    db
      .collection<MediaAssetMetaDoc>(MEDIA_ASSETS_COLLECTION)
      .find({}, { projection: { path: 1, folder: 1, contentType: 1, size: 1, created: 1 } })
      .toArray(),
  ]);

  const allItems: AdminMongoUnusedMediaItem[] = [];
  const unusedAssets: AdminMongoUnusedMediaItem[] = [];
  const referencedPathSet = new Set<string>();
  let referencedCount = 0;
  let referencedTotalBytes = 0;
  let recentProtectedCount = 0;

  for (const raw of rawDocs) {
    const parsed = toMetaItem(raw);
    if (!parsed) continue;
    allItems.push(parsed.item);

    const isReferenced =
      referenced.has(parsed.item.path) || referenced.has(parsed.item.path.toLowerCase());
    if (isReferenced) {
      referencedCount += 1;
      referencedTotalBytes += parsed.item.sizeBytes;
      referencedPathSet.add(parsed.item.path);
      continue;
    }

    if (parsed.createdMs !== null && nowMs - parsed.createdMs < graceMs) {
      recentProtectedCount += 1;
      continue;
    }

    unusedAssets.push(parsed.item);
  }

  unusedAssets.sort((a, b) => a.folder.localeCompare(b.folder) || a.path.localeCompare(b.path));
  const unusedPathSet = new Set(unusedAssets.map((a) => a.path));

  return {
    totalAssets: allItems.length,
    referencedCount,
    referencedTotalBytes,
    recentProtectedCount,
    unusedCount: unusedAssets.length,
    unusedTotalBytes: unusedAssets.reduce((sum, a) => sum + a.sizeBytes, 0),
    folderBreakdown: buildFolderSummary(allItems, referencedPathSet, unusedPathSet),
    unusedAssets,
  };
}

function partitionMongoCleanupDocs(params: {
  docs: readonly MediaAssetMetaDoc[];
  referenced: ReadonlySet<string>;
  nowMs: number;
  graceMs: number;
}) {
  const confirmedPaths: string[] = [];
  let deletedBytes = 0;
  let skippedReferencedCount = 0;
  let skippedRecentCount = 0;

  for (const doc of params.docs) {
    const parsed = toMetaItem(doc);
    if (!parsed) continue;
    const isReferenced =
      params.referenced.has(parsed.item.path) ||
      params.referenced.has(parsed.item.path.toLowerCase());
    if (isReferenced) {
      skippedReferencedCount += 1;
      continue;
    }
    if (parsed.createdMs !== null && params.nowMs - parsed.createdMs < params.graceMs) {
      skippedRecentCount += 1;
      continue;
    }
    confirmedPaths.push(parsed.item.path);
    deletedBytes += parsed.item.sizeBytes;
  }

  return { confirmedPaths, deletedBytes, skippedReferencedCount, skippedRecentCount };
}

/** Deletes confirmed unused `media_assets` documents after re-verifying live references and grace period. */
export async function cleanupUnusedMongoMediaAssets(
  db: Db,
  paths: readonly string[],
  options: MongoMediaCleanupOptions = {},
): Promise<AdminMongoMediaCleanupOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const graceMs = options.recentGraceMs ?? DEFAULT_RECENT_GRACE_MS;
  const referenced = await collectProductionReferencedMediaPaths(db);
  if (referenced.size === 0) {
    throw new Error(
      "Seguridad: no se detectaron referencias de imágenes en producción; limpieza cancelada.",
    );
  }

  const uniquePaths = Array.from(
    new Set(
      paths
        .map((p) => normalizeAnyManagedMediaPath(p))
        .filter((p): p is string => p !== null),
    ),
  );
  if (uniquePaths.length === 0) {
    return { deletedCount: 0, deletedBytes: 0, skippedReferencedCount: 0, skippedRecentCount: 0 };
  }

  const existingDocs = await db
    .collection<MediaAssetMetaDoc>(MEDIA_ASSETS_COLLECTION)
    .find({ path: { $in: uniquePaths } }, { projection: { path: 1, size: 1, created: 1 } })
    .toArray();

  const { confirmedPaths, deletedBytes, skippedReferencedCount, skippedRecentCount } =
    partitionMongoCleanupDocs({ docs: existingDocs, referenced, nowMs, graceMs });

  if (confirmedPaths.length === 0) {
    return { deletedCount: 0, deletedBytes: 0, skippedReferencedCount, skippedRecentCount };
  }

  const deleteRes = await db
    .collection(MEDIA_ASSETS_COLLECTION)
    .deleteMany({ path: { $in: confirmedPaths } });

  return {
    deletedCount: deleteRes.deletedCount ?? 0,
    deletedBytes,
    skippedReferencedCount,
    skippedRecentCount,
  };
}
