import {
  adminAutoReconcileResponseSchema,
  adminReconciliationOverviewResponseSchema,
  assertNever,
  centsToEur,
  eurToCents,
  roundCurrency,
  sumCurrency,
  type AdminAutoReconcileResponse,
  type AdminBbvaEntry,
  type AdminFinancePeriodInput,
  type AdminReconciliationOverviewResponse,
  type ApiError,
  type SupplierInvoice,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";
import { listAdminBbvaEntries, reclassifyAdminBbvaEntries } from "./adminFinance.js";
import {
  loadLearnedReconciliationPatterns,
  type LearnedReconciliationPattern,
} from "./bbvaReconciliation/learnedPatterns.js";
import {
  reconcileBbvaInvoiceGroup,
  unlinkBbvaInvoicePair,
} from "./bbvaReconciliation/reconciliationMutations.js";
import { DAY_MS } from "./bbvaReconciliation/subsetSearch.js";
import { computeReconciliationSuggestions } from "./bbvaReconciliation/suggestionEngine.js";
import {
  deduplicateSupplierInvoicesInPeriod,
  listSupplierInvoices,
} from "./emailInvoiceSync.js";

import {
  aggregateSupplierAnnualAudit,
  getSupplierAnnualAudit,
} from "./bbvaReconciliation/supplierAnnualAudit.js";

export {
  aggregateSupplierAnnualAudit,
  computeReconciliationSuggestions,
  getSupplierAnnualAudit,
  reconcileBbvaInvoiceGroup,
  unlinkBbvaInvoicePair,
};

/**
 * Deduplicates supplier invoices in the selected period, links all detected matches,
 * and recalculates BBVA tax/match classifications in a single 1-click operation.
 */
export function autoReconcileAdminPeriod(
  db: Db,
  input: AdminFinancePeriodInput,
): ResultAsync<AdminAutoReconcileResponse, ApiError> {
  return fromMongoPromise(
    deduplicateSupplierInvoicesInPeriod(db, input),
    "Failed to deduplicate supplier invoices",
  ).andThen((removedDuplicates) =>
    getAdminReconciliationOverview(db, input).andThen((overview) =>
      fromMongoPromise(
        (async () => {
          let linkedGroups = 0;
          for (const suggestion of overview.suggestions) {
            const res = await reconcileBbvaInvoiceGroup(db, {
              bbvaIds: suggestion.bbvaIds,
              invoiceIds: suggestion.invoiceIds,
              acceptDifference: suggestion.acceptDifference || undefined,
            });
            if (res.isOk()) linkedGroups += 1;
          }
          return linkedGroups;
        })(),
        "Failed to auto-link reconciliation suggestions",
      ).andThen((linkedGroups) =>
        reclassifyAdminBbvaEntries(db, input).map((reclassified) =>
          adminAutoReconcileResponseSchema.parse({
            removedDuplicates,
            linkedGroups,
            reclassifiedCount: reclassified.updated,
          }),
        ),
      ),
    ),
  );
}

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
  learnedPatterns: readonly LearnedReconciliationPattern[],
): AdminReconciliationOverviewResponse {
  const bbvaOutflows = bbvaItems.filter((e) => e.amount < 0);
  const activeInvoices = invoiceItems.filter(
    (i) => i.status !== "discarded" && i.status !== "missing_attachment" && Boolean(i.fileId),
  );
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
  const suggestions = computeReconciliationSuggestions(
    bbvaOutflows,
    activeInvoices,
    learnedPatterns,
  );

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

function computeYearInvoiceWindow(input: AdminFinancePeriodInput): {
  fromMs: number;
  toMs: number;
} {
  const startYear = new Date(input.fromMs).getUTCFullYear();
  const endYear = new Date(input.toMs).getUTCFullYear();
  return {
    fromMs: Date.UTC(startYear, 0, 1, 0, 0, 0) - 31 * DAY_MS,
    toMs: Date.UTC(endYear, 11, 31, 23, 59, 59, 999),
  };
}

/**
 * Loads the complete reconciliation overview for a period: BBVA outflows, full-year supplier
 * invoices (so delayed/grouped supplier payments >30 days apart match cleanly), suggestions, and KPIs.
 */
export function getAdminReconciliationOverview(
  db: Db,
  input: AdminFinancePeriodInput,
): ResultAsync<AdminReconciliationOverviewResponse, ApiError> {
  const invoiceWindow = computeYearInvoiceWindow(input);
  return ResultAsync.combine([
    listAdminBbvaEntries(db, input),
    listSupplierInvoices(db, invoiceWindow),
    fromMongoPromise(
      loadLearnedReconciliationPatterns(db),
      "Failed to load learned reconciliation patterns",
    ),
  ]).map(([bbvaRes, invoicesRes, learnedPatterns]) =>
    buildReconciliationOverview(input, bbvaRes.items, invoicesRes.items, learnedPatterns),
  );
}
