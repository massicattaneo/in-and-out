import {
  adminInvoiceRequestHistoryResponseSchema,
  adminMissingInvoiceGroupsResponseSchema,
  findDuplicateSupplierReason,
  normalizeSupplierEmail,
  roundCurrency,
  type AdminBbvaEntry,
  type AdminFinancePeriodInput,
  type AdminInvoiceRequestHistoryResponse,
  type AdminMissingInvoiceGroupsResponse,
  type AdminSupplier,
  type ApiError,
  type MissingInvoiceSupplierGroup,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import type { AuthMailer } from "../../auth/mailer.js";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { listAdminBbvaEntries } from "../adminFinance.js";
import { loadLearnedReconciliationPatterns } from "../bbvaReconciliation/learnedPatterns.js";
import { aggregateSupplierAnnualAudit } from "../bbvaReconciliation/supplierAnnualAudit.js";
import { listSupplierInvoices } from "../emailInvoiceSync.js";
import { buildInvoiceAiConfig } from "../emailInvoiceSync/invoiceStorage.js";
import { isInvoiceAiConfigured } from "../supplierInvoiceParser.js";
import { findMatchingSupplierForKey } from "./supplierCrud.js";
import {
  INVOICE_REQUESTS_COLLECTION,
  normalizeInvoiceRequestDoc,
  normalizeSupplierDoc,
  resolveInvoiceReplyToEmail,
  resolvePreferredChannel,
  SUPPLIERS_COLLECTION,
} from "./supplierStorage.js";

export { resolveInvoiceReplyToEmail };

export interface InvoiceRequestServices {
  mailer?: AuthMailer;
  emailInvoices?: EmailInvoicesEnvConfig;
  sentByEmail?: string | null;
  nowMs?: number;
}

function mapUnmatchedBbvaItems(
  auditItem: ReturnType<typeof aggregateSupplierAnnualAudit>[number],
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>,
) {
  return auditItem.unmatchedBbva.map((item) => {
    const full = bbvaById.get(item.id);
    const missingEur = item.partialMissingEur ?? item.amountEur;
    return {
      id: item.id,
      date: item.date,
      description: item.description,
      amountEur: item.amountEur,
      missingEur,
      isPartial: item.partialMissingEur !== null,
      invoiceRequestCount: full?.invoiceRequestCount ?? 0,
      lastInvoiceRequestedAt: full?.lastInvoiceRequestedAt ?? null,
      lastInvoiceRequestedTo: full?.lastInvoiceRequestedTo ?? null,
      lastInvoiceRequestChannel: full?.lastInvoiceRequestChannel ?? null,
    };
  });
}

function isNewerRequest(candidateAt: number | null, currentAt: number | null): boolean {
  if (!candidateAt) return false;
  return !currentAt || candidateAt > currentAt;
}

function summarizeGroupRequestMeta(bbvaItems: ReturnType<typeof mapUnmatchedBbvaItems>) {
  let latest: (typeof bbvaItems)[number] | null = null;
  let maxCount = 0;
  for (const item of bbvaItems) {
    if (item.invoiceRequestCount > maxCount) maxCount = item.invoiceRequestCount;
    if (isNewerRequest(item.lastInvoiceRequestedAt, latest ? latest.lastInvoiceRequestedAt : null)) {
      latest = item;
    }
  }
  return {
    requestCount: maxCount,
    lastRequestedAt: latest ? latest.lastInvoiceRequestedAt : null,
    lastRequestedTo: latest ? latest.lastInvoiceRequestedTo : null,
    lastRequestChannel: latest ? latest.lastInvoiceRequestChannel : null,
  };
}

function resolveGroupContactMeta(
  matched: AdminSupplier | null,
  auditItem: ReturnType<typeof aggregateSupplierAnnualAudit>[number],
  fallbackEmailBySupplierKey: ReadonlyMap<string, string>,
) {
  const fallbackEmail = fallbackEmailBySupplierKey.get(auditItem.supplierKey) ?? null;
  if (!matched) {
    return {
      supplierKey: auditItem.supplierKey,
      supplierId: null,
      supplierName: auditItem.supplierName,
      supplierNif: auditItem.supplierNif,
      billingEmail: fallbackEmail,
      phone: null,
      whatsapp: null,
      website: null,
      preferredChannel: resolvePreferredChannel({ billingEmail: fallbackEmail }),
      notes: null,
      contactSource: fallbackEmail ? ("email_header" as const) : null,
    };
  }

  const billingEmail = matched.billingEmail ?? fallbackEmail;
  return {
    supplierKey: matched.supplierKey,
    supplierId: matched.id,
    supplierName: matched.name,
    supplierNif: matched.nif,
    billingEmail,
    phone: matched.phone,
    whatsapp: matched.whatsapp,
    website: matched.website,
    preferredChannel: resolvePreferredChannel({
      explicit: matched.preferredChannel,
      billingEmail,
      whatsapp: matched.whatsapp,
    }),
    notes: matched.notes,
    contactSource: matched.contactSource,
  };
}

function buildMissingSupplierGroup(params: {
  auditItem: ReturnType<typeof aggregateSupplierAnnualAudit>[number];
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  suppliers: readonly AdminSupplier[];
  fallbackEmailBySupplierKey: ReadonlyMap<string, string>;
}): MissingInvoiceSupplierGroup {
  const matched = findMatchingSupplierForKey(params.suppliers, {
    supplierKey: params.auditItem.supplierKey,
    supplierName: params.auditItem.supplierName,
    supplierNif: params.auditItem.supplierNif,
  });
  const bbvaItems = mapUnmatchedBbvaItems(params.auditItem, params.bbvaById);
  const totalMissingEur = roundCurrency(bbvaItems.reduce((sum, i) => sum + i.missingEur, 0));

  return {
    ...resolveGroupContactMeta(matched, params.auditItem, params.fallbackEmailBySupplierKey),
    bbvaItems,
    totalMissingEur,
    ...summarizeGroupRequestMeta(bbvaItems),
  };
}

function isSameMissingGroupSupplier(
  existing: MissingInvoiceSupplierGroup,
  incoming: MissingInvoiceSupplierGroup,
): boolean {
  if (existing.supplierKey === incoming.supplierKey) return true;
  if (existing.supplierId && incoming.supplierId && existing.supplierId === incoming.supplierId) {
    return true;
  }
  return (
    findDuplicateSupplierReason(
      {
        name: existing.supplierName,
        nif: existing.supplierNif,
        billingEmail: existing.billingEmail,
        phone: existing.phone,
        whatsapp: existing.whatsapp,
      },
      {
        name: incoming.supplierName,
        nif: incoming.supplierNif,
        billingEmail: incoming.billingEmail,
        phone: incoming.phone,
        whatsapp: incoming.whatsapp,
      },
    ) !== null
  );
}

function mergeGroupContactFallbacks(
  existing: MissingInvoiceSupplierGroup,
  incoming: MissingInvoiceSupplierGroup,
): void {
  existing.supplierId ??= incoming.supplierId;
  existing.supplierNif ??= incoming.supplierNif;
  existing.billingEmail ??= incoming.billingEmail;
  existing.phone ??= incoming.phone;
  existing.whatsapp ??= incoming.whatsapp;
  existing.website ??= incoming.website;
  existing.notes ??= incoming.notes;
}

export function mergeGroupsBySupplierKey(
  rawGroups: readonly MissingInvoiceSupplierGroup[],
): MissingInvoiceSupplierGroup[] {
  const merged: MissingInvoiceSupplierGroup[] = [];

  for (const group of rawGroups) {
    const existing = merged.find((candidate) => isSameMissingGroupSupplier(candidate, group));
    if (!existing) {
      merged.push({ ...group, bbvaItems: [...group.bbvaItems] });
      continue;
    }

    mergeGroupContactFallbacks(existing, group);
    const seenIds = new Set(existing.bbvaItems.map((i) => i.id));
    for (const item of group.bbvaItems) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        existing.bbvaItems.push(item);
      }
    }
    existing.bbvaItems.sort((a, b) => a.date - b.date);
    existing.totalMissingEur = roundCurrency(
      existing.bbvaItems.reduce((sum, i) => sum + i.missingEur, 0),
    );
    Object.assign(existing, summarizeGroupRequestMeta(existing.bbvaItems));
  }

  return merged.sort((a, b) => b.totalMissingEur - a.totalMissingEur);
}

