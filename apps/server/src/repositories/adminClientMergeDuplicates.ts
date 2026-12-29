import type {
  AdminDuplicateClientGroup,
  AdminDuplicateScanMode,
  AdminFindDuplicateClientsOutput,
  AdminMergeClientCandidate,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import {
  asIdString,
  asTrimmedString,
  getClientActivityScore,
  normalizeDuplicateEmailKey,
  normalizeFullNameKey,
  normalizePhoneKey,
  toMergeClientCandidate,
  type ClientOnlineSessionSummary,
} from "./adminClientMergeFields.js";
import { loadActiveOnlineSessionSummaries } from "./adminClientMergeSessions.js";

const ACCENT_EQUIVALENTS: Record<string, string> = {
  a: "[aáàäâ]",
  e: "[eéèëê]",
  i: "[iíìïî]",
  o: "[oóòöô]",
  u: "[uúùüû]",
  n: "[nñ]",
  c: "[cç]",
};

export function buildAccentRegex(word: string): RegExp {
  const folded = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  let pattern = "";
  for (const ch of folded) {
    pattern += ACCENT_EQUIVALENTS[ch] ?? ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(pattern, "i");
}

function appendBucket(
  buckets: Map<string, Record<string, unknown>[]>,
  key: string,
  doc: Record<string, unknown>,
): void {
  if (!key) return;
  const list = buckets.get(key);
  if (list) list.push(doc);
  else buckets.set(key, [doc]);
}

function compareDuplicatePriority(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  sessionByClientId: ReadonlyMap<string, ClientOnlineSessionSummary>,
): number {
  const sessA = sessionByClientId.get(asIdString(a._id));
  const sessB = sessionByClientId.get(asIdString(b._id));
  const lastSessDiff = (sessB?.lastOnlineSessionAt ?? 0) - (sessA?.lastOnlineSessionAt ?? 0);
  if (lastSessDiff !== 0) return lastSessDiff;
  return getClientActivityScore(b) - getClientActivityScore(a);
}

function collectGroupsFromBuckets(params: {
  buckets: ReadonlyMap<string, Record<string, unknown>[]>;
  reason: "email" | "phone" | "name";
  seenSets: Set<string>;
  groups: AdminDuplicateClientGroup[];
  maxGroups: number;
  sessionByClientId: ReadonlyMap<string, ClientOnlineSessionSummary>;
}): void {
  for (const [matchKey, docs] of params.buckets.entries()) {
    if (params.groups.length >= params.maxGroups) return;
    if (docs.length < 2) continue;

    const sorted = [...docs].sort((a, b) =>
      compareDuplicatePriority(a, b, params.sessionByClientId),
    );
    const setKey = sorted
      .map((d) => asIdString(d._id))
      .sort()
      .join(":");
    if (params.seenSets.has(setKey)) continue;
    params.seenSets.add(setKey);

    params.groups.push({
      reason: params.reason,
      matchKey,
      clients: sorted.map((d) =>
        toMergeClientCandidate(d, params.sessionByClientId.get(asIdString(d._id))),
      ),
    });
  }
}

function hasArchivedUnderscoreEmail(doc: Record<string, unknown>): boolean {
  return asTrimmedString(doc._email) !== "";
}

function isDeletedOrInactiveClientDoc(doc: Record<string, unknown>): boolean {
  return doc.deleted === true || doc.deleted === "true" || doc.isSmartInactive === true;
}

export function groupDuplicateClientDocs(
  docs: readonly Record<string, unknown>[],
  maxGroups: number,
  sessionByClientId: ReadonlyMap<string, ClientOnlineSessionSummary> = new Map(),
  mode: AdminDuplicateScanMode = "all",
): AdminDuplicateClientGroup[] {
  const byEmail = new Map<string, Record<string, unknown>[]>();
  const byPhone = new Map<string, Record<string, unknown>[]>();
  const byName = new Map<string, Record<string, unknown>[]>();

  for (const doc of docs) {
    if (isDeletedOrInactiveClientDoc(doc)) continue;
    if (mode === "email_only") {
      if (hasArchivedUnderscoreEmail(doc)) continue;
      appendBucket(byEmail, normalizeDuplicateEmailKey(doc.email), doc);
      continue;
    }

    if (hasArchivedUnderscoreEmail(doc) && !normalizeDuplicateEmailKey(doc.email)) continue;
    appendBucket(byEmail, normalizeDuplicateEmailKey(doc.email), doc);
    appendBucket(byPhone, normalizePhoneKey(doc.tel), doc);
    appendBucket(byName, normalizeFullNameKey(doc.name, doc.surname), doc);
  }

  const seenSets = new Set<string>();
  const groups: AdminDuplicateClientGroup[] = [];
  if (mode === "email_only") {
    collectGroupsFromBuckets({
      buckets: byEmail,
      reason: "email",
      seenSets,
      groups,
      maxGroups,
      sessionByClientId,
    });
    return groups.sort(
      (a, b) => b.clients.length - a.clients.length || a.matchKey.localeCompare(b.matchKey),
    );
  }

  for (const [buckets, reason] of [
    [byEmail, "email"],
    [byPhone, "phone"],
    [byName, "name"],
  ] as const) {
    collectGroupsFromBuckets({ buckets, reason, seenSets, groups, maxGroups, sessionByClientId });
  }
  return groups;
}

export const CLIENT_CANDIDATE_PROJECTION = {
  _id: 1,
  name: 1,
  surname: 1,
  email: 1,
  _email: 1,
  tel: 1,
  active: 1,
  created: 1,
  lastVisited: 1,
  lastActionOnline: 1,
  lastBookOnline: 1,
  lastBoughtOnline: 1,
  notes: 1,
  stats: 1,
};

export function buildUserLookupFilter(rawId: string): Record<string, unknown> {
  const trimmed = rawId.trim();
  if (ObjectId.isValid(trimmed) && trimmed.length === 24) {
    return { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed }] };
  }
  return { _id: trimmed };
}

