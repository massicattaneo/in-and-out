import {
  adminDeduplicateSuppliersResponseSchema,
  adminMergeSuppliersResponseSchema,
  apiError,
  findDuplicateSupplierClusters,
  stripCardTransactionReference,
  type AdminDeduplicateSuppliersResponse,
  type AdminMergeSuppliersInput,
  type AdminMergeSuppliersResponse,
  type AdminSupplier,
  type ApiError,
  type SupplierContactSource,
  type SupplierManualLockableField,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  INVOICE_REQUESTS_COLLECTION,
  mergeUniqueAliases,
  normalizeSupplierDoc,
  resolvePreferredChannel,
  SUPPLIERS_COLLECTION,
} from "./supplierStorage.js";

function combineDistinctNotes(
  primaryNotes: string | null,
  sources: readonly AdminSupplier[],
): string | null {
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const raw of [primaryNotes, ...sources.map((s) => s.notes)]) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(trimmed);
  }
  return parts.length > 0 ? parts.join("\n").slice(0, 500) : null;
}

function firstNonNull<T>(primary: T | null, sources: readonly AdminSupplier[], pick: (s: AdminSupplier) => T | null): T | null {
  if (primary !== null) return primary;
  for (const source of sources) {
    const value = pick(source);
    if (value !== null) return value;
  }
  return null;
}

function resolveMergedContactSource(
  primary: AdminSupplier,
  sources: readonly AdminSupplier[],
): SupplierContactSource {
  if (primary.contactSource === "manual" || sources.some((s) => s.contactSource === "manual")) {
    return "manual";
  }
  if (
    primary.contactSource === "invoice_ai" ||
    sources.some((s) => s.contactSource === "invoice_ai")
  ) {
    return "invoice_ai";
  }
  return "email_header";
}

function buildMergedSupplierPatch(params: {
  primary: AdminSupplier;
  sources: readonly AdminSupplier[];
  nextSupplierKey: string;
  now: number;
}): Record<string, unknown> {
  const { primary, sources, nextSupplierKey, now } = params;
  const nif = firstNonNull(primary.nif, sources, (s) => s.nif);
  const billingEmail = firstNonNull(primary.billingEmail, sources, (s) => s.billingEmail);
  const phone = firstNonNull(primary.phone, sources, (s) => s.phone);
  const whatsapp = firstNonNull(primary.whatsapp, sources, (s) => s.whatsapp);
  const website = firstNonNull(primary.website, sources, (s) => s.website);
  const notes = combineDistinctNotes(primary.notes, sources);
  const aliases = mergeUniqueAliases(
    [primary.name, ...primary.aliases],
    sources.flatMap((s) => [s.name, ...s.aliases]),
  );
  const locked = new Set<SupplierManualLockableField>(primary.manualLockedFields);
  for (const source of sources) {
    for (const field of source.manualLockedFields) locked.add(field);
  }
  const explicitChannel = primary.preferredChannel === "manual" ? null : primary.preferredChannel;

  const cleanedName =
    primary.contactSource !== "manual" && !primary.manualLockedFields.includes("name")
      ? stripCardTransactionReference(primary.name) || primary.name
      : primary.name;

  return {
    supplierKey: nextSupplierKey,
    name: cleanedName,
    nif,
    aliases,
    billingEmail,
    phone,
    whatsapp,
    website,
    preferredChannel: resolvePreferredChannel({ explicit: explicitChannel, billingEmail, whatsapp }),
    notes,
    contactSource: resolveMergedContactSource(primary, sources),
    manualLockedFields: Array.from(locked),
    updatedAt: now,
  };
}

async function resolveNextSupplierKey(
  db: Db,
  primary: AdminSupplier,
  sources: readonly AdminSupplier[],
  excludeIds: readonly ObjectId[],
): Promise<string> {
  const mergedNif = firstNonNull(primary.nif, sources, (s) => s.nif);
  if (!mergedNif || primary.supplierKey === `nif:${mergedNif}`) return primary.supplierKey;
  const candidate = `nif:${mergedNif}`;
  const conflict = await db
    .collection<Record<string, unknown>>(SUPPLIERS_COLLECTION)
    .findOne({ supplierKey: candidate, _id: { $nin: excludeIds } });
  return conflict ? primary.supplierKey : candidate;
}

async function reassignMergedInvoiceRequests(params: {
  db: Db;
  primary: AdminSupplier;
  sources: readonly AdminSupplier[];
  nextSupplierKey: string;
}): Promise<number> {
  const { db, primary, sources, nextSupplierKey } = params;
  const sourceIds = sources.map((s) => s.id);
  const keysToMove = new Set(sources.map((s) => s.supplierKey));
  if (nextSupplierKey !== primary.supplierKey) keysToMove.add(primary.supplierKey);

  const orFilters: Record<string, unknown>[] = [];
  if (sourceIds.length > 0) orFilters.push({ supplierId: { $in: sourceIds } });
  if (keysToMove.size > 0) orFilters.push({ supplierKey: { $in: Array.from(keysToMove) } });
  if (nextSupplierKey !== primary.supplierKey) orFilters.push({ supplierId: primary.id });
  if (orFilters.length === 0) return 0;

  const res = await db.collection(INVOICE_REQUESTS_COLLECTION).updateMany(
    { $or: orFilters },
    {
      $set: {
        supplierId: primary.id,
        supplierKey: nextSupplierKey,
        supplierName: primary.name,
      },
    },
  );
  return res.modifiedCount;
}

