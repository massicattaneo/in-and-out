import {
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
import type { FinanceCashRow, FinanceCenterInfo, FinanceClientRow } from "../adminFinance.js";
import { resolveEffectiveBbvaType } from "../bbvaParser.js";
import { computeBbvaExpenseMeta } from "../expenseClassifier.js";
import {
  computeBbvaEntryTax,
  normalizeLinkedIdArray,
  type LinkedSupplierInvoiceTax,
} from "../vatCalculator.js";

const CASH_PAYMENT_TYPES = new Set<FinanceCashRow["type"]>([
  "tarjeta",
  "efectivo",
  "stripe",
  "sabadell",
]);

function parseFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isCashPaymentType(value: unknown): value is FinanceCashRow["type"] {
  return typeof value === "string" && CASH_PAYMENT_TYPES.has(value as FinanceCashRow["type"]);
}

export function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function normalizeBbvaType(value: unknown, amount: number): BbvaEntryType {
  const parsed = bbvaEntryTypeSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return amount > 0 ? "generic-deposit" : "generic-payment";
}

function normalizeOptionalVatProfile(value: unknown): BbvaVatProfile | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaVatProfileSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeOptionalExpenseCategory(value: unknown): BbvaExpenseCategory | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaExpenseCategorySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeCenterId(value: unknown): LegacyCenterId | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function extractCashBillNumber(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" && value !== 0) {
    return String(value);
  }
  return null;
}

function extractLinkedInvoiceIds(doc: Record<string, unknown>): string[] {
  const rawIds = Array.isArray(doc.linkedInvoiceIds)
    ? doc.linkedInvoiceIds.filter((value): value is string => typeof value === "string")
    : undefined;
  const fallbackId = typeof doc.linkedInvoiceId === "string" ? doc.linkedInvoiceId : null;
  return normalizeLinkedIdArray(rawIds, fallbackId);
}

function resolveLinkedInvoices(
  linkedInvoiceIds: readonly string[],
  linkedInvoicesById?: ReadonlyMap<string, LinkedSupplierInvoiceTax>,
): LinkedSupplierInvoiceTax[] {
  if (!linkedInvoicesById) return [];
  const linkedInvoices: LinkedSupplierInvoiceTax[] = [];
  for (const invId of linkedInvoiceIds) {
    const found = linkedInvoicesById.get(invId);
    if (found) linkedInvoices.push(found);
  }
  return linkedInvoices;
}

function buildBbvaTaxOverrides(doc: Record<string, unknown>, linkedInvoiceIds: string[]) {
  return {
    reconciled: doc.reconciled === true,
    invoiceNotRequired:
      typeof doc.invoiceNotRequired === "boolean" ? doc.invoiceNotRequired : undefined,
    manualVatProfile: normalizeOptionalVatProfile(doc.manualVatProfile),
    customBaseEur: parseFiniteNumber(doc.customBaseEur),
    customVatEur: parseFiniteNumber(doc.customVatEur),
    supplierNote: typeof doc.supplierNote === "string" ? doc.supplierNote : null,
    linkedInvoiceId: linkedInvoiceIds[0] ?? null,
    linkedInvoiceIds,
  };
}

export function normalizeCenterDocument(doc: Record<string, unknown>): FinanceCenterInfo | null {
  const parsed = legacyCenterIdSchema.safeParse(doc.id);
  if (!parsed.success) return null;
  return {
    id: parsed.data,
    label: typeof doc.label === "string" && doc.label.trim() ? doc.label.trim() : parsed.data,
    physical: doc.physical !== false,
    closed: doc.closed === true,
    billRef: typeof doc.billRef === "string" ? doc.billRef.trim() : undefined,
  };
}

export function normalizeCashDocument(doc: Record<string, unknown>): FinanceCashRow | null {
  const id = asIdString(doc._id);
  const date = parseFiniteNumber(doc.date);
  const amount = parseFiniteNumber(doc.amount);
  if (!id || date === null || amount === null || !isCashPaymentType(doc.type)) {
    return null;
  }

  const parsedUser = legacyCenterIdSchema.safeParse(doc.user);
  return {
    id,
    date,
    amount,
    type: doc.type,
    user: parsedUser.success ? parsedUser.data : "salitre",
    clientId: asIdString(doc.clientId),
    description: typeof doc.description === "string" ? doc.description : "",
    billNumber: extractCashBillNumber(doc.billNumber),
  };
}

