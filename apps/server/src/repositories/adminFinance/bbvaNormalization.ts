import {
  adminBbvaEntrySchema,
  adminVatRuleSchema,
  bbvaEntryTypeSchema,
  bbvaExpenseCategorySchema,
  bbvaVatProfileSchema,
  legacyCenterIdSchema,
  type AdminBbvaEntry,
  type AdminVatRule,
  type BbvaEntryType,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
  type LegacyCenterId,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { resolveEffectiveBbvaType } from "../bbvaParser.js";
import { computeBbvaExpenseMeta } from "../expenseClassifier.js";
import {
  computeBbvaEntryTax,
  normalizeLinkedIdArray,
  type LinkedSupplierInvoiceTax,
  type PersistedBbvaTaxFields,
} from "../vatCalculator.js";
import { asIdString, parseFiniteNumber } from "./mongoFilters.js";

export function normalizeBbvaType(value: unknown, amount: number): BbvaEntryType {
  const parsed = bbvaEntryTypeSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return amount > 0 ? "generic-deposit" : "generic-payment";
}

export function normalizeUser(value: unknown): LegacyCenterId | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function normalizeOptionalVatProfile(value: unknown): BbvaVatProfile | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaVatProfileSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function normalizeOptionalExpenseCategory(value: unknown): BbvaExpenseCategory | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaExpenseCategorySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function normalizeVatRuleDoc(doc: Record<string, unknown>): AdminVatRule | null {
  const id = asIdString(doc._id);
  const pattern = typeof doc.pattern === "string" ? doc.pattern.trim() : "";
  const vatProfile = normalizeOptionalVatProfile(doc.vatProfile);
  if (!id || pattern.length < 2 || !vatProfile) return null;

  return adminVatRuleSchema.parse({
    id,
    pattern,
    vatProfile,
    expenseCategory: normalizeOptionalExpenseCategory(doc.expenseCategory),
    label: typeof doc.label === "string" ? doc.label.trim() : "",
    isBuiltin: false,
    priority: parseFiniteNumber(doc.priority) ?? 100,
  });
}

export async function fetchUserVatRules(db: Db): Promise<AdminVatRule[]> {
  const docs = await db
    .collection<Record<string, unknown>>("vat_rules")
    .find({})
    .sort({ priority: 1 })
    .toArray();
  const rules: AdminVatRule[] = [];
  for (const doc of docs) {
    const parsed = normalizeVatRuleDoc(doc);
    if (parsed) rules.push(parsed);
  }
  return rules;
}

function extractRawLinkedInvoiceIds(doc: Record<string, unknown>): string[] {
  const arrayIds = Array.isArray(doc.linkedInvoiceIds)
    ? doc.linkedInvoiceIds.filter((value): value is string => typeof value === "string")
    : undefined;
  const singleId = typeof doc.linkedInvoiceId === "string" ? doc.linkedInvoiceId : null;
  return normalizeLinkedIdArray(arrayIds, singleId);
}

export function extractPersistedTaxFields(doc: Record<string, unknown>): PersistedBbvaTaxFields {
  const linkedInvoiceIds = extractRawLinkedInvoiceIds(doc);
  return {
    reconciled: doc.reconciled === true,
    invoiceNotRequired:
      typeof doc.invoiceNotRequired === "boolean" ? doc.invoiceNotRequired : undefined,
    invoiceDifferenceAccepted: doc.invoiceDifferenceAccepted === true,
    manualVatProfile: normalizeOptionalVatProfile(doc.manualVatProfile),
    customBaseEur: parseFiniteNumber(doc.customBaseEur),
    customVatEur: parseFiniteNumber(doc.customVatEur),
    supplierNote: typeof doc.supplierNote === "string" ? doc.supplierNote : null,
    linkedInvoiceId: linkedInvoiceIds[0] ?? null,
    linkedInvoiceIds,
  };
}

export function collectLinkedInvoiceIdsFromDocs(
  docs: readonly Record<string, unknown>[],
): string[] {
  const seen = new Set<string>();
  for (const doc of docs) {
    for (const id of extractRawLinkedInvoiceIds(doc)) {
      seen.add(id);
    }
  }
  return Array.from(seen);
}

export function buildBbvaAmountsMap(docs: readonly Record<string, unknown>[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const doc of docs) {
    const id = asIdString(doc._id);
    const amount = parseFiniteNumber(doc.amount);
    if (id && amount !== null) {
      map.set(id, amount);
    }
  }
  return map;
}

function resolveLinkedInvoices(
  linkedInvoicesById: ReadonlyMap<string, LinkedSupplierInvoiceTax> | undefined,
  linkedInvoiceIds: readonly string[] | undefined,
): LinkedSupplierInvoiceTax[] {
  if (!linkedInvoicesById || !linkedInvoiceIds) return [];
  const linkedInvoices: LinkedSupplierInvoiceTax[] = [];
  for (const invId of linkedInvoiceIds) {
    const found = linkedInvoicesById.get(invId);
    if (found) linkedInvoices.push(found);
  }
  return linkedInvoices;
}

export interface NormalizeBbvaDocContext {
  userRules?: readonly AdminVatRule[];
  linkedInvoicesById?: ReadonlyMap<string, LinkedSupplierInvoiceTax>;
  bbvaAmountsById?: ReadonlyMap<string, number>;
  workerFullNames?: readonly string[];
}

function extractInvoiceRequestMeta(doc: Record<string, unknown>) {
  const channel = doc.lastInvoiceRequestChannel;
  const lastInvoiceRequestChannel =
    channel === "email" || channel === "whatsapp" || channel === "copied" ? channel : null;
  return {
    invoiceRequestCount: parseFiniteNumber(doc.invoiceRequestCount) ?? 0,
    lastInvoiceRequestedAt: parseFiniteNumber(doc.lastInvoiceRequestedAt),
    lastInvoiceRequestedTo:
      typeof doc.lastInvoiceRequestedTo === "string" ? doc.lastInvoiceRequestedTo : null,
    lastInvoiceRequestChannel,
  };
}

export function normalizeBbvaDoc(
  doc: Record<string, unknown>,
  context: NormalizeBbvaDocContext = {},
): AdminBbvaEntry | null {
  const id = asIdString(doc._id);
  const date = parseFiniteNumber(doc.date);
  const amount = parseFiniteNumber(doc.amount);
  if (!id || date === null || amount === null) return null;

  const userRules = context.userRules ?? [];
  const description = typeof doc.description === "string" ? doc.description : "";
  const type = resolveEffectiveBbvaType({
    rawType: normalizeBbvaType(doc.type, amount),
    amount,
    description,
    manualType: doc.manualType === true,
    workerFullNames: context.workerFullNames,
  });
  const persisted = extractPersistedTaxFields(doc);
  const linkedInvoices = resolveLinkedInvoices(
    context.linkedInvoicesById,
    persisted.linkedInvoiceIds,
  );
  const tax = computeBbvaEntryTax(
    { id, amount, type, description },
    persisted,
    userRules,
    linkedInvoices,
    context.bbvaAmountsById,
  );
  const expenseMeta = computeBbvaExpenseMeta(
    { amount, type, description },
    {
      manualExpenseCategory: normalizeOptionalExpenseCategory(doc.manualExpenseCategory),
      supplierName: typeof doc.supplierName === "string" ? doc.supplierName : null,
    },
    userRules,
  );

  return adminBbvaEntrySchema.parse({
    id,
    date,
    description,
    amount,
    type,
    user: normalizeUser(doc.user),
    ...tax,
    ...expenseMeta,
    ...extractInvoiceRequestMeta(doc),
  });
}

export async function fetchWorkerFullNames(db: Db): Promise<string[]> {
  const docs = await db
    .collection<Record<string, unknown>>("workers")
    .find({}, { projection: { fullName: 1, label: 1 } })
    .toArray();
  const names: string[] = [];
  for (const doc of docs) {
    if (typeof doc.fullName === "string" && doc.fullName.trim()) {
      names.push(doc.fullName.trim());
    }
  }
  return names;
}
