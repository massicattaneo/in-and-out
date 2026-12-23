import {
  adminBenefitsResponseSchema,
  allocateProRataCents,
  centsToEur,
  eurToCents,
  roundCurrency,
  type AdminBbvaEntry,
  type AdminBenefitsInput,
  type AdminBenefitsResponse,
  type ApiError,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { normalizeBbvaDoc } from "./bbvaNormalization.js";
import {
  normalizeCashRow,
  normalizeCenterInfo,
  type FinanceCashRow,
  type FinanceCenterInfo,
} from "./cashNormalization.js";
import { BANK_DEPOSIT_DESCRIPTION } from "./mongoFilters.js";

/**
 * Pure server-side port of legacy `BenefitsPreview` allocating online revenue and BBVA expenses
 * proportionally across physical active centers by physical revenue share (safely handling zero revenue).
 */
export function computeBenefitsPreviewData(params: {
  centers: readonly FinanceCenterInfo[];
  bbva: readonly AdminBbvaEntry[];
  cash: readonly FinanceCashRow[];
  onlyEmitted: boolean;
}): AdminBenefitsResponse {
  const { centers, bbva, cash, onlyEmitted } = params;

  const declared = cash
    .filter((item) => item.description !== BANK_DEPOSIT_DESCRIPTION)
    .filter((item) => (onlyEmitted ? Boolean(item.billNumber) : true));

  const negativeExpensesCents = bbva
    .filter((item) => item.type !== "generic-deposit" && item.amount < 0)
    .reduce((acc, item) => acc + eurToCents(item.amount), 0);

  const nonPhysicalCenters = centers.filter((c) => !c.physical && !c.closed);
  const nonPhysicalIds = new Set(nonPhysicalCenters.map((c) => c.id));
  const totalOnlineRevenueCents = declared
    .filter((item) => nonPhysicalIds.has(item.user))
    .reduce((acc, item) => acc + eurToCents(item.amount), 0);

  const physicalCenters = centers.filter((c) => c.physical && !c.closed);
  const directCentsByCenter = physicalCenters.map((center) =>
    declared
      .filter((item) => item.user === center.id)
      .reduce((sum, item) => sum + eurToCents(item.amount), 0),
  );
  const totalPhysicalRevenueCents = directCentsByCenter.reduce((acc, cents) => acc + cents, 0);

  // Largest-remainder cent allocation guarantees exact conservation across all centers.
  const weights = directCentsByCenter.map((cents) => Math.max(0, cents));
  const allocatedOnlineCentsByCenter = allocateProRataCents(totalOnlineRevenueCents, weights);
  const allocatedExpensesCentsByCenter = allocateProRataCents(negativeExpensesCents, weights);

  const centerRows = physicalCenters.map((center, index) => {
    const directCents = directCentsByCenter[index] ?? 0;
    const allocatedOnlineCents = allocatedOnlineCentsByCenter[index] ?? 0;
    const allocatedExpensesCents = allocatedExpensesCentsByCenter[index] ?? 0;
    const share = totalPhysicalRevenueCents > 0 ? directCents / totalPhysicalRevenueCents : 0;

    return {
      centerId: center.id,
      label: center.label,
      directRevenueEur: centsToEur(directCents),
      sharePct: roundCurrency(share * 100),
      allocatedOnlineEur: centsToEur(allocatedOnlineCents),
      allocatedExpensesEur: centsToEur(allocatedExpensesCents),
      netProfitEur: centsToEur(directCents + allocatedOnlineCents + allocatedExpensesCents),
    };
  });

  return adminBenefitsResponseSchema.parse({
    centers: centerRows,
    totalPhysicalRevenueEur: centsToEur(totalPhysicalRevenueCents),
    totalOnlineRevenueEur: centsToEur(totalOnlineRevenueCents),
    totalExpensesEur: centsToEur(-negativeExpensesCents),
    totalNetProfitEur: centsToEur(
      totalPhysicalRevenueCents + totalOnlineRevenueCents + negativeExpensesCents,
    ),
  });
}

export function getAdminBenefitsPreview(
  db: Db,
  input: AdminBenefitsInput,
): ResultAsync<AdminBenefitsResponse, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection<Record<string, unknown>>("centers").find({}).toArray(),
      db
        .collection<Record<string, unknown>>("bbva")
        .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
        .toArray(),
      db
        .collection<Record<string, unknown>>("cash")
        .find({ date: { $gte: input.fromMs, $lte: input.toMs } })
        .toArray(),
    ]),
    "Failed to compute benefits preview",
  ).map(([centerDocs, bbvaDocs, cashDocs]) => {
    const centers = centerDocs
      .map(normalizeCenterInfo)
      .filter((item): item is FinanceCenterInfo => item !== null);
    const bbva = bbvaDocs
      .map((doc) => normalizeBbvaDoc(doc))
      .filter((item): item is AdminBbvaEntry => item !== null);
    const cash = cashDocs
      .map(normalizeCashRow)
      .filter((item): item is FinanceCashRow => item !== null);

    return computeBenefitsPreviewData({
      centers,
      bbva,
      cash,
      onlyEmitted: input.onlyEmitted,
    });
  });
}