export interface NormalizeAnnualBbvaContext {
  userRules: readonly AdminVatRule[];
  linkedInvoicesById?: ReadonlyMap<string, LinkedSupplierInvoiceTax>;
  bbvaAmountsById?: ReadonlyMap<string, number>;
  workerFullNames?: readonly string[];
}

export function normalizeBbvaDocument(
  doc: Record<string, unknown>,
  context: NormalizeAnnualBbvaContext,
): AdminBbvaEntry | null {
  const id = asIdString(doc._id);
  const date = parseFiniteNumber(doc.date);
  const amount = parseFiniteNumber(doc.amount);
  if (!id || date === null || amount === null) return null;

  const description = typeof doc.description === "string" ? doc.description : "";
  const type = resolveEffectiveBbvaType({
    rawType: normalizeBbvaType(doc.type, amount),
    amount,
    description,
    manualType: doc.manualType === true,
    workerFullNames: context.workerFullNames,
  });
  const linkedInvoiceIds = extractLinkedInvoiceIds(doc);
  const linkedInvoices = resolveLinkedInvoices(linkedInvoiceIds, context.linkedInvoicesById);

  const tax = computeBbvaEntryTax(
    { id, amount, type, description },
    buildBbvaTaxOverrides(doc, linkedInvoiceIds),
    context.userRules,
    linkedInvoices,
    context.bbvaAmountsById,
  );
  const expenseMeta = computeBbvaExpenseMeta(
    { amount, type, description },
    {
      manualExpenseCategory: normalizeOptionalExpenseCategory(doc.manualExpenseCategory),
      supplierName: typeof doc.supplierName === "string" ? doc.supplierName : null,
    },
    context.userRules,
  );

  return {
    id,
    date,
    description,
    amount,
    type,
    user: normalizeCenterId(doc.user),
    ...tax,
    ...expenseMeta,
  };
}

export function collectBbvaLinkedInvoiceIndex(bbvaDocs: readonly Record<string, unknown>[]): {
  linkedInvoiceIds: string[];
  bbvaAmountsById: Map<string, number>;
} {
  const linkedInvoiceIds = new Set<string>();
  const bbvaAmountsById = new Map<string, number>();

  for (const doc of bbvaDocs) {
    const id = asIdString(doc._id);
    const amount = parseFiniteNumber(doc.amount);
    if (id && amount !== null) {
      bbvaAmountsById.set(id, amount);
    }
    for (const invId of extractLinkedInvoiceIds(doc)) {
      linkedInvoiceIds.add(invId);
    }
  }

  return { linkedInvoiceIds: Array.from(linkedInvoiceIds), bbvaAmountsById };
}

export function normalizeVatRules(ruleDocs: readonly Record<string, unknown>[]): AdminVatRule[] {
  const userRules: AdminVatRule[] = [];
  for (const doc of ruleDocs) {
    const id = asIdString(doc._id);
    const pattern = typeof doc.pattern === "string" ? doc.pattern.trim() : "";
    const vatProfile = normalizeOptionalVatProfile(doc.vatProfile);
    if (!id || pattern.length < 2 || !vatProfile) continue;
    userRules.push({
      id,
      pattern,
      vatProfile,
      expenseCategory: normalizeOptionalExpenseCategory(doc.expenseCategory),
      label: typeof doc.label === "string" ? doc.label.trim() : "",
      isBuiltin: false,
      priority: typeof doc.priority === "number" ? doc.priority : 100,
    });
  }
  return userRules;
}

export function normalizeClientDocuments(
  clientDocs: readonly Record<string, unknown>[],
): FinanceClientRow[] {
  const clients: FinanceClientRow[] = [];
  for (const doc of clientDocs) {
    const created = parseFiniteNumber(doc.created);
    if (created === null) continue;
    clients.push({ created, user: normalizeCenterId(doc.user) });
  }
  return clients;
}

export function normalizeCarryOverByQuarter(
  settingsDocs: readonly Record<string, unknown>[],
): Map<string, number> {
  const carryOverByQuarter = new Map<string, number>();
  for (const doc of settingsDocs) {
    const creditEur = parseFiniteNumber(doc.carryOverVatCreditEur);
    if (typeof doc.quarterKey === "string" && creditEur !== null) {
      carryOverByQuarter.set(doc.quarterKey, Math.max(0, creditEur));
    }
  }
  return carryOverByQuarter;
}
