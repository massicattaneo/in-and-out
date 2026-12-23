import type {
  AdminDesktopSessionItem,
  DesktopActorKind,
  DesktopAdminLevel,
  DesktopSessionStatus,
  DesktopUser,
  ListAdminDesktopSessionsOutput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { DesktopSessionPayload } from "../../auth/desktopSessionToken.js";
import { findDesktopAdminUserById, listDesktopAdminUsers } from "./desktopAccounts.js";

export const DESKTOP_SESSIONS_COLLECTION = "desktop_sessions";
const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

export interface DesktopSessionDoc {
  sid: string;
  userId: string;
  kind: DesktopUser["kind"];
  subject: string;
  adminLevel: DesktopAdminLevel;
  createdAtMs: number;
  expiresAtMs: number;
  revokedAtMs: number | null;
  lastSeenAtMs?: number | null;
  ip?: string | null;
  userAgent?: string | null;
}

function isSessionConsistentWithAccount(params: {
  sessionDoc: DesktopSessionDoc;
  adminUser: DesktopUser;
  session: DesktopSessionPayload;
  nowMs: number;
}): boolean {
  const { sessionDoc, adminUser, session, nowMs } = params;
  if (sessionDoc.revokedAtMs !== null) return false;
  if (sessionDoc.expiresAtMs < nowMs) return false;
  if (sessionDoc.subject !== session.subject || sessionDoc.userId !== session.userId) {
    return false;
  }
  return adminUser.kind === session.kind && adminUser.adminLevel === session.adminLevel;
}

function touchDesktopSessionLastSeen(
  db: Db,
  sessionDoc: DesktopSessionDoc,
  sid: string,
  nowMs: number,
): void {
  const prevSeen = typeof sessionDoc.lastSeenAtMs === "number" ? sessionDoc.lastSeenAtMs : 0;
  if (nowMs - prevSeen < LAST_SEEN_THROTTLE_MS) return;

  const col = db.collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION);
  if (typeof col.updateOne !== "function") return;

  void col.updateOne({ sid, revokedAtMs: null }, { $set: { lastSeenAtMs: nowMs } }).catch(() => {});
}

/** Validates both the server-side session (`desktop_sessions`) and the live desktop account identity. */
export async function resolveActiveDesktopSessionUser(
  db: Db,
  session: DesktopSessionPayload,
  options: { webmasterEmail?: string; nowMs?: number } = {},
): Promise<DesktopUser | null> {
  const nowMs = options.nowMs ?? Date.now();
  const [sessionDoc, adminUser] = await Promise.all([
    db.collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION).findOne({ sid: session.sid }),
    findDesktopAdminUserById(db, session.userId, options.webmasterEmail),
  ]);

  if (!sessionDoc || !adminUser) return null;
  if (!isSessionConsistentWithAccount({ sessionDoc, adminUser, session, nowMs })) {
    return null;
  }

  // Best-effort throttled lastSeenAtMs update for admin session monitoring.
  touchDesktopSessionLastSeen(db, sessionDoc, session.sid, nowMs);
  return adminUser;
}

/** Revokes a desktop session by its unique session ID (`sid`). */
export async function revokeDesktopSession(db: Db, sid: string, nowMs = Date.now()): Promise<void> {
  const trimmed = sid.trim();
  if (!trimmed) return;
  await db
    .collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION)
    .updateOne({ sid: trimmed }, { $set: { revokedAtMs: nowMs } });
}

/** Revokes active desktop sessions matching optional userId/kind filters (optionally keeping current session). */
export async function revokeDesktopSessionsBulk(
  db: Db,
  options: {
    userId?: string;
    kind?: DesktopActorKind;
    exceptSid?: string | null;
    nowMs?: number;
  } = {},
): Promise<number> {
  const nowMs = options.nowMs ?? Date.now();
  const filter: Record<string, unknown> = {
    revokedAtMs: null,
    expiresAtMs: { $gte: nowMs },
  };
  if (options.userId) {
    filter.userId = options.userId.trim();
  }
  if (options.kind) {
    filter.kind = options.kind;
  }
  if (options.exceptSid) {
    filter.sid = { $ne: options.exceptSid };
  }
  const res = await db
    .collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION)
    .updateMany(filter, { $set: { revokedAtMs: nowMs } });
  return res.modifiedCount;
}