export function getMissingInvoiceGroups(
  db: Db,
  input: AdminFinancePeriodInput,
  services: InvoiceRequestServices = {},
): ResultAsync<AdminMissingInvoiceGroupsResponse, ApiError> {
  return ResultAsync.combine([
    listAdminBbvaEntries(db, input),
    listSupplierInvoices(db, input),
    fromMongoPromise(
      loadLearnedReconciliationPatterns(db),
      "Failed to load learned patterns for missing invoice groups",
    ),
    fromMongoPromise(
      db.collection<Record<string, unknown>>(SUPPLIERS_COLLECTION).find({}).toArray(),
      "Failed to load suppliers for missing invoice groups",
    ),
  ]).map(([bbvaRes, invoicesRes, learnedPatterns, supplierDocs]) => {
    const bbvaOutflows = bbvaRes.items.filter((e) => e.amount < 0);
    const bbvaById = new Map(bbvaOutflows.map((e) => [e.id, e]));
    const activeInvoices = invoicesRes.items.filter((i) => i.status !== "discarded");
    const suppliers = supplierDocs
      .map(normalizeSupplierDoc)
      .filter((s): s is AdminSupplier => s !== null);

    const auditItems = aggregateSupplierAnnualAudit({
      bbvaOutflows,
      activeInvoices,
      learnedPatterns,
    }).filter((item) => item.unmatchedBbva.length > 0);

    const fallbackEmailBySupplierKey = new Map<string, string>();
    for (const inv of activeInvoices) {
      const email = normalizeSupplierEmail(inv.supplierEmail) ?? normalizeSupplierEmail(inv.fromEmail);
      if (!email) continue;
      if (inv.supplierNif) fallbackEmailBySupplierKey.set(`nif:${inv.supplierNif.toUpperCase()}`, email);
    }

    const rawGroups = auditItems.map((auditItem) =>
      buildMissingSupplierGroup({
        auditItem,
        bbvaById,
        suppliers,
        fallbackEmailBySupplierKey,
      }),
    );
    const groups = mergeGroupsBySupplierKey(rawGroups);

    return adminMissingInvoiceGroupsResponseSchema.parse({
      groups,
      replyToEmail: resolveInvoiceReplyToEmail(services.emailInvoices),
      smtpConfigured: Boolean(services.mailer?.isConfigured),
      aiAvailable: isInvoiceAiConfigured(buildInvoiceAiConfig(services.emailInvoices)),
    });
  });
}

export function listInvoiceRequestHistory(
  db: Db,
  supplierKey: string,
): ResultAsync<AdminInvoiceRequestHistoryResponse, ApiError> {
  return fromMongoPromise(
    db
      .collection<Record<string, unknown>>(INVOICE_REQUESTS_COLLECTION)
      .find({ supplierKey })
      .sort({ sentAt: -1 })
      .limit(30)
      .toArray(),
    "Failed to load invoice request history",
  ).map((docs) =>
    adminInvoiceRequestHistoryResponseSchema.parse({
      items: docs
        .map(normalizeInvoiceRequestDoc)
        .filter((item): item is NonNullable<typeof item> => item !== null),
    }),
  );
}
