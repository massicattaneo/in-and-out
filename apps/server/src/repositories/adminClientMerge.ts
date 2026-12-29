import type {
  AdminClientMergeExecuteOutput,
  AdminClientMergeIdsInput,
  AdminClientMergeImpactCounts,
  AdminClientMergePreviewOutput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { recomputeClientStatsForBatch } from "../jobs/clientStats/batchRecompute.js";
import { loadSharedContext } from "../jobs/clientStats/sharedContext.js";
import { buildUserLookupFilter } from "./adminClientMergeDuplicates.js";
import {
  asIdString,
  buildMergeWarnings,
  extractMergedProfilePreview,
  mergeMultipleClientDocuments,
  normalizeEmailKey,
  toMergeClientCandidate,
} from "./adminClientMergeFields.js";
import {
  consolidateOnlineSessions,
  loadActiveOnlineSessionSummaries,
  previewOnlineSessionConsolidation,
} from "./adminClientMergeSessions.js";

export { findDuplicateClients, searchMergeClients } from "./adminClientMergeDuplicates.js";

export interface ExecuteClientMergeOptions {
  nowMs?: number;
  recomputeStats?: (db: Db, clientId: string, nowMs: number) => Promise<void>;
}

function expandFlexibleIds(ids: readonly string[]): unknown[] {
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

async function loadValidatedMergeGroup(db: Db, input: AdminClientMergeIdsInput) {
  const maintainId = input.maintainId.trim();
  const uniqueMergeIds = [...new Set(input.mergeIds.map((id) => id.trim()).filter(Boolean))];

  if (!maintainId || uniqueMergeIds.length === 0) {
    throw new Error("Debes seleccionar un cliente principal y al menos un duplicado.");
  }
  if (uniqueMergeIds.includes(maintainId)) {
    throw new Error("El cliente principal no puede estar también en la lista de duplicados.");
  }

  const usersCol = db.collection<Record<string, unknown>>("users");
  const maintainDoc = await usersCol.findOne(buildUserLookupFilter(maintainId));
  if (!maintainDoc) throw new Error(`Cliente principal no encontrado: ${maintainId}`);
  if (maintainDoc.deleted === true || maintainDoc.deleted === "true") {
    throw new Error("El cliente principal ya está eliminado y no puede recibir una fusión.");
  }

  const resolvedMaintainId = asIdString(maintainDoc._id);
  const mergeDocs: Record<string, unknown>[] = [];
  const resolvedMergeIds: string[] = [];
  const seenResolved = new Set<string>([resolvedMaintainId]);

  for (const rawMergeId of uniqueMergeIds) {
    const doc = await usersCol.findOne(buildUserLookupFilter(rawMergeId));
    if (!doc) throw new Error(`Cliente duplicado no encontrado: ${rawMergeId}`);
    if (doc.deleted === true || doc.deleted === "true") {
      throw new Error(`El cliente duplicado ${rawMergeId} ya fue eliminado o fusionado.`);
    }
    const resolvedId = asIdString(doc._id);
    if (seenResolved.has(resolvedId)) {
      throw new Error("Los clientes seleccionados deben ser registros distintos.");
    }
    seenResolved.add(resolvedId);
    mergeDocs.push(doc);
    resolvedMergeIds.push(resolvedId);
  }

  return { maintainDoc, mergeDocs, resolvedMaintainId, resolvedMergeIds };
}

async function countImpactRecords(params: {
  db: Db;
  maintainDoc: Record<string, unknown>;
  mergeDocs: readonly Record<string, unknown>[];
  resolvedMergeIds: readonly string[];
  nowMs: number;
}): Promise<AdminClientMergeImpactCounts> {
  const { db, maintainDoc, mergeDocs, resolvedMergeIds, nowMs } = params;
  const idMatch = { $in: expandFlexibleIds(resolvedMergeIds) };
  const [bookings, cash, bonus, orders, communications, reviews, sessionPreview] =
    await Promise.all([
      db.collection("bookings").countDocuments({ clientId: idMatch }),
      db.collection("cash").countDocuments({ clientId: idMatch }),
      db.collection("bonus").countDocuments({ clientId: idMatch }),
      db.collection("orders").countDocuments({ userId: idMatch }),
      db.collection("communications").countDocuments({ clientId: idMatch }),
      db.collection("reviews").countDocuments({ userId: idMatch }),
      previewOnlineSessionConsolidation({ db, maintainDoc, mergeDocs, nowMs }),
    ]);

  return {
    bookings,
    cash,
    bonus,
    orders,
    communications,
    reviews,
    authUsers: sessionPreview.authUsersAffected,
    activeSessionsKept: sessionPreview.activeSessionsKept,
    activeSessionsRevoked: sessionPreview.activeSessionsRevoked,
    totalRecords:
      bookings + cash + bonus + orders + communications + reviews + sessionPreview.authUsersAffected,
  };
}

/** Dry-run preview returning merged profile, exact records to transfer, and session warnings. */
export async function previewClientMerge(
  db: Db,
  input: AdminClientMergeIdsInput,
  options: { nowMs?: number } = {},
): Promise<AdminClientMergePreviewOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const { maintainDoc, mergeDocs, resolvedMergeIds } = await loadValidatedMergeGroup(db, input);

  const [impact, sessionSummaries] = await Promise.all([
    countImpactRecords({ db, maintainDoc, mergeDocs, resolvedMergeIds, nowMs }),
    loadActiveOnlineSessionSummaries(db, [maintainDoc, ...mergeDocs], nowMs),
  ]);

  const maintain = toMergeClientCandidate(
    maintainDoc,
    sessionSummaries.get(asIdString(maintainDoc._id)),
  );
  const merges = mergeDocs.map((doc) =>
    toMergeClientCandidate(doc, sessionSummaries.get(asIdString(doc._id))),
  );
  const mergedFields = mergeMultipleClientDocuments(mergeDocs, maintainDoc, resolvedMergeIds);

  return {
    maintain,
    merges,
    resultingProfile: extractMergedProfilePreview(mergedFields),
    impact,
    warnings: buildMergeWarnings({
      maintain,
      merges,
      authUsersCount: impact.authUsers,
      activeSessionsKept: impact.activeSessionsKept,
      activeSessionsRevoked: impact.activeSessionsRevoked,
    }),
  };
}

async function defaultRecomputeClientStats(db: Db, clientId: string, nowMs: number): Promise<void> {
  const ctx = await loadSharedContext(db);
  await recomputeClientStatsForBatch({ db, ctx, clientIds: [clientId], nowMs, dryRun: false });
}

async function reassignBookingsForMerge(params: {
  db: Db;
  mergeIdMatch: { $in: unknown[] };
  maintainStoredId: unknown;
  secondaryEmails: readonly string[];
  mergedEmail: string;
}): Promise<number> {
  const bookingsCol = params.db.collection("bookings");
  const moved = await bookingsCol.updateMany(
    { clientId: params.mergeIdMatch },
    { $set: { clientId: params.maintainStoredId } },
  );

  if (params.mergedEmail) {
    const emailTargets: unknown[] = ["", null];
    for (const email of params.secondaryEmails) {
      if (email && email !== params.mergedEmail) emailTargets.push(email);
    }
    await bookingsCol.updateMany(
      { clientId: params.maintainStoredId, email: { $in: emailTargets } },
      { $set: { email: params.mergedEmail } },
    );
  }

  return moved.modifiedCount ?? 0;
}

async function reassignBusinessCollections(params: {
  db: Db;
  mergeIdMatch: { $in: unknown[] };
  maintainStoredId: unknown;
  resolvedMaintainId: string;
  secondaryEmails: readonly string[];
  mergedEmail: string;
}) {
  const { db, mergeIdMatch, maintainStoredId, resolvedMaintainId } = params;
  const [bookings, cashRes, bonusRes, ordersRes, commsRes, reviewsRes] = await Promise.all([
    reassignBookingsForMerge({
      db,
      mergeIdMatch,
      maintainStoredId,
      secondaryEmails: params.secondaryEmails,
      mergedEmail: params.mergedEmail,
    }),
    db.collection("cash").updateMany({ clientId: mergeIdMatch }, { $set: { clientId: maintainStoredId } }),
    db.collection("bonus").updateMany({ clientId: mergeIdMatch }, { $set: { clientId: maintainStoredId } }),
    db.collection("orders").updateMany({ userId: mergeIdMatch }, { $set: { userId: maintainStoredId } }),
    db.collection("communications").updateMany({ clientId: mergeIdMatch }, { $set: { clientId: maintainStoredId } }),
    db.collection("reviews").updateMany({ userId: mergeIdMatch }, { $set: { userId: resolvedMaintainId } }),
  ]);

  return {
    bookings,
    cash: cashRes.modifiedCount ?? 0,
    bonus: bonusRes.modifiedCount ?? 0,
    orders: ordersRes.modifiedCount ?? 0,
    communications: commsRes.modifiedCount ?? 0,
    reviews: reviewsRes.modifiedCount ?? 0,
  };
}

async function tryRecomputeClientStats(
  db: Db,
  clientId: string,
  nowMs: number,
  recomputeStats?: (db: Db, clientId: string, nowMs: number) => Promise<void>,
): Promise<boolean> {
  try {
    const recompute = recomputeStats ?? defaultRecomputeClientStats;
    await recompute(db, clientId, nowMs);
    return true;
  } catch {
    return false;
  }
}

async function softDeleteMergedClients(
  db: Db,
  mergeDocs: readonly Record<string, unknown>[],
  resolvedMaintainId: string,
  nowMs: number,
): Promise<void> {
  const usersCol = db.collection("users");
  for (const mergeDoc of mergeDocs) {
    const backupEmail = normalizeEmailKey(mergeDoc.email) || normalizeEmailKey(mergeDoc._email);
    await usersCol.updateOne(
      { _id: mergeDoc._id as ObjectId },
      {
        $set: {
          deleted: true,
          deletedAt: nowMs,
          mergedInto: resolvedMaintainId,
          active: false,
          _email: backupEmail,
          email: "",
          updatedAt: nowMs,
        },
      },
    );
  }
}

/**
 * Merges one or more duplicate clients (`mergeIds`) into `maintainId` across all collections,
 * consolidates Better Auth accounts & active online sessions (keeping only the last-used active
 * session), soft-deletes all absorbed duplicates, and recomputes loyalty stats.
 */
export async function executeClientMerge(
  db: Db,
  input: AdminClientMergeIdsInput,
  options: ExecuteClientMergeOptions = {},
): Promise<AdminClientMergeExecuteOutput> {
  const nowMs = options.nowMs ?? Date.now();
  const { maintainDoc, mergeDocs, resolvedMaintainId, resolvedMergeIds } =
    await loadValidatedMergeGroup(db, input);

  const mergedFields = mergeMultipleClientDocuments(mergeDocs, maintainDoc, resolvedMergeIds);
  const mergedEmail = normalizeEmailKey(mergedFields.email);
  const secondaryEmails = mergeDocs
    .map((d) => normalizeEmailKey(d.email) || normalizeEmailKey(d._email))
    .filter(Boolean);

  await db.collection("users").updateOne(
    { _id: maintainDoc._id as ObjectId },
    {
      $set: { ...mergedFields, updatedAt: nowMs },
      $unset: { deleted: "", deletedAt: "", _email: "", mergedInto: "" },
    },
  );

  const [biz, sessionRes] = await Promise.all([
    reassignBusinessCollections({
      db,
      mergeIdMatch: { $in: expandFlexibleIds(resolvedMergeIds) },
      maintainStoredId: maintainDoc._id,
      resolvedMaintainId,
      secondaryEmails,
      mergedEmail,
    }),
    consolidateOnlineSessions({ db, maintainDoc, mergeDocs, resolvedMaintainId, nowMs }),
  ]);

  await softDeleteMergedClients(db, mergeDocs, resolvedMaintainId, nowMs);
  const statsRecomputed = await tryRecomputeClientStats(
    db,
    resolvedMaintainId,
    nowMs,
    options.recomputeStats,
  );

  const totalRecords =
    biz.bookings +
    biz.cash +
    biz.bonus +
    biz.orders +
    biz.communications +
    biz.reviews +
    sessionRes.authUsersAffected;

  return {
    maintainedId: resolvedMaintainId,
    mergedIds: resolvedMergeIds,
    transferred: {
      ...biz,
      authUsers: sessionRes.authUsersAffected,
      activeSessionsKept: sessionRes.activeSessionsKept,
      activeSessionsRevoked: sessionRes.activeSessionsRevoked,
      totalRecords,
    },
    statsRecomputed,
    resultingProfile: extractMergedProfilePreview(mergedFields),
  };
}
