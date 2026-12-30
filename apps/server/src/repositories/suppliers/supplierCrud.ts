import {
  adminListSuppliersResponseSchema,
  apiError,
  normalizeHttpUrl,
  normalizeSupplierEmail,
  normalizeSupplierLegalNameKey,
  normalizeSupplierPhone,
  normalizeWhatsappNumber,
  roundCurrency,
  type AdminBbvaEntry,
  type AdminDeleteSupplierInput,
  type AdminListSuppliersInput,
  type AdminListSuppliersResponse,
  type AdminSupplier,
  type AdminSupplierListItem,
  type AdminUpsertSupplierInput,
  type ApiError,
  type SupplierInvoice,
  type SupplierManualLockableField,
} from "@in-and-out/domain";
import { ObjectId, type Db, type WithId } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { listAdminBbvaEntries } from "../adminFinance.js";
import { loadLearnedReconciliationPatterns } from "../bbvaReconciliation/learnedPatterns.js";
import { aggregateSupplierAnnualAudit } from "../bbvaReconciliation/supplierAnnualAudit.js";
import {
  hasSupplierOverlap,
  normalizeSearchText,
} from "../bbvaReconciliation/supplierMatching.js";
import { listSupplierInvoices } from "../emailInvoiceSync.js";
import { normalizeNifKey } from "../emailInvoiceSync/invoiceDeduplication.js";
import { isInvoiceAiConfigured } from "../supplierInvoiceParser.js";
import { buildInvoiceAiConfig } from "../emailInvoiceSync/invoiceStorage.js";
import {
  INVOICE_REQUESTS_COLLECTION,
  mergeUniqueAliases,
  normalizeInvoiceRequestDoc,
  normalizeSupplierDoc,
  resolveCanonicalSupplierKey,
  resolveInvoiceReplyToEmail,
  resolvePreferredChannel,
  SUPPLIERS_COLLECTION,
} from "./supplierStorage.js";

const DEFAULT_LOOKBACK_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

export function findMatchingSupplierForKey(
  suppliers: readonly AdminSupplier[],
  params: { supplierKey: string; supplierName: string; supplierNif: string | null },
): AdminSupplier | null {
  const byKey = suppliers.find((s) => s.supplierKey === params.supplierKey);
  if (byKey) return byKey;

  const nif = normalizeNifKey(params.supplierNif);
  if (nif) {
    const byNif = suppliers.find((s) => s.nif === nif);
    if (byNif) return byNif;
  }

  const normTarget = normalizeSearchText(params.supplierName);
  const legalTarget = normalizeSupplierLegalNameKey(params.supplierName);
  for (const supplier of suppliers) {
    if (
      (normTarget &&
        [supplier.name, ...supplier.aliases].some(
          (alias) => normalizeSearchText(alias) === normTarget,
        )) ||
      (legalTarget &&
        [supplier.name, ...supplier.aliases].some(
          (alias) => normalizeSupplierLegalNameKey(alias) === legalTarget,
        ))
    ) {
      return supplier;
    }
    const labels = [supplier.name, ...supplier.aliases].join(" ");
    if (hasSupplierOverlap(params.supplierName, labels, supplier.billingEmail ?? "")) {
      return supplier;
    }
  }
  return null;
}

function buildRequestStatsBySupplierKey(
  requestDocs: readonly Record<string, unknown>[],
): Map<string, { count: number; lastRequestedAt: number | null }> {
  const map = new Map<string, { count: number; lastRequestedAt: number | null }>();
  for (const doc of requestDocs) {
    const req = normalizeInvoiceRequestDoc(doc);
    if (!req) continue;
    const prev = map.get(req.supplierKey) ?? { count: 0, lastRequestedAt: null };
    prev.count += 1;
    prev.lastRequestedAt =
      prev.lastRequestedAt === null ? req.sentAt : Math.max(prev.lastRequestedAt, req.sentAt);
    map.set(req.supplierKey, prev);
  }
  return map;
}

interface PendingStatsAccumulator {
  periodBbvaCount: number;
  pendingBbvaCount: number;
  pendingMissingEur: number;
  totalInvoicesCount: number;
}