export async function executeSupplierMerge(
  db: Db,
  targetId: string,
  rawSourceIds: readonly string[],
  now: number,
): Promise<{
  supplier: AdminSupplier;
  mergedCount: number;
  reassignedRequestsCount: number;
} | null> {
  const uniqueSourceIds = Array.from(new Set(rawSourceIds)).filter(
    (id) => id !== targetId && ObjectId.isValid(id),
  );
  if (!ObjectId.isValid(targetId) || uniqueSourceIds.length === 0) return null;

  const col = db.collection<Record<string, unknown>>(SUPPLIERS_COLLECTION);
  const targetObjectId = new ObjectId(targetId);
  const sourceObjectIds = uniqueSourceIds.map((id) => new ObjectId(id));

  const targetDoc = await col.findOne({ _id: targetObjectId });
  const primary = targetDoc ? normalizeSupplierDoc(targetDoc) : null;
  if (!primary) return null;

  const sourceDocs = await col.find({ _id: { $in: sourceObjectIds } }).toArray();
  const sources = sourceDocs
    .map(normalizeSupplierDoc)
    .filter((s): s is AdminSupplier => s !== null && s.id !== primary.id);
  if (sources.length === 0) return null;

  const nextSupplierKey = await resolveNextSupplierKey(db, primary, sources, [
    targetObjectId,
    ...sourceObjectIds,
  ]);
  const patch = buildMergedSupplierPatch({ primary, sources, nextSupplierKey, now });
  await col.updateOne({ _id: targetObjectId }, { $set: patch });
  const reassignedRequestsCount = await reassignMergedInvoiceRequests({
    db,
    primary,
    sources,
    nextSupplierKey,
  });
  await col.deleteMany({ _id: { $in: sources.map((s) => new ObjectId(s.id)) } });

  const refreshed = await col.findOne({ _id: targetObjectId });
  const supplier = (refreshed ? normalizeSupplierDoc(refreshed) : null) ?? primary;
  return { supplier, mergedCount: sources.length, reassignedRequestsCount };
}

export function mergeAdminSuppliers(
  db: Db,
  input: AdminMergeSuppliersInput,
  nowMs?: number,
): ResultAsync<AdminMergeSuppliersResponse, ApiError> {
  const uniqueSources = Array.from(new Set(input.sourceIds)).filter((id) => id !== input.targetId);
  if (!ObjectId.isValid(input.targetId) || uniqueSources.length === 0) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Selecciona al menos dos proveedores distintos para fusionar.",
      }),
    );
  }

  return fromMongoPromise(
    executeSupplierMerge(db, input.targetId, uniqueSources, nowMs ?? Date.now()),
    "Failed to merge suppliers",
  ).andThen((result) => {
    if (!result) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          service: "adminFinance",
          message: "No se encontraron los proveedores seleccionados para fusionar.",
        }),
      );
    }
    return fromMongoPromise(
      Promise.resolve(adminMergeSuppliersResponseSchema.parse(result)),
      "Failed to validate merged supplier response",
    );
  });
}

export async function runAutoDeduplicateSuppliers(
  db: Db,
  nowMs?: number,
): Promise<AdminDeduplicateSuppliersResponse> {
  const now = nowMs ?? Date.now();
  const col = db.collection<Record<string, unknown>>(SUPPLIERS_COLLECTION);
  const docs = await col.find({}).toArray();
  const suppliers = docs
    .map(normalizeSupplierDoc)
    .filter((s): s is AdminSupplier => s !== null);
  const clusters = findDuplicateSupplierClusters(suppliers);

  let mergedGroupsCount = 0;
  let removedSuppliersCount = 0;
  let reassignedRequestsCount = 0;

  for (const cluster of clusters) {
    const res = await executeSupplierMerge(
      db,
      cluster.primary.id,
      cluster.duplicates.map((d) => d.id),
      now,
    );
    if (!res) continue;
    mergedGroupsCount += 1;
    removedSuppliersCount += res.mergedCount;
    reassignedRequestsCount += res.reassignedRequestsCount;
  }

  const totalSuppliers = await col.countDocuments({});
  return adminDeduplicateSuppliersResponseSchema.parse({
    mergedGroupsCount,
    removedSuppliersCount,
    reassignedRequestsCount,
    totalSuppliers,
  });
}

export function deduplicateAdminSuppliers(
  db: Db,
  nowMs?: number,
): ResultAsync<AdminDeduplicateSuppliersResponse, ApiError> {
  return fromMongoPromise(
    runAutoDeduplicateSuppliers(db, nowMs),
    "Failed to deduplicate suppliers",
  );
}
