import { ObjectId, type Db } from "mongodb";
import {
  asIdString,
  normalizeEmailKey,
  type ClientOnlineSessionSummary,
} from "./adminClientMergeFields.js";

function toEpochMs(raw: unknown): number {
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function getSessionLastUsedMs(session: Record<string, unknown>): number {
  return Math.max(toEpochMs(session.updatedAt), toEpochMs(session.createdAt));
}

function getSessionExpiresMs(session: Record<string, unknown>): number {
  return toEpochMs(session.expiresAt);
}

function expandIdVariants(ids: readonly string[]): unknown[] {
  const out: unknown[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (ObjectId.isValid(trimmed) && trimmed.length === 24) {
      out.push(new ObjectId(trimmed));
    }
  }
  return out;
}

function isActiveSession(session: Record<string, unknown>, nowMs: number): boolean {
  return getSessionExpiresMs(session) > nowMs;
}

function compareSessionsMostRecentFirst(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): number {
  const usedDiff = getSessionLastUsedMs(b) - getSessionLastUsedMs(a);
  if (usedDiff !== 0) return usedDiff;
  return getSessionExpiresMs(b) - getSessionExpiresMs(a);
}

function indexLegacyDocsByEmail(legacyDocs: readonly Record<string, unknown>[]) {
  const legacyIdsByEmail = new Map<string, string[]>();
  const legacyIdSet = new Set<string>();
  for (const doc of legacyDocs) {
    const id = asIdString(doc._id);
    if (!id) continue;
    legacyIdSet.add(id);
    const email = normalizeEmailKey(doc.email) || normalizeEmailKey(doc._email);
    if (!email) continue;
    const bucket = legacyIdsByEmail.get(email) ?? [];
    bucket.push(id);
    legacyIdsByEmail.set(email, bucket);
  }
  return { legacyIdsByEmail, legacyIdSet };
}

function mapAuthUsersToLegacyIds(
  authUsers: readonly Record<string, unknown>[],
  legacyDocs: readonly Record<string, unknown>[],
): Map<string, string[]> {
  const { legacyIdsByEmail, legacyIdSet } = indexLegacyDocsByEmail(legacyDocs);
  const authUserToLegacyIds = new Map<string, string[]>();

  for (const authUser of authUsers) {
    const authId = asIdString(authUser._id);
    if (!authId) continue;
    const linkedLegacy = asIdString(authUser.legacyUserId);
    if (linkedLegacy && legacyIdSet.has(linkedLegacy)) {
      authUserToLegacyIds.set(authId, [linkedLegacy]);
      continue;
    }
    const byMail = legacyIdsByEmail.get(normalizeEmailKey(authUser.email)) ?? [];
    if (byMail.length > 0) authUserToLegacyIds.set(authId, [...new Set(byMail)]);
  }
  return authUserToLegacyIds;
}

/**
 * Loads active online Better Auth session counts and most-recent-use timestamps mapped to
 * legacy `users._id` hex strings.
 */
export async function loadActiveOnlineSessionSummaries(
  db: Db,
  legacyDocs: readonly Record<string, unknown>[],
  nowMs: number,
): Promise<Map<string, ClientOnlineSessionSummary>> {
  const summaries = new Map<string, ClientOnlineSessionSummary>();
  if (legacyDocs.length === 0) return summaries;

  const activeSessions = await db
    .collection<Record<string, unknown>>("session")
    .find(
      { expiresAt: { $gt: new Date(nowMs) } },
      { projection: { _id: 1, userId: 1, updatedAt: 1, createdAt: 1, expiresAt: 1 } },
    )
    .toArray();

  const validActive = activeSessions.filter((s) => isActiveSession(s, nowMs));
  if (validActive.length === 0) return summaries;

  const authUserIds = validActive.map((s) => asIdString(s.userId)).filter(Boolean);
  const authUsers = await db
    .collection<Record<string, unknown>>("user")
    .find(
      { _id: { $in: expandIdVariants(authUserIds) as ObjectId[] } },
      { projection: { _id: 1, legacyUserId: 1, email: 1 } },
    )
    .toArray();

  const authUserToLegacyIds = mapAuthUsersToLegacyIds(authUsers, legacyDocs);
  for (const sess of validActive) {
    const usedAt = getSessionLastUsedMs(sess) || nowMs;
    for (const legacyId of authUserToLegacyIds.get(asIdString(sess.userId)) ?? []) {
      const prev = summaries.get(legacyId);
      summaries.set(legacyId, {
        activeOnlineSessionsCount: (prev?.activeOnlineSessionsCount ?? 0) + 1,
        lastOnlineSessionAt: Math.max(prev?.lastOnlineSessionAt ?? 0, usedAt),
      });
    }
  }
  return summaries;
}

interface InvolvedAuthState {
  authUsers: Record<string, unknown>[];
  activeSessions: Record<string, unknown>[];
  winningAuthUser: Record<string, unknown> | null;
  winningSession: Record<string, unknown> | null;
}

async function loadInvolvedAuthState(params: {
  db: Db;
  maintainId: string;
  allLegacyDocs: readonly Record<string, unknown>[];
  nowMs: number;
}): Promise<InvolvedAuthState> {
  const allLegacyIds = params.allLegacyDocs.map((d) => asIdString(d._id)).filter(Boolean);
  const allEmails = [
    ...new Set(
      params.allLegacyDocs
        .flatMap((d) => [normalizeEmailKey(d.email), normalizeEmailKey(d._email)])
        .filter(Boolean),
    ),
  ];

  const userOrClauses: Record<string, unknown>[] = [
    { legacyUserId: { $in: expandIdVariants(allLegacyIds) } },
  ];
  if (allEmails.length > 0) {
    userOrClauses.push({ email: { $in: allEmails } });
  }

  const authUsers = await params.db
    .collection<Record<string, unknown>>("user")
    .find({ $or: userOrClauses })
    .toArray();

  if (authUsers.length === 0) {
    return { authUsers: [], activeSessions: [], winningAuthUser: null, winningSession: null };
  }

  const authUserIdVariants = expandIdVariants(authUsers.map((u) => asIdString(u._id)));
  const rawSessions = await params.db
    .collection<Record<string, unknown>>("session")
    .find({ userId: { $in: authUserIdVariants } })
    .toArray();

  const activeSessions = rawSessions
    .filter((s) => isActiveSession(s, params.nowMs))
    .sort(compareSessionsMostRecentFirst);

  const winningSession = activeSessions[0] ?? null;
  const winningSessionUserId = winningSession ? asIdString(winningSession.userId) : "";

  const winningAuthUser =
    (winningSessionUserId
      ? authUsers.find((u) => asIdString(u._id) === winningSessionUserId)
      : undefined) ??
    authUsers.find((u) => asIdString(u.legacyUserId) === params.maintainId) ??
    [...authUsers].sort((a, b) => toEpochMs(b.updatedAt) - toEpochMs(a.updatedAt))[0] ??
    null;

  return { authUsers, activeSessions, winningAuthUser, winningSession };
}

export interface OnlineSessionConsolidationSummary {
  authUsersAffected: number;
  activeSessionsKept: number;
  activeSessionsRevoked: number;
}

/** Previews how many Better Auth accounts & active sessions will be kept vs revoked on merge. */
export async function previewOnlineSessionConsolidation(params: {
  db: Db;
  maintainDoc: Record<string, unknown>;
  mergeDocs: readonly Record<string, unknown>[];
  nowMs: number;
}): Promise<OnlineSessionConsolidationSummary> {
  const maintainId = asIdString(params.maintainDoc._id);
  const state = await loadInvolvedAuthState({
    db: params.db,
    maintainId,
    allLegacyDocs: [params.maintainDoc, ...params.mergeDocs],
    nowMs: params.nowMs,
  });

  const activeSessionsKept = state.winningSession ? 1 : 0;
  const activeSessionsRevoked = Math.max(0, state.activeSessions.length - activeSessionsKept);
  const authUsersAffected = state.authUsers.filter(
    (u) => asIdString(u.legacyUserId) !== maintainId,
  ).length;

  return { authUsersAffected, activeSessionsKept, activeSessionsRevoked };
}

async function transferAccountsToWinningUser(
  db: Db,
  absorbedUserIds: readonly string[],
  winningUserId: unknown,
): Promise<void> {
  if (absorbedUserIds.length === 0) return;
  const accountsCol = db.collection<Record<string, unknown>>("account");
  const winningIdStr = asIdString(winningUserId);
  const existingWinningAccounts = await accountsCol
    .find({ userId: { $in: expandIdVariants([winningIdStr]) } })
    .toArray();
  const existingProviders = new Set(
    existingWinningAccounts.map((a) => String(a.providerId ?? "")).filter(Boolean),
  );

  const absorbedAccounts = await accountsCol
    .find({ userId: { $in: expandIdVariants(absorbedUserIds) } })
    .toArray();

  for (const acc of absorbedAccounts) {
    const provider = String(acc.providerId ?? "");
    if (provider && existingProviders.has(provider)) {
      await accountsCol.deleteOne({ _id: acc._id as ObjectId });
      continue;
    }
    if (provider) existingProviders.add(provider);
    await accountsCol.updateOne({ _id: acc._id as ObjectId }, { $set: { userId: winningUserId } });
  }
}

/**
 * Consolidates Better Auth `user`, `account`, and `session` records across all merged clients:
 * - Keeps ONLY the single most recently used active online session (so the active user stays signed in)
 * - Revokes all older active sessions across the merged identities
 * - Consolidates login `account` providers onto the winning `user` and links `legacyUserId` to `maintainId`
 */
export async function consolidateOnlineSessions(params: {
  db: Db;
  maintainDoc: Record<string, unknown>;
  mergeDocs: readonly Record<string, unknown>[];
  resolvedMaintainId: string;
  nowMs: number;
}): Promise<OnlineSessionConsolidationSummary> {
  const state = await loadInvolvedAuthState({
    db: params.db,
    maintainId: params.resolvedMaintainId,
    allLegacyDocs: [params.maintainDoc, ...params.mergeDocs],
    nowMs: params.nowMs,
  });

  if (!state.winningAuthUser) {
    return { authUsersAffected: 0, activeSessionsKept: 0, activeSessionsRevoked: 0 };
  }

  const winningUserId = state.winningAuthUser._id;
  const winningUserIdStr = asIdString(winningUserId);
  const winningSessionId = state.winningSession?._id;
  const absorbedUsers = state.authUsers.filter((u) => asIdString(u._id) !== winningUserIdStr);
  const absorbedUserIds = absorbedUsers.map((u) => asIdString(u._id)).filter(Boolean);

  // Revoke all other active sessions (and any sessions owned by absorbed auth users), keeping ONLY the last used session.
  const sessionsCol = params.db.collection<Record<string, unknown>>("session");
  for (const session of state.activeSessions) {
    if (winningSessionId && asIdString(session._id) === asIdString(winningSessionId)) continue;
    await sessionsCol.deleteOne({ _id: session._id as ObjectId });
  }

  if (absorbedUserIds.length > 0) {
    const deleteFilter: Record<string, unknown> = {
      userId: { $in: expandIdVariants(absorbedUserIds) },
    };
    if (winningSessionId) deleteFilter._id = { $ne: winningSessionId };
    await sessionsCol.deleteMany(deleteFilter);
    await transferAccountsToWinningUser(params.db, absorbedUserIds, winningUserId);
    await params.db
      .collection("user")
      .deleteMany({ _id: { $in: absorbedUsers.map((u) => u._id) as ObjectId[] } });
  }

  const winningWasAlreadyLinked =
    asIdString(state.winningAuthUser.legacyUserId) === params.resolvedMaintainId;
  await params.db.collection("user").updateOne(
    { _id: winningUserId as ObjectId },
    { $set: { legacyUserId: params.resolvedMaintainId, updatedAt: new Date(params.nowMs) } },
  );

  const activeSessionsKept = state.winningSession ? 1 : 0;
  const activeSessionsRevoked = Math.max(0, state.activeSessions.length - activeSessionsKept);
  const authUsersAffected = absorbedUsers.length + (winningWasAlreadyLinked ? 0 : 1);

  return { authUsersAffected, activeSessionsKept, activeSessionsRevoked };
}
