import type {
  AdminMergeClientCandidate,
  AdminMergedClientProfile,
} from "@in-and-out/domain";
import { ObjectId } from "mongodb";

export interface ClientOnlineSessionSummary {
  activeOnlineSessionsCount: number;
  lastOnlineSessionAt: number | null;
}

const MAX_ACTIVITY_KEYS = new Set([
  "lastVisited",
  "lastActionOnline",
  "lastBookOnline",
  "lastBoughtOnline",
]);

const OMITTED_MERGE_KEYS = new Set([
  "_id",
  "deleted",
  "deletedAt",
  "_email",
  "mergedInto",
  "stats",
  "mergedFromIds",
]);

export function asIdString(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  if (raw instanceof ObjectId) return raw.toHexString();
  if (typeof raw === "object" && "toString" in raw && typeof raw.toString === "function") {
    const str = raw.toString();
    return str === "[object Object]" ? "" : str.trim();
  }
  return "";
}

export function asTrimmedString(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

export function asPositiveNumber(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : null;
}

const VALID_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PLACEHOLDER_EMAILS = new Set([
  "no@no.com",
  "no@no.es",
  "sin@email.com",
  "sin@correo.com",
  "none@none.com",
  "a@a.com",
  "test@test.com",
]);

const PLACEHOLDER_NAME_WORDS = new Set(["-", ".", "x", "xx", "xxx", "n/a", "na", "sin", "cliente"]);

export function isValidEmailAddress(raw: unknown): boolean {
  const normalized = asTrimmedString(raw).toLowerCase();
  if (!normalized || PLACEHOLDER_EMAILS.has(normalized)) return false;
  return VALID_EMAIL_REGEX.test(normalized);
}

export function normalizeEmailKey(raw: unknown): string {
  return asTrimmedString(raw).toLowerCase();
}

/** Returns a normalized email only when it is a real email address (ignoring "-", ".", etc.). */
export function normalizeDuplicateEmailKey(raw: unknown): string {
  const normalized = normalizeEmailKey(raw);
  return isValidEmailAddress(normalized) ? normalized : "";
}

export function normalizePhoneKey(raw: unknown): string {
  const digits = asTrimmedString(raw).replace(/\D/g, "");
  if (digits.length < 7) return "";
  const normalized = digits.startsWith("34") && digits.length === 11 ? digits.slice(2) : digits;
  if (/^(\d)\1{6,}$/.test(normalized)) return "";
  if (/^[6789]0{7,}$/.test(normalized)) return "";
  if (normalized === "1234567" || normalized === "12345678" || normalized === "123456789") {
    return "";
  }
  return normalized;
}

export function normalizeFullNameKey(name: unknown, surname: unknown): string {
  const fold = (value: unknown) =>
    asTrimmedString(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const n = fold(name);
  const s = fold(surname);
  if (!n || !s) return "";
  if (PLACEHOLDER_NAME_WORDS.has(n) || PLACEHOLDER_NAME_WORDS.has(s)) return "";
  if (!/[a-z]{2,}/.test(n) || !/[a-z]{2,}/.test(s)) return "";
  return `${n} ${s}`;
}

export function getClientActivityScore(doc: Record<string, unknown>): number {
  return Math.max(
    asPositiveNumber(doc.lastVisited) ?? 0,
    asPositiveNumber(doc.lastActionOnline) ?? 0,
    asPositiveNumber(doc.lastBookOnline) ?? 0,
    asPositiveNumber(doc.lastBoughtOnline) ?? 0,
    asPositiveNumber(doc.created) ?? 0,
  );
}

function extractVisitsCount(statsRaw: unknown): number {
  if (!statsRaw || typeof statsRaw !== "object") return 0;
  const stats = statsRaw as Record<string, unknown>;
  const raw = stats.totalVisits ?? stats.visits;
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 0;
}

export function toMergeClientCandidate(
  doc: Record<string, unknown>,
  sessionSummary?: ClientOnlineSessionSummary,
): AdminMergeClientCandidate {
  return {
    id: asIdString(doc._id),
    name: asTrimmedString(doc.name),
    surname: asTrimmedString(doc.surname),
    email: normalizeEmailKey(doc.email) || normalizeEmailKey(doc._email),
    tel: asTrimmedString(doc.tel),
    active: Boolean(doc.active),
    created: asPositiveNumber(doc.created),
    lastVisited: asPositiveNumber(doc.lastVisited),
    notes: asTrimmedString(doc.notes),
    visitsCount: extractVisitsCount(doc.stats),
    activeOnlineSessionsCount: sessionSummary?.activeOnlineSessionsCount ?? 0,
    lastOnlineSessionAt: sessionSummary?.lastOnlineSessionAt ?? null,
  };
}

function mergeNotificationsList(sources: readonly unknown[]): Record<string, unknown> | undefined {
  const result: Record<string, unknown> = {};
  for (const source of sources) {
    if (!source || typeof source !== "object" || Array.isArray(source)) continue;
    for (const [k, v] of Object.entries(source as Record<string, unknown>)) {
      if (v !== undefined && v !== null) result[k] = v;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function mergeNotesList(sources: readonly unknown[]): string {
  const parts: string[] = [];
  for (const raw of sources) {
    const trimmed = asTrimmedString(raw);
    if (trimmed && !parts.includes(trimmed)) parts.push(trimmed);
  }
  return parts.join("\n");
}

function collectMergedFromIds(
  maintainDoc: Record<string, unknown>,
  mergeDocs: readonly Record<string, unknown>[],
  explicitMergeIds: readonly string[],
): string[] {
  const set = new Set<string>();
  for (const doc of [maintainDoc, ...mergeDocs]) {
    if (!Array.isArray(doc.mergedFromIds)) continue;
    for (const item of doc.mergedFromIds) {
      const id = asIdString(item);
      if (id) set.add(id);
    }
  }
  for (const id of explicitMergeIds) {
    if (id) set.add(id);
  }
  return [...set];
}

function mergeNumericBound(prevRaw: unknown, nextRaw: unknown, mode: "min" | "max"): number | null {
  const next = asPositiveNumber(nextRaw);
  if (next === null) return asPositiveNumber(prevRaw);
  const prev = asPositiveNumber(prevRaw);
  if (prev === null) return next;
  return mode === "min" ? Math.min(prev, next) : Math.max(prev, next);
}

function applySingleField(merged: Record<string, unknown>, key: string, value: unknown): void {
  if (OMITTED_MERGE_KEYS.has(key) || key === "notes" || key === "notifications") return;
  if (value === undefined || value === null || value === "") return;

  if (key === "created") {
    const bound = mergeNumericBound(merged.created, value, "min");
    if (bound !== null) merged.created = bound;
    return;
  }

  if (MAX_ACTIVITY_KEYS.has(key)) {
    const bound = mergeNumericBound(merged[key], value, "max");
    if (bound !== null) merged[key] = bound;
    return;
  }

  merged[key] = value;
}

function resolveFirstEmail(docsInPriorityOrder: readonly Record<string, unknown>[]): string {
  for (const doc of docsInPriorityOrder) {
    const valid = normalizeDuplicateEmailKey(doc.email);
    if (valid) return valid;
  }
  for (const doc of docsInPriorityOrder) {
    const validBackup = normalizeDuplicateEmailKey(doc._email);
    if (validBackup) return validBackup;
  }
  return "";
}

function resolveFirstPrivacy(
  docsInPriorityOrder: readonly Record<string, unknown>[],
): boolean | undefined {
  for (const doc of docsInPriorityOrder) {
    if (typeof doc.privacy === "boolean") return doc.privacy;
  }
  return undefined;
}

/**
 * Pure deterministic N -> 1 merge of multiple duplicate `users` docs into `clientToMaintain`:
 * - Duplicates are applied oldest-to-newest, then `clientToMaintain` last so primary always wins.
 * - `notes` preserves primary first, appending deduplicated duplicate notes.
 * - `created` keeps earliest timestamp; `last*` timestamps keep latest across all docs.
 */
export function mergeMultipleClientDocuments(
  clientsToMerge: readonly Record<string, unknown>[],
  clientToMaintain: Record<string, unknown>,
  explicitMergeIds?: readonly string[],
): Record<string, unknown> {
  const orderedMerges = [...clientsToMerge].sort(
    (a, b) => getClientActivityScore(a) - getClientActivityScore(b),
  );
  const merged: Record<string, unknown> = {};

  for (const source of [...orderedMerges, clientToMaintain]) {
    for (const [key, value] of Object.entries(source)) {
      applySingleField(merged, key, value);
    }
  }

  const priorityOrder = [clientToMaintain, ...[...orderedMerges].reverse()];
  const combinedNotes = mergeNotesList(priorityOrder.map((d) => d.notes));
  if (combinedNotes) merged.notes = combinedNotes;

  const combinedNotifications = mergeNotificationsList(
    [...orderedMerges, clientToMaintain].map((d) => d.notifications),
  );
  if (combinedNotifications) merged.notifications = combinedNotifications;

  merged.email = resolveFirstEmail(priorityOrder);
  merged.active = priorityOrder.some((d) => Boolean(d.active));

  const privacy = resolveFirstPrivacy(priorityOrder);
  if (privacy !== undefined) merged.privacy = privacy;

  const mergeIds = explicitMergeIds ?? clientsToMerge.map((d) => asIdString(d._id)).filter(Boolean);
  const mergedFromIds = collectMergedFromIds(clientToMaintain, clientsToMerge, mergeIds);
  if (mergedFromIds.length > 0) merged.mergedFromIds = mergedFromIds;

  return merged;
}

/** Convenience wrapper for merging a single duplicate document into `clientToMaintain`. */
export function mergeClientDocuments(
  clientToMerge: Record<string, unknown>,
  clientToMaintain: Record<string, unknown>,
  mergeIdString = asIdString(clientToMerge._id),
): Record<string, unknown> {
  return mergeMultipleClientDocuments([clientToMerge], clientToMaintain, [mergeIdString]);
}

export function extractMergedProfilePreview(
  mergedDoc: Record<string, unknown>,
): AdminMergedClientProfile {
  return {
    name: asTrimmedString(mergedDoc.name),
    surname: asTrimmedString(mergedDoc.surname),
    email: normalizeEmailKey(mergedDoc.email),
    tel: asTrimmedString(mergedDoc.tel),
    notes: asTrimmedString(mergedDoc.notes),
    active: Boolean(mergedDoc.active),
    created: asPositiveNumber(mergedDoc.created),
    lastVisited: asPositiveNumber(mergedDoc.lastVisited),
  };
}

export function buildMergeWarnings(params: {
  maintain: AdminMergeClientCandidate;
  merges: readonly AdminMergeClientCandidate[];
  authUsersCount: number;
  activeSessionsKept: number;
  activeSessionsRevoked: number;
}): string[] {
  const warnings: string[] = [];
  const mainEmail = normalizeDuplicateEmailKey(params.maintain.email);
  const otherEmails = new Set(
    params.merges
      .map((m) => normalizeDuplicateEmailKey(m.email))
      .filter((e) => Boolean(e) && e !== mainEmail),
  );
  if (mainEmail && otherEmails.size > 0) {
    warnings.push(
      `Correos distintos detectados (${[...otherEmails].join(", ")}): se conservará ${mainEmail}.`,
    );
  }

  const mainPhone = normalizePhoneKey(params.maintain.tel);
  const otherPhones = new Set(
    params.merges
      .map((m) => ({ raw: m.tel, key: normalizePhoneKey(m.tel) }))
      .filter((p) => Boolean(p.key) && p.key !== mainPhone)
      .map((p) => p.raw),
  );
  if (mainPhone && otherPhones.size > 0) {
    warnings.push(
      `Teléfonos distintos detectados (${[...otherPhones].join(", ")}): se conservará ${params.maintain.tel}.`,
    );
  }

  if (params.activeSessionsRevoked > 0) {
    warnings.push(
      `Hay ${params.activeSessionsKept + params.activeSessionsRevoked} sesiones online activas: se mantendrá solo la última utilizada y se cerrarán las otras ${params.activeSessionsRevoked}.`,
    );
  } else if (params.authUsersCount > 0) {
    warnings.push(
      `Se consolidarán ${params.authUsersCount} cuenta(s) web vinculada(s) bajo el cliente principal.`,
    );
  }

  return warnings;
}