function computeSupplierPendingStats(params: {
  suppliers: readonly AdminSupplier[];
  bbvaOutflows: readonly AdminBbvaEntry[];
  activeInvoices: readonly SupplierInvoice[];
  learnedPatterns: Awaited<ReturnType<typeof loadLearnedReconciliationPatterns>>;
}): Map<string, PendingStatsAccumulator> {
  const auditItems = aggregateSupplierAnnualAudit({
    bbvaOutflows: params.bbvaOutflows,
    activeInvoices: params.activeInvoices,
    learnedPatterns: params.learnedPatterns,
  });

  const statsById = new Map<string, PendingStatsAccumulator>();
  for (const item of auditItems) {
    const matched = findMatchingSupplierForKey(params.suppliers, {
      supplierKey: item.supplierKey,
      supplierName: item.supplierName,
      supplierNif: item.supplierNif,
    });
    if (!matched) continue;
    const prev = statsById.get(matched.id) ?? {
      periodBbvaCount: 0,
      pendingBbvaCount: 0,
      pendingMissingEur: 0,
      totalInvoicesCount: 0,
    };
    const missingEur = item.unmatchedBbva.reduce(
      (sum, entry) => sum + (entry.partialMissingEur ?? entry.amountEur),
      0,
    );
    prev.periodBbvaCount += item.bbvaCount;
    prev.pendingBbvaCount += item.unmatchedBbva.length;
    prev.pendingMissingEur = roundCurrency(prev.pendingMissingEur + missingEur);
    prev.totalInvoicesCount += item.invoicesCount;
    statsById.set(matched.id, prev);
  }
  return statsById;
}

const EMPTY_PENDING_STATS: PendingStatsAccumulator = {
  periodBbvaCount: 0,
  pendingBbvaCount: 0,
  pendingMissingEur: 0,
  totalInvoicesCount: 0,
};

function buildSupplierListItem(
  supplier: AdminSupplier,
  pending: PendingStatsAccumulator | undefined,
  req: { count: number; lastRequestedAt: number | null } | undefined,
): AdminSupplierListItem {
  const stats = pending ?? EMPTY_PENDING_STATS;
  return {
    ...supplier,
    ...stats,
    lastRequestedAt: req ? req.lastRequestedAt : null,
    requestCount: req ? req.count : 0,
  };
}

export function listAdminSuppliers(
  db: Db,
  input: AdminListSuppliersInput,
  config?: EmailInvoicesEnvConfig,
): ResultAsync<AdminListSuppliersResponse, ApiError> {
  const now = Date.now();
  const toMs = input?.toMs ?? now;
  const fromMs = input?.fromMs ?? toMs - DEFAULT_LOOKBACK_DAYS * DAY_MS;

  return ResultAsync.combine([
    fromMongoPromise(
      db.collection<Record<string, unknown>>(SUPPLIERS_COLLECTION).find({}).toArray(),
      "Failed to load suppliers",
    ),
    listAdminBbvaEntries(db, { fromMs, toMs }),
    listSupplierInvoices(db, { fromMs, toMs }),
    fromMongoPromise(
      loadLearnedReconciliationPatterns(db),
      "Failed to load learned patterns for suppliers",
    ),
    fromMongoPromise(
      db.collection<Record<string, unknown>>(INVOICE_REQUESTS_COLLECTION).find({}).toArray(),
      "Failed to load invoice request stats",
    ),
  ]).map(([supplierDocs, bbvaRes, invoicesRes, learnedPatterns, requestDocs]) => {
    const suppliers = supplierDocs
      .map(normalizeSupplierDoc)
      .filter((s): s is AdminSupplier => s !== null);
    const requestStats = buildRequestStatsBySupplierKey(requestDocs);
    const pendingStats = computeSupplierPendingStats({
      suppliers,
      bbvaOutflows: bbvaRes.items.filter((e) => e.amount < 0),
      activeInvoices: invoicesRes.items.filter((i) => i.status !== "discarded"),
      learnedPatterns,
    });

    const items: AdminSupplierListItem[] = suppliers
      .map((s) => buildSupplierListItem(s, pendingStats.get(s.id), requestStats.get(s.supplierKey)))
      .sort(
        (a, b) =>
          b.pendingMissingEur - a.pendingMissingEur ||
          b.pendingBbvaCount - a.pendingBbvaCount ||
          a.name.localeCompare(b.name, "es"),
      );

    return adminListSuppliersResponseSchema.parse({
      items,
      aiAvailable: isInvoiceAiConfigured(buildInvoiceAiConfig(config)),
      replyToEmail: resolveInvoiceReplyToEmail(config),
    });
  });
}

function collectManualLockedFields(
  existing: readonly SupplierManualLockableField[],
  input: AdminUpsertSupplierInput,
): SupplierManualLockableField[] {
  const locked = new Set<SupplierManualLockableField>(existing);
  const candidates: Array<[SupplierManualLockableField, unknown]> = [
    ["name", input.name],
    ["nif", input.nif],
    ["billingEmail", input.billingEmail],
    ["phone", input.phone],
    ["whatsapp", input.whatsapp],
    ["website", input.website],
    ["preferredChannel", input.preferredChannel],
    ["notes", input.notes],
  ];
  for (const [field, value] of candidates) {
    if (value !== undefined) locked.add(field);
  }
  return Array.from(locked);
}

