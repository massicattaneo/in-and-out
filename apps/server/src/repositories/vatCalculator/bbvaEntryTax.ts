import {
  roundCurrency,
  type AdminVatRule,
  type BbvaEntryType,
  type BbvaInvoiceMatchStatus,
  type BbvaVatProfile,
  type BbvaVatSource,
} from "@in-and-out/domain";
import type {
  BbvaEntryTaxContextArgs,
  BbvaEntryTaxInput,
  ComputedBbvaTax,
  LinkedSupplierInvoiceTax,
  PersistedBbvaTaxFields,
} from "./bbvaTaxTypes.js";
import { normalizeLinkedIdArray, resolveLinkedInvoicesTax } from "./linkedInvoiceAllocation.js";
import {
  BUILTIN_VAT_RULES,
  LEGALLY_EXEMPT_BBVA_TYPES,
  computeAmountsForVatProfile,
  matchesVatRule,
} from "./vatRatesAndRules.js";

interface NormalizedTaxInputs {
  reconciled: boolean;
  invoiceNotRequired: boolean;
  explicitInvoiceRequired: boolean;
  invoiceDifferenceAccepted: boolean;
  customBaseEur: number | null;
  customVatEur: number | null;
  supplierNote: string | null;
  linkedList: LinkedSupplierInvoiceTax[];
  linkedInvoiceIds: string[];
  linkedInvoiceId: string | null;
}

interface UnlinkedTaxOutcome {
  invoiceNotRequired?: boolean;
  invoiceMatchStatus: BbvaInvoiceMatchStatus;
  vatProfile: BbvaVatProfile;
  vatSource: BbvaVatSource;
  vatBaseEur: number;
  vatAmountEur: number;
  irpfAmountEur: number;
  customBaseEur?: number | null;
  customVatEur?: number | null;
  matchedRuleId?: string | null;
}

function parseFiniteCurrency(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? roundCurrency(value) : null;
}

function normalizeLinkedInvoiceList(
  linkedInvoiceOrList:
    LinkedSupplierInvoiceTax | readonly LinkedSupplierInvoiceTax[] | null | undefined,
): LinkedSupplierInvoiceTax[] {
  if (!linkedInvoiceOrList) {
    return [];
  }
  return "id" in linkedInvoiceOrList ? [linkedInvoiceOrList] : [...linkedInvoiceOrList];
}

function normalizeTaxInputs(
  persisted: PersistedBbvaTaxFields,
  linkedInvoiceOrList:
    LinkedSupplierInvoiceTax | readonly LinkedSupplierInvoiceTax[] | null | undefined,
): NormalizedTaxInputs {
  const linkedList = normalizeLinkedInvoiceList(linkedInvoiceOrList);
  const linkedInvoiceIds = normalizeLinkedIdArray(
    linkedList.length > 0 ? linkedList.map((invoice) => invoice.id) : persisted.linkedInvoiceIds,
    linkedList[0]?.id ?? persisted.linkedInvoiceId,
  );
  const trimmedNote = persisted.supplierNote?.trim();

  return {
    reconciled: Boolean(persisted.reconciled),
    invoiceNotRequired: persisted.invoiceNotRequired === true,
    explicitInvoiceRequired: persisted.invoiceNotRequired === false,
    invoiceDifferenceAccepted: Boolean(persisted.invoiceDifferenceAccepted),
    customBaseEur: parseFiniteCurrency(persisted.customBaseEur),
    customVatEur: parseFiniteCurrency(persisted.customVatEur),
    supplierNote: trimmedNote ? trimmedNote : null,
    linkedList,
    linkedInvoiceIds,
    linkedInvoiceId: linkedInvoiceIds[0] ?? null,
  };
}

function isInvoiceNotRequiredByDefault(params: {
  amount: number;
  type: BbvaEntryType;
  vatProfile: BbvaVatProfile;
  matchedRuleId: string | null;
  invoiceNotRequired: boolean;
  explicitInvoiceRequired: boolean;
}): boolean {
  if (params.amount >= 0 || params.invoiceNotRequired) return true;
  if (params.explicitInvoiceRequired) return false;
  if (LEGALLY_EXEMPT_BBVA_TYPES.has(params.type)) return true;
  return params.vatProfile === "non_deductible" || params.matchedRuleId === "builtin-bank-fees";
}

