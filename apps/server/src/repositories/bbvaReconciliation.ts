import {
  adminReconciliationOverviewResponseSchema,
  assertNever,
  centsToEur,
  eurToCents,
  roundCurrency,
  sumCurrency,
  type AdminBbvaEntry,
  type AdminFinancePeriodInput,
  type AdminReconciliationOverviewResponse,
  type ApiError,
  type SupplierInvoice,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import { listAdminBbvaEntries } from "./adminFinance.js";
import {
  reconcileBbvaInvoiceGroup,
  unlinkBbvaInvoicePair,
} from "./bbvaReconciliation/reconciliationMutations.js";
import { DAY_MS } from "./bbvaReconciliation/subsetSearch.js";
import { computeReconciliationSuggestions } from "./bbvaReconciliation/suggestionEngine.js";
import { listSupplierInvoices } from "./emailInvoiceSync.js";

export { computeReconciliationSuggestions, reconcileBbvaInvoiceGroup, unlinkBbvaInvoicePair };

interface BbvaCoverageTotals {
  matchedCount: number;
  partialCount: number;
  unmatchedCount: number;
  notRequiredCount: number;
  unmatchedTotalCents: number;
  partialMissingTotalCents: number;
}

function summarizeBbvaOutflowCoverage(bbvaOutflows: readonly AdminBbvaEntry[]): BbvaCoverageTotals {
  let matchedCount = 0;
  let partialCount = 0;
  let unmatchedCount = 0;
  let notRequiredCount = 0;
  let unmatchedTotalCents = 0;
  let partialMissingTotalCents = 0;

  for (const entry of bbvaOutflows) {
    const absCents = eurToCents(Math.abs(entry.amount));
    switch (entry.invoiceMatchStatus) {
      case "matched":
        matchedCount += 1;
        break;
      case "partial":
        partialCount += 1;
        partialMissingTotalCents += Math.max(
          0,
          absCents - eurToCents(entry.linkedInvoicesTotalEur),
        );
        break;
      case "unmatched":
        unmatchedCount += 1;
        unmatchedTotalCents += absCents;
        break;
      case "not_required":
        notRequiredCount += 1;
        break;
      default:
        assertNever(entry.invoiceMatchStatus, "getAdminReconciliationOverview");
    }
  }

  return {
    matchedCount,
    partialCount,
    unmatchedCount,
    notRequiredCount,
    unmatchedTotalCents,
    partialMissingTotalCents,
  };
}

function buildReconciliationOverview(
  input: AdminFinancePeriodInput,
  bbvaItems: readonly AdminBbvaEntry[],
  invoiceItems: readonly SupplierInvoice[],
): AdminReconciliationOverviewResponse {
  const bbvaOutflows = bbvaItems.filter((e) => e.amount < 0);
  const activeInvoices = invoiceItems.filter((i) => i.status !== "discarded");
  const coverage = summarizeBbvaOutflowCoverage(bbvaOutflows);

  const totalOperationalExpenses =
    coverage.matchedCount + coverage.partialCount + coverage.unmatchedCount;
  const coveragePct =
    totalOperationalExpenses > 0
      ? roundCurrency((coverage.matchedCount / totalOperationalExpenses) * 100)
      : 100;

  // Invoices that belong to the selected period and are not yet linked to any BBVA entry
  const periodInvoices = activeInvoices.filter((inv) => {
    const refDate = inv.invoiceDateMs ?? inv.emailDateMs;
    return refDate >= input.fromMs && refDate <= input.toMs;
  });
  const unlinkedInvoices = periodInvoices.filter((inv) => inv.linkedBbvaIds.length === 0);
  const unlinkedInvoicesTotalEur = sumCurrency(unlinkedInvoices.map((inv) => inv.totalEur ?? 0));
  const suggestions = computeReconciliationSuggestions(bbvaOutflows, activeInvoices);

  return adminReconciliationOverviewResponseSchema.parse({
    bbvaEntries: bbvaOutflows,
    invoices: activeInvoices,
    suggestions,
    summary: {
      totalOperationalExpenses,
      matchedCount: coverage.matchedCount,
      partialCount: coverage.partialCount,
      unmatchedCount: coverage.unmatchedCount,
      notRequiredCount: coverage.notRequiredCount,
      unmatchedTotalEur: centsToEur(coverage.unmatchedTotalCents),
      partialMissingTotalEur: centsToEur(coverage.partialMissingTotalCents),
      coveragePct,
      unlinkedInvoicesCount: unlinkedInvoices.length,
      unlinkedInvoicesTotalEur,
    },
  });
}

/**
 * Loads the complete reconciliation overview for a period: BBVA outflows, nearby supplier invoices,
 * smart 1:1 / 1:N / N:1 suggestions, and coverage summary KPIs.
 */
export function getAdminReconciliationOverview(
  db: Db,
  input: AdminFinancePeriodInput,
): ResultAsync<AdminReconciliationOverviewResponse, ApiError> {
  return ResultAsync.combine([
    listAdminBbvaEntries(db, input),
    listSupplierInvoices(db, {
      fromMs: input.fromMs - 30 * DAY_MS,
      toMs: input.toMs + 30 * DAY_MS,
    }),
  ]).map(([bbvaRes, invoicesRes]) =>
    buildReconciliationOverview(input, bbvaRes.items, invoicesRes.items),
  );
}
