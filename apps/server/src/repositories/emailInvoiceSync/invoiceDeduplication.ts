import { roundCurrency } from "@in-and-out/domain";
import type { Collection, Db, ObjectId } from "mongodb";
import { normalizeLinkedIdArray } from "../vatCalculator.js";
import {
  asIdString,
  DAY_MS,
  readOptionalNumber,
  readOptionalString,
  readStringArray,
  SUPPLIER_INVOICES_COLLECTION,
  toObjectIdIfValid,
} from "./invoiceStorage.js";

export interface DuplicateCandidateFields {
  sha256?: string | null;
  supplierNif?: string | null;
  invoiceNumber?: string | null;
  totalEur?: number | null;
}

export function normalizeNifKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return cleaned.length >= 6 ? cleaned : null;
}

export function normalizeInvoiceNumberKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  return cleaned.length >= 3 ? cleaned : null;
}

export function buildInvoiceDedupeKeys(fields: DuplicateCandidateFields): string[] {
  const keys: string[] = [];
  const sha = fields.sha256?.trim();
  if (sha) keys.push(`sha:${sha}`);

  const num = normalizeInvoiceNumberKey(fields.invoiceNumber);
  if (!num) return keys;

  const nif = normalizeNifKey(fields.supplierNif);
  if (nif) keys.push(`nif_num:${nif}|${num}`);

  if (typeof fields.totalEur === "number" && Number.isFinite(fields.totalEur) && fields.totalEur > 0) {
    keys.push(`num_amt:${num}|${roundCurrency(fields.totalEur).toFixed(2)}`);
  }

  return keys;
}

function docMatchesCandidate(
  doc: Record<string, unknown>,
  candidateKeys: ReadonlySet<string>,
): boolean {
  const docKeys = buildInvoiceDedupeKeys({
    sha256: readOptionalString(doc.sha256),
    supplierNif: readOptionalString(doc.supplierNif),
    invoiceNumber: readOptionalString(doc.invoiceNumber),
    totalEur: readOptionalNumber(doc.totalEur),
  });
  return docKeys.some((key) => candidateKeys.has(key));
}

/**
 * Finds an existing active (non-discarded) supplier invoice matching the candidate by exact SHA-256
 * or by normalized `(supplierNif, invoiceNumber)` / `(invoiceNumber, totalEur)`.
 */
export async function findDuplicateInvoiceDoc(
  invoicesCol: Collection<Record<string, unknown>>,
  candidate: DuplicateCandidateFields,
): Promise<Record<string, unknown> | null> {
  const candidateKeys = new Set(buildInvoiceDedupeKeys(candidate));
  if (candidateKeys.size === 0) return null;

  const orClauses: Record<string, unknown>[] = [];
  if (candidate.sha256) orClauses.push({ sha256: candidate.sha256 });
  if (candidate.invoiceNumber) {
    const escaped = candidate.invoiceNumber.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    orClauses.push({ invoiceNumber: { $regex: `^\\s*${escaped}\\s*$`, $options: "i" } });
  }
  if (orClauses.length === 0) return null;

  const matches = await invoicesCol
    .find({ status: { $ne: "discarded" }, $or: orClauses })
    .toArray();
  return matches.find((doc) => docMatchesCandidate(doc, candidateKeys)) ?? null;
}

function scoreInvoiceForKeeping(doc: Record<string, unknown>): number {
  const linkedBbvaIds = normalizeLinkedIdArray(
    readStringArray(doc.linkedBbvaIds),
    readOptionalString(doc.linkedBbvaId),
  );
  let score = 0;
  if (linkedBbvaIds.length > 0) score += 1000 + linkedBbvaIds.length * 10;
  if (doc.status === "confirmed") score += 200;
  if (doc.extractionStatus === "parsed") score += 100;
  else if (doc.extractionStatus === "partial") score += 40;
  if (doc.fileId) score += 50;
  if (typeof doc.totalEur === "number" && doc.totalEur > 0) score += 20;
  return score;
}

function compareInvoiceKeeperPriority(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): number {
  const diff = scoreInvoiceForKeeping(b) - scoreInvoiceForKeeping(a);
  if (diff !== 0) return diff;
  const aCreated = typeof a.createdAt === "number" ? a.createdAt : Number.MAX_SAFE_INTEGER;
  const bCreated = typeof b.createdAt === "number" ? b.createdAt : Number.MAX_SAFE_INTEGER;
  return aCreated - bCreated;
}