function resolveUnlinkedMatchStatus(params: {
  entry: BbvaEntryTaxInput;
  normalized: NormalizedTaxInputs;
  vatProfile: BbvaVatProfile;
  matchedRuleId: string | null;
}): BbvaInvoiceMatchStatus {
  if (params.normalized.linkedInvoiceIds.length > 0) return "partial";
  const notRequired = isInvoiceNotRequiredByDefault({
    amount: params.entry.amount,
    type: params.entry.type,
    vatProfile: params.vatProfile,
    matchedRuleId: params.matchedRuleId,
    invoiceNotRequired: params.normalized.invoiceNotRequired,
    explicitInvoiceRequired: params.normalized.explicitInvoiceRequired,
  });
  return notRequired ? "not_required" : "unmatched";
}

function buildUnlinkedTaxResult(
  normalized: NormalizedTaxInputs,
  outcome: UnlinkedTaxOutcome,
): ComputedBbvaTax {
  return {
    reconciled: normalized.reconciled,
    invoiceNotRequired: outcome.invoiceNotRequired ?? normalized.invoiceNotRequired,
    invoiceDifferenceAccepted: false,
    invoiceMatchStatus: outcome.invoiceMatchStatus,
    linkedInvoicesTotalEur: 0,
    vatProfile: outcome.vatProfile,
    vatSource: outcome.vatSource,
    vatBaseEur: outcome.vatBaseEur,
    vatAmountEur: outcome.vatAmountEur,
    irpfAmountEur: outcome.irpfAmountEur,
    customBaseEur: outcome.customBaseEur ?? null,
    customVatEur: outcome.customVatEur ?? null,
    supplierNote: normalized.supplierNote,
    matchedRuleId: outcome.matchedRuleId ?? null,
    linkedInvoiceId: normalized.linkedInvoiceId,
    linkedInvoiceIds: normalized.linkedInvoiceIds,
    vatLines: [],
  };
}

function resolveManualOverrideTax(params: {
  entry: BbvaEntryTaxInput;
  persisted: PersistedBbvaTaxFields;
  normalized: NormalizedTaxInputs;
  grossOutflow: number;
}): ComputedBbvaTax | null {
  const { entry, persisted, normalized, grossOutflow } = params;

  if (normalized.customVatEur !== null) {
    const profile = persisted.manualVatProfile ?? "standard_21";
    const baseEur =
      normalized.customBaseEur ??
      roundCurrency(Math.max(0, grossOutflow - normalized.customVatEur));
    return buildUnlinkedTaxResult(normalized, {
      invoiceMatchStatus: resolveUnlinkedMatchStatus({
        entry,
        normalized,
        vatProfile: profile,
        matchedRuleId: null,
      }),
      vatProfile: profile,
      vatSource: "manual",
      vatBaseEur: baseEur,
      vatAmountEur: normalized.customVatEur,
      irpfAmountEur: 0,
      customBaseEur: normalized.customBaseEur,
      customVatEur: normalized.customVatEur,
    });
  }

  if (!persisted.manualVatProfile) {
    return null;
  }

  const calc = computeAmountsForVatProfile(grossOutflow, persisted.manualVatProfile);
  return buildUnlinkedTaxResult(normalized, {
    invoiceMatchStatus: resolveUnlinkedMatchStatus({
      entry,
      normalized,
      vatProfile: persisted.manualVatProfile,
      matchedRuleId: null,
    }),
    vatProfile: persisted.manualVatProfile,
    vatSource: "manual",
    vatBaseEur: calc.baseEur,
    vatAmountEur: calc.vatEur,
    irpfAmountEur: calc.irpfEur,
  });
}