function resolveSessionStatus(doc: DesktopSessionDoc, nowMs: number): DesktopSessionStatus {
  if (doc.revokedAtMs !== null && doc.revokedAtMs !== undefined) return "revoked";
  if (doc.expiresAtMs < nowMs) return "expired";
  return "active";
}

function buildDesktopSessionFilter(
  statusFilter: "active" | "all",
  nowMs: number,
  kind?: DesktopActorKind,
): Record<string, unknown> {
  const queryFilter: Record<string, unknown> = {};
  if (statusFilter === "active") {
    queryFilter.revokedAtMs = null;
    queryFilter.expiresAtMs = { $gte: nowMs };
  }
  if (kind) {
    queryFilter.kind = kind;
  }
  return queryFilter;
}

function countActiveSessionsByKind(
  activeDocs: Pick<DesktopSessionDoc, "kind">[],
): ListAdminDesktopSessionsOutput["counts"] {
  const counts = {
    activeTotal: activeDocs.length,
    activeAdmin: 0,
    activeCenter: 0,
    activeWorker: 0,
  };
  for (const doc of activeDocs) {
    if (doc.kind === "admin") counts.activeAdmin += 1;
    else if (doc.kind === "center") counts.activeCenter += 1;
    else if (doc.kind === "worker") counts.activeWorker += 1;
  }
  return counts;
}

function normalizeOptionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function toAdminDesktopSessionItem(params: {
  doc: DesktopSessionDoc;
  userName: string;
  nowMs: number;
  currentSid?: string | null;
}): AdminDesktopSessionItem {
  const { doc, userName, nowMs, currentSid } = params;
  return {
    sid: doc.sid,
    userId: doc.userId,
    userName,
    kind: doc.kind,
    status: resolveSessionStatus(doc, nowMs),
    isCurrent: Boolean(currentSid && doc.sid === currentSid),
    createdAtMs: doc.createdAtMs,
    expiresAtMs: doc.expiresAtMs,
    revokedAtMs: doc.revokedAtMs ?? null,
    lastSeenAtMs: typeof doc.lastSeenAtMs === "number" ? doc.lastSeenAtMs : null,
    ip: normalizeOptionalText(doc.ip),
    userAgent: normalizeOptionalText(doc.userAgent),
  };
}

function compareAdminDesktopSessions(
  a: AdminDesktopSessionItem,
  b: AdminDesktopSessionItem,
): number {
  // Active sessions first, then most recently seen/created
  if (a.status === "active" && b.status !== "active") return -1;
  if (a.status !== "active" && b.status === "active") return 1;
  const aActivity = a.lastSeenAtMs ?? a.createdAtMs;
  const bActivity = b.lastSeenAtMs ?? b.createdAtMs;
  return bActivity - aActivity;
}

/** Lists desktop sessions (admin, centers, workers) with live counts and actor display names. */
export async function listDesktopSessions(
  db: Db,
  options: {
    currentSid?: string | null;
    status?: "active" | "all";
    kind?: DesktopActorKind;
    webmasterEmail?: string;
    nowMs?: number;
    limit?: number;
  } = {},
): Promise<ListAdminDesktopSessionsOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const statusFilter = options.status ?? "active";
  const limit = Math.max(1, Math.min(500, options.limit ?? 200));
  const sessionsCol = db.collection<DesktopSessionDoc>(DESKTOP_SESSIONS_COLLECTION);
  const queryFilter = buildDesktopSessionFilter(statusFilter, nowMs, options.kind);

  const [rawSessions, activeDocs, accounts] = await Promise.all([
    sessionsCol.find(queryFilter).sort({ createdAtMs: -1 }).limit(limit).toArray(),
    sessionsCol
      .find({ revokedAtMs: null, expiresAtMs: { $gte: nowMs } }, { projection: { kind: 1 } })
      .toArray(),
    listDesktopAdminUsers(db, options.webmasterEmail).catch(() => [] as DesktopUser[]),
  ]);

  const nameByUserId = new Map(accounts.map((acc) => [acc.id, acc.name]));
  const counts = countActiveSessionsByKind(activeDocs);
  const sessions = rawSessions
    .map((doc) =>
      toAdminDesktopSessionItem({
        doc,
        userName: nameByUserId.get(doc.userId) ?? doc.userId,
        nowMs,
        currentSid: options.currentSid,
      }),
    )
    .sort(compareAdminDesktopSessions);

  return { sessions, counts };
}
