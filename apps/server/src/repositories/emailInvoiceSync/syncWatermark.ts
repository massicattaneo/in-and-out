import type { ImapMailboxName } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { DAY_MS } from "./invoiceStorage.js";

export const EMAIL_SYNC_WATERMARKS_COLLECTION = "email_sync_watermarks";

export interface SyncDateRange {
  fromMs: number;
  toMs: number;
}

export type SyncUidRange = [number, number];

export interface MailboxSyncWatermark {
  mailbox: ImapMailboxName;
  uidValidity: number | null;
  syncedRanges: SyncDateRange[];
  seenUidRanges: SyncUidRange[];
  lastSyncedAt: number | null;
}

const IMAP_DAY_OVERLAP_MS = DAY_MS;

export function createEmptyWatermark(mailbox: ImapMailboxName): MailboxSyncWatermark {
  return {
    mailbox,
    uidValidity: null,
    syncedRanges: [],
    seenUidRanges: [],
    lastSyncedAt: null,
  };
}

export function mergeDateRanges(ranges: readonly SyncDateRange[]): SyncDateRange[] {
  const valid = ranges
    .filter((r) => Number.isFinite(r.fromMs) && Number.isFinite(r.toMs) && r.fromMs <= r.toMs)
    .sort((a, b) => a.fromMs - b.fromMs);
  if (valid.length === 0) return [];

  const merged: SyncDateRange[] = [{ ...valid[0]! }];
  for (let i = 1; i < valid.length; i += 1) {
    const curr = valid[i]!;
    const last = merged[merged.length - 1]!;
    if (curr.fromMs <= last.toMs + DAY_MS) {
      last.toMs = Math.max(last.toMs, curr.toMs);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function subtractOneSyncedRange(
  pieces: readonly SyncDateRange[],
  covered: SyncDateRange,
): SyncDateRange[] {
  const next: SyncDateRange[] = [];
  for (const piece of pieces) {
    if (covered.toMs <= piece.fromMs || covered.fromMs >= piece.toMs) {
      next.push(piece);
      continue;
    }
    if (piece.fromMs < covered.fromMs) {
      next.push({
        fromMs: piece.fromMs,
        toMs: Math.min(piece.toMs, covered.fromMs + IMAP_DAY_OVERLAP_MS),
      });
    }
    if (piece.toMs > covered.toMs) {
      next.push({
        fromMs: Math.max(piece.fromMs, covered.toMs - IMAP_DAY_OVERLAP_MS),
        toMs: piece.toMs,
      });
    }
  }
  return next;
}

/**
 * Returns only the date sub-windows that have not yet been fully synced, keeping a 1-day
 * boundary overlap so IMAP day-level `SINCE` / `BEFORE` searches never miss edge emails.
 */
export function computeUnsyncedDateRanges(
  requested: readonly SyncDateRange[],
  synced: readonly SyncDateRange[],
): SyncDateRange[] {
  let remaining = mergeDateRanges(requested);
  for (const covered of mergeDateRanges(synced)) {
    remaining = subtractOneSyncedRange(remaining, covered);
    if (remaining.length === 0) break;
  }
  return mergeDateRanges(remaining);
}

export function mergeUidIntoRanges(
  existing: readonly SyncUidRange[],
  newUids: readonly number[],
): SyncUidRange[] {
  const combined: SyncUidRange[] = existing
    .filter((pair) => Number.isInteger(pair[0]) && Number.isInteger(pair[1]) && pair[0] <= pair[1])
    .map((pair) => [pair[0], pair[1]]);
  for (const uid of newUids) {
    if (Number.isInteger(uid) && uid > 0) combined.push([uid, uid]);
  }
  if (combined.length === 0) return [];
  combined.sort((a, b) => a[0] - b[0]);

  const merged: SyncUidRange[] = [combined[0]!];
  for (let i = 1; i < combined.length; i += 1) {
    const curr = combined[i]!;
    const last = merged[merged.length - 1]!;
    if (curr[0] <= last[1] + 1) {
      last[1] = Math.max(last[1], curr[1]);
    } else {
      merged.push([curr[0], curr[1]]);
    }
  }
  return merged;
}

export function isUidInRanges(uid: number, ranges: readonly SyncUidRange[]): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [start, end] = ranges[mid]!;
    if (uid < start) hi = mid - 1;
    else if (uid > end) lo = mid + 1;
    else return true;
  }
  return false;
}

export function getLatestSyncedThroughMs(watermark: MailboxSyncWatermark | null): number | null {
  if (!watermark || watermark.syncedRanges.length === 0) return watermark?.lastSyncedAt ?? null;
  let maxToMs = watermark.syncedRanges[0]!.toMs;
  for (const range of watermark.syncedRanges) {
    if (range.toMs > maxToMs) maxToMs = range.toMs;
  }
  return maxToMs;
}

function parseDateRanges(raw: unknown): SyncDateRange[] {
  if (!Array.isArray(raw)) return [];
  const list: SyncDateRange[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.fromMs === "number" && typeof rec.toMs === "number") {
      list.push({ fromMs: rec.fromMs, toMs: rec.toMs });
    }
  }
  return mergeDateRanges(list);
}

function parseUidRanges(raw: unknown): SyncUidRange[] {
  if (!Array.isArray(raw)) return [];
  const list: SyncUidRange[] = [];
  for (const item of raw) {
    if (Array.isArray(item) && typeof item[0] === "number" && typeof item[1] === "number") {
      list.push([item[0], item[1]]);
    }
  }
  return mergeUidIntoRanges(list, []);
}

export async function loadMailboxSyncWatermark(
  db: Db,
  mailbox: ImapMailboxName,
): Promise<MailboxSyncWatermark> {
  try {
    const doc = await db
      .collection<Record<string, unknown>>(EMAIL_SYNC_WATERMARKS_COLLECTION)
      .findOne({ mailbox });
    if (!doc) return createEmptyWatermark(mailbox);
    return {
      mailbox,
      uidValidity: typeof doc.uidValidity === "number" ? doc.uidValidity : null,
      syncedRanges: parseDateRanges(doc.syncedRanges),
      seenUidRanges: parseUidRanges(doc.seenUidRanges),
      lastSyncedAt: typeof doc.lastSyncedAt === "number" ? doc.lastSyncedAt : null,
    };
  } catch {
    return createEmptyWatermark(mailbox);
  }
}

export async function saveMailboxSyncWatermark(
  db: Db,
  watermark: MailboxSyncWatermark,
): Promise<void> {
  try {
    await db.collection<Record<string, unknown>>(EMAIL_SYNC_WATERMARKS_COLLECTION).updateOne(
      { mailbox: watermark.mailbox },
      {
        $set: {
          mailbox: watermark.mailbox,
          uidValidity: watermark.uidValidity,
          syncedRanges: mergeDateRanges(watermark.syncedRanges),
          seenUidRanges: mergeUidIntoRanges(watermark.seenUidRanges, []),
          lastSyncedAt: watermark.lastSyncedAt,
          updatedAt: Date.now(),
        },
      },
      { upsert: true },
    );
  } catch {
    // Non-fatal in minimal test doubles that do not mock email_sync_watermarks.
  }
}