function resolveRuleOrDefaultTax(params: {
  entry: BbvaEntryTaxInput;
  normalized: NormalizedTaxInputs;
  grossOutflow: number;
  userRules: readonly AdminVatRule[];
}): ComputedBbvaTax {
  const { entry, normalized, grossOutflow, userRules } = params;
  const orderedRules = [...userRules, ...BUILTIN_VAT_RULES].sort((a, b) => a.priority - b.priority);
  const matchedRule = orderedRules.find((rule) => matchesVatRule(entry.description, rule.pattern));
  const vatProfile: BbvaVatProfile = matchedRule ? matchedRule.vatProfile : "standard_21";
  const matchedRuleId = matchedRule ? matchedRule.id : null;
  const calc = computeAmountsForVatProfile(grossOutflow, vatProfile);

  return buildUnlinkedTaxResult(normalized, {
    invoiceMatchStatus: resolveUnlinkedMatchStatus({
      entry,
      normalized,
      vatProfile,
      matchedRuleId,
    }),
    vatProfile,
    vatSource: matchedRule ? "rule" : "default",
    vatBaseEur: calc.baseEur,
    vatAmountEur: calc.vatEur,
    irpfAmountEur: calc.irpfEur,
    matchedRuleId,
  });
}

/**
 * Resolves the effective VAT profile & amounts for a single BBVA entry following the strict
 * precision hierarchy:
 * 1. Linked real supplier invoice(s) (`invoice`) — supports 1:1, 1:N, and pro-rata N:1
 * 2. Manual override saved on the BBVA entry (`manual`)
 * 3. Legally exempt BBVA types (SS / salaries / taxes -> `exempt_0`)
 * 4. User-defined supplier rules, then built-in Spanish rules (`rule`)
 * 5. Fallback default (`standard_21` for expenses, `exempt_0` for deposits) (`default`)
 */
export function computeBbvaEntryTax(
  entry: BbvaEntryTaxInput,
  persisted: PersistedBbvaTaxFields,
  ...contextArgs: BbvaEntryTaxContextArgs
): ComputedBbvaTax {
  const [userRules = [], linkedInvoiceOrList, bbvaAmountsById] = contextArgs;
  const normalized = normalizeTaxInputs(persisted, linkedInvoiceOrList);

  // Positive inflows (deposits) do not contribute to IVA soportado
  if (entry.amount >= 0) {
    return buildUnlinkedTaxResult(normalized, {
      invoiceNotRequired: true,
      invoiceMatchStatus: "not_required",
      vatProfile: "exempt_0",
      vatSource: "default",
      vatBaseEur: 0,
      vatAmountEur: 0,
      irpfAmountEur: 0,
    });
  }

  const grossOutflow = roundCurrency(Math.abs(entry.amount));

  // Priority 1: Linked real supplier invoice(s) (1:1, 1:N, or pro-rata N:1)
  if (normalized.linkedList.length > 0) {
    return resolveLinkedInvoicesTax({
      entryId: entry.id,
      grossOutflow,
      linkedList: normalized.linkedList,
      linkedInvoiceId: normalized.linkedInvoiceId,
      linkedInvoiceIds: normalized.linkedInvoiceIds,
      invoiceDifferenceAccepted: normalized.invoiceDifferenceAccepted,
      customBaseEur: normalized.customBaseEur,
      customVatEur: normalized.customVatEur,
      supplierNote: normalized.supplierNote,
      bbvaAmountsById,
    });
  }

  // Priority 2: Explicit manual override (custom amounts or manual profile)
  const manualOverride = resolveManualOverrideTax({ entry, persisted, normalized, grossOutflow });
  if (manualOverride) {
    return manualOverride;
  }

  // Priority 3: Legally VAT-exempt BBVA categories (SS, salaries, taxes -> legally 0%, not estimated)
  if (LEGALLY_EXEMPT_BBVA_TYPES.has(entry.type)) {
    const requireInvoice = normalized.explicitInvoiceRequired;
    return buildUnlinkedTaxResult(normalized, {
      invoiceNotRequired: !requireInvoice,
      invoiceMatchStatus: requireInvoice ? "unmatched" : "not_required",
      vatProfile: "exempt_0",
      vatSource: "rule",
      vatBaseEur: grossOutflow,
      vatAmountEur: 0,
      irpfAmountEur: 0,
    });
  }

  // Priority 4 & 5: User/built-in supplier rules, then default 21% fallback
  return resolveRuleOrDefaultTax({ entry, normalized, grossOutflow, userRules });
}