function resolveOptionalNormalized<T>(
  incoming: string | null | undefined,
  fallback: T | null,
  normalize: (raw: string | null | undefined) => T | null,
): T | null {
  return incoming !== undefined ? normalize(incoming) : fallback;
}

const EMPTY_SUPPLIER_FIELDS = {
  nif: null as string | null,
  billingEmail: null as string | null,
  phone: null as string | null,
  whatsapp: null as string | null,
  website: null as string | null,
  notes: null as string | null,
};

function resolveManualNormalizedContacts(
  input: AdminUpsertSupplierInput,
  base: typeof EMPTY_SUPPLIER_FIELDS,
) {
  return {
    nif: resolveOptionalNormalized(input.nif, base.nif, normalizeNifKey),
    billingEmail: resolveOptionalNormalized(input.billingEmail, base.billingEmail, normalizeSupplierEmail),
    phone: resolveOptionalNormalized(input.phone, base.phone, normalizeSupplierPhone),
    whatsapp: resolveOptionalNormalized(input.whatsapp, base.whatsapp, normalizeWhatsappNumber),
    website: resolveOptionalNormalized(input.website, base.website, normalizeHttpUrl),
    notes: resolveOptionalNormalized(input.notes, base.notes, (v) => v?.trim() || null),
  };
}

function buildManualSupplierPayload(
  input: AdminUpsertSupplierInput,
  existing: AdminSupplier | null,
  now: number,
): Record<string, unknown> {
  const name = input.name.trim();
  const contacts = resolveManualNormalizedContacts(input, existing ?? EMPTY_SUPPLIER_FIELDS);
  const supplierKey = existing
    ? existing.supplierKey
    : resolveCanonicalSupplierKey({ name, nif: contacts.nif, fallbackKey: input.supplierKey });

  return {
    supplierKey,
    name,
    ...contacts,
    aliases: mergeUniqueAliases(existing ? existing.aliases : [name], input.aliases ?? [name]),
    preferredChannel: resolvePreferredChannel({
      explicit: input.preferredChannel,
      billingEmail: contacts.billingEmail,
      whatsapp: contacts.whatsapp,
    }),
    contactSource: "manual",
    manualLockedFields: collectManualLockedFields(existing ? existing.manualLockedFields : [], input),
    updatedAt: now,
  };
}

export function upsertAdminSupplier(
  db: Db,
  input: AdminUpsertSupplierInput,
  nowMs?: number,
): ResultAsync<AdminSupplier, ApiError> {
  const now = nowMs ?? Date.now();
  const col = db.collection<Record<string, unknown>>(SUPPLIERS_COLLECTION);

  return fromMongoPromise(
    (async () => {
      let existingDoc: WithId<Record<string, unknown>> | null = null;
      if (input.id && ObjectId.isValid(input.id)) {
        existingDoc = await col.findOne({ _id: new ObjectId(input.id) });
      } else if (input.supplierKey) {
        existingDoc = await col.findOne({ supplierKey: input.supplierKey });
      }

      const existing = existingDoc ? normalizeSupplierDoc(existingDoc) : null;
      const payload = buildManualSupplierPayload(input, existing, now);

      if (existingDoc) {
        await col.updateOne({ _id: existingDoc._id }, { $set: payload });
        return col.findOne({ _id: existingDoc._id });
      }

      const _id = new ObjectId();
      const doc = { _id, ...payload, createdAt: now };
      await col.insertOne(doc);
      return doc as Record<string, unknown>;
    })(),
    "Failed to save supplier",
  ).andThen((doc) => {
    const normalized = doc ? normalizeSupplierDoc(doc) : null;
    if (!normalized) {
      return errAsync(
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          service: "adminFinance",
          message: "Failed to normalize saved supplier",
        }),
      );
    }
    return okAsync(normalized);
  });
}

export function deleteAdminSupplier(
  db: Db,
  input: AdminDeleteSupplierInput,
): ResultAsync<{ deleted: boolean }, ApiError> {
  if (!ObjectId.isValid(input.id)) {
    return errAsync(
      apiError({ code: "BAD_REQUEST", service: "adminFinance", message: "Invalid supplier ID" }),
    );
  }
  return fromMongoPromise(
    db.collection(SUPPLIERS_COLLECTION).deleteOne({ _id: new ObjectId(input.id) }),
    "Failed to delete supplier",
  ).map((res) => ({ deleted: res.deletedCount > 0 }));
}