/** Searches active clients by exact MongoDB ID or accent-insensitive name, surname, phone, or email. */
export async function searchMergeClients(
  db: Db,
  query: string,
  limit = 20,
  nowMs = Date.now(),
): Promise<AdminMergeClientCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cappedLimit = Math.min(Math.max(limit, 1), 50);
  const usersCol = db.collection<Record<string, unknown>>("users");

  if (ObjectId.isValid(trimmed) && trimmed.length === 24) {
    const exact = await usersCol.findOne(
      { ...buildUserLookupFilter(trimmed), deleted: { $nin: [true, "true"] }, isSmartInactive: { $ne: true } },
      { projection: CLIENT_CANDIDATE_PROJECTION },
    );
    if (exact) {
      const sessions = await loadActiveOnlineSessionSummaries(db, [exact], nowMs);
      return [toMergeClientCandidate(exact, sessions.get(asIdString(exact._id)))];
    }
  }

  const words = trimmed.split(/\s+/).filter(Boolean).slice(0, 6);
  const filter: Record<string, unknown> = {
    deleted: { $nin: [true, "true"] },
    isSmartInactive: { $ne: true },
    $and: words.map((word) => {
      const rx = buildAccentRegex(word);
      return { $or: [{ name: rx }, { surname: rx }, { tel: rx }, { email: rx }] };
    }),
  };

  const docs = await usersCol
    .find(filter, { projection: CLIENT_CANDIDATE_PROJECTION })
    .sort({ lastVisited: -1, created: -1 })
    .limit(cappedLimit)
    .toArray();

  const sessions = await loadActiveOnlineSessionSummaries(db, docs, nowMs);
  return docs.map((d) => toMergeClientCandidate(d, sessions.get(asIdString(d._id))));
}

export interface FindDuplicateClientsOptions {
  mode?: AdminDuplicateScanMode;
  maxGroups?: number;
  nowMs?: number;
}

/** Scans active clients to suggest likely duplicate groups, prioritizing active online sessions first. */
export async function findDuplicateClients(
  db: Db,
  options: FindDuplicateClientsOptions = {},
): Promise<AdminFindDuplicateClientsOutput> {
  const mode: AdminDuplicateScanMode = options.mode ?? "all";
  const maxGroups = options.maxGroups ?? (mode === "email_only" ? 200 : 40);
  const nowMs = options.nowMs ?? Date.now();

  const docs = await db
    .collection<Record<string, unknown>>("users")
    .find(
      { deleted: { $nin: [true, "true"] }, isSmartInactive: { $ne: true } },
      { projection: CLIENT_CANDIDATE_PROJECTION },
    )
    .toArray();

  const sessions = await loadActiveOnlineSessionSummaries(db, docs, nowMs);
  const groups = groupDuplicateClientDocs(docs, maxGroups, sessions, mode);
  return { mode, groups, totalGroups: groups.length };
}