function clusterDuplicateDocs(docs: readonly Record<string, unknown>[]): Record<string, unknown>[][] {
  const parent = docs.map((_, idx) => idx);
  const find = (i: number): number => {
    let curr = i;
    while (parent[curr] !== curr) curr = parent[curr]!;
    let node = i;
    while (parent[node] !== curr) {
      const next = parent[node]!;
      parent[node] = curr;
      node = next;
    }
    return curr;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const firstIndexByKey = new Map<string, number>();
  for (let i = 0; i < docs.length; i += 1) {
    const doc = docs[i]!;
    const keys = buildInvoiceDedupeKeys({
      sha256: readOptionalString(doc.sha256),
      supplierNif: readOptionalString(doc.supplierNif),
      invoiceNumber: readOptionalString(doc.invoiceNumber),
      totalEur: readOptionalNumber(doc.totalEur),
    });
    for (const key of keys) {
      const prev = firstIndexByKey.get(key);
      if (prev === undefined) {
        firstIndexByKey.set(key, i);
      } else {
        unite(prev, i);
      }
    }
  }

  const groups = new Map<number, Record<string, unknown>[]>();
  for (let i = 0; i < docs.length; i += 1) {
    const root = find(i);
    const list = groups.get(root) ?? [];
    list.push(docs[i]!);
    groups.set(root, list);
  }
  return Array.from(groups.values()).filter((group) => group.length > 1);
}

async function migrateLinksFromDuplicate(params: {
  bbvaCol: Collection<Record<string, unknown>>;
  invoicesCol: Collection<Record<string, unknown>>;
  keeper: Record<string, unknown>;
  duplicate: Record<string, unknown>;
  now: number;
}): Promise<void> {
  const dupId = asIdString(params.duplicate._id);
  const keeperId = asIdString(params.keeper._id);
  const dupBbvaIds = normalizeLinkedIdArray(
    readStringArray(params.duplicate.linkedBbvaIds),
    readOptionalString(params.duplicate.linkedBbvaId),
  );
  if (dupBbvaIds.length === 0) return;

  const keeperBbvaIds = normalizeLinkedIdArray(
    readStringArray(params.keeper.linkedBbvaIds),
    readOptionalString(params.keeper.linkedBbvaId),
  );
  const mergedBbvaIds = normalizeLinkedIdArray([...keeperBbvaIds, ...dupBbvaIds], null);

  await params.invoicesCol.updateOne(
    { _id: params.keeper._id as ObjectId },
    {
      $set: {
        linkedBbvaIds: mergedBbvaIds,
        linkedBbvaId: mergedBbvaIds[0] ?? null,
        updatedAt: params.now,
      },
    },
  );
  params.keeper.linkedBbvaIds = mergedBbvaIds;
  params.keeper.linkedBbvaId = mergedBbvaIds[0] ?? null;

  for (const bbvaId of dupBbvaIds) {
    const bbvaDoc = await params.bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
    if (!bbvaDoc) continue;
    const prevIds = normalizeLinkedIdArray(
      readStringArray(bbvaDoc.linkedInvoiceIds),
      readOptionalString(bbvaDoc.linkedInvoiceId),
    );
    const nextIds = normalizeLinkedIdArray(
      prevIds.map((id) => (id === dupId ? keeperId : id)),
      null,
    );
    await params.bbvaCol.updateOne(
      { _id: bbvaDoc._id },
      { $set: { linkedInvoiceIds: nextIds, linkedInvoiceId: nextIds[0] ?? null } },
    );
  }
}

/**
 * Eliminates duplicate supplier invoices in the period window (`±30 days`), keeping the
 * linked / highest-quality copy and safely migrating any BBVA links before deleting duplicates.
 */
export async function deduplicateSupplierInvoicesInPeriod(
  db: Db,
  window: { fromMs: number; toMs: number },
): Promise<number> {
  const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
  const bbvaCol = db.collection<Record<string, unknown>>("bbva");
  const startYear = new Date(window.fromMs).getUTCFullYear();
  const endYear = new Date(window.toMs).getUTCFullYear();
  const startMs = Date.UTC(startYear, 0, 1, 0, 0, 0) - 31 * DAY_MS;
  const endMs = Date.UTC(endYear, 11, 31, 23, 59, 59, 999);

  const docs = await invoicesCol
    .find({
      status: { $ne: "discarded" },
      $or: [
        { invoiceDateMs: { $gte: startMs, $lte: endMs } },
        { invoiceDateMs: null, emailDateMs: { $gte: startMs, $lte: endMs } },
      ],
    })
    .toArray();

  const duplicateClusters = clusterDuplicateDocs(docs);
  let removedCount = 0;
  const now = Date.now();

  for (const cluster of duplicateClusters) {
    const sorted = [...cluster].sort(compareInvoiceKeeperPriority);
    const keeper = sorted[0]!;
    for (const duplicate of sorted.slice(1)) {
      await migrateLinksFromDuplicate({ bbvaCol, invoicesCol, keeper, duplicate, now });
      await invoicesCol.deleteOne({ _id: duplicate._id as ObjectId });
      removedCount += 1;
    }
  }

  return removedCount;
}
