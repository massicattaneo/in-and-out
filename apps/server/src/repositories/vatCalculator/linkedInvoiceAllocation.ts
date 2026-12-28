import {
  allocateProRataCents,
  centsToEur,
  eurToCents,
  roundCurrency,
  type BbvaInvoiceMatchStatus,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import type { ComputedBbvaTax, LinkedSupplierInvoiceTax } from "./bbvaTaxTypes.js";

interface PeerAllocationContext {
  isMultiPeer: boolean;
  allocateCents: (totalCents: number) => number;
}

interface VatLineCentsTotals {
  baseCents: number;
  vatCents: number;
}

export interface LinkedInvoicesTaxParams {
  entryId: string | undefined;
  grossOutflow: number;
  linkedList: readonly LinkedSupplierInvoiceTax[];
  linkedInvoiceId: string | null;
  linkedInvoiceIds: string[];
  invoiceDifferenceAccepted: boolean;
  customBaseEur: number | null;
  customVatEur: number | null;
  supplierNote: string | null;
  bbvaAmountsById?: ReadonlyMap<string, number>;
}

export function normalizeLinkedIdArray(
  list: readonly string[] | undefined | null,
  legacySingle: string | null | undefined,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(list)) {
    for (const id of list) {
      const trimmed = typeof id === "string" ? id.trim() : "";
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  const single = typeof legacySingle === "string" ? legacySingle.trim() : "";
  if (single && !seen.has(single)) {
    seen.add(single);
    out.push(single);
  }
  return out;
}

/**
 * Resolves a deterministic Hamilton largest-remainder cent allocator for an invoice
 * linked to one or more BBVA bank entries (N:1 pro-rata reconciliation).
 * When all peer BBVA entries evaluate this function against the same `bbvaAmountsById`,
 * their allocated cents sum to the exact invoice total with zero 1-cent drift.
 */
function buildInvoicePeerAllocator(
  inv: LinkedSupplierInvoiceTax,
  entryId: string | undefined,
  grossOutflow: number,
  bbvaAmountsById?: ReadonlyMap<string, number>,
): PeerAllocationContext {
  const peerBbvaIds = inv.linkedBbvaIds ?? [];
  if (peerBbvaIds.length <= 1) {
    return { isMultiPeer: false, allocateCents: (totalCents) => totalCents };
  }

  const orderedPeers = [...peerBbvaIds].sort((a, b) => a.localeCompare(b));
  const peerIdx = entryId ? orderedPeers.indexOf(entryId) : -1;
  if (peerIdx === -1) {
    const fallbackShare = 1 / peerBbvaIds.length;
    return {
      isMultiPeer: true,
      allocateCents: (totalCents) => Math.round(totalCents * fallbackShare),
    };
  }

  const weights = orderedPeers.map((peerId) => {
    const peerAmt = bbvaAmountsById?.get(peerId);
    if (typeof peerAmt === "number" && Number.isFinite(peerAmt) && Math.abs(peerAmt) > 0) {
      return eurToCents(Math.abs(peerAmt));
    }
    return peerId === entryId && grossOutflow > 0 ? eurToCents(grossOutflow) : 0;
  });
  const effectiveWeights = weights.every((weight) => weight > 0)
    ? weights
    : orderedPeers.map(() => 1);
  return {
    isMultiPeer: true,
    allocateCents: (totalCents) => allocateProRataCents(totalCents, effectiveWeights)[peerIdx] ?? 0,
  };
}

function resolveInvoiceTotalCents(invoice: LinkedSupplierInvoiceTax): number {
  if (typeof invoice.totalEur === "number" && Number.isFinite(invoice.totalEur)) {
    return eurToCents(invoice.totalEur);
  }
  return eurToCents(invoice.baseEur) + eurToCents(invoice.vatEur) - eurToCents(invoice.irpfEur);
}

function inferFallbackVatRate(invoice: LinkedSupplierInvoiceTax): number {
  if (invoice.baseEur > 0) {
    return Math.round((invoice.vatEur / invoice.baseEur) * 100);
  }
  return invoice.vatProfile === "exempt_0" || invoice.vatProfile === "intra_eu_isp" ? 0 : 21;
}

function extractInvoiceVatLines(
  invoice: LinkedSupplierInvoiceTax,
): readonly SupplierInvoiceVatLine[] {
  if (invoice.vatLines && invoice.vatLines.length > 0) {
    return invoice.vatLines;
  }
  if (invoice.baseEur <= 0 && invoice.vatEur <= 0) {
    return [];
  }
  return [
    {
      rate: inferFallbackVatRate(invoice),
      baseEur: invoice.baseEur,
      vatEur: invoice.vatEur,
    },
  ];
}

function mergeAllocatedVatLines(
  lines: readonly SupplierInvoiceVatLine[],
  allocateCents: (totalCents: number) => number,
  mergedVatLinesByRate: Map<number, VatLineCentsTotals>,
): void {
  for (const line of lines) {
    const prev = mergedVatLinesByRate.get(line.rate) ?? { baseCents: 0, vatCents: 0 };
    mergedVatLinesByRate.set(line.rate, {
      baseCents: prev.baseCents + allocateCents(eurToCents(line.baseEur)),
      vatCents: prev.vatCents + allocateCents(eurToCents(line.vatEur)),
    });
  }
}

function formatMergedVatLines(
  linkedList: readonly LinkedSupplierInvoiceTax[],
  hasMultiPeerSplit: boolean,
  mergedVatLinesByRate: ReadonlyMap<number, VatLineCentsTotals>,
): SupplierInvoiceVatLine[] {
  const firstInvoice = linkedList[0]!;
  const canKeepOriginalVatLines =
    !hasMultiPeerSplit && linkedList.length === 1 && (firstInvoice.vatLines?.length ?? 0) <= 1;
  if (canKeepOriginalVatLines) {
    return firstInvoice.vatLines ?? [];
  }
  return Array.from(mergedVatLinesByRate.entries())
    .map(([rate, totals]) => ({
      rate,
      baseEur: centsToEur(totals.baseCents),
      vatEur: centsToEur(totals.vatCents),
    }))
    .sort((a, b) => b.rate - a.rate);
}

export function resolveLinkedInvoicesTax(params: LinkedInvoicesTaxParams): ComputedBbvaTax {
  let totalBaseCents = 0;
  let totalVatCents = 0;
  let totalIrpfCents = 0;
  let allocatedInvoicesTotalCents = 0;
  let hasMultiPeerSplit = false;
  const mergedVatLinesByRate = new Map<number, VatLineCentsTotals>();

  for (const inv of params.linkedList) {
    const peerAlloc = buildInvoicePeerAllocator(
      inv,
      params.entryId,
      params.grossOutflow,
      params.bbvaAmountsById,
    );
    if (peerAlloc.isMultiPeer) {
      hasMultiPeerSplit = true;
    }

    totalBaseCents += peerAlloc.allocateCents(eurToCents(inv.baseEur));
    totalVatCents += peerAlloc.allocateCents(eurToCents(inv.vatEur));
    totalIrpfCents += peerAlloc.allocateCents(eurToCents(inv.irpfEur));
    allocatedInvoicesTotalCents += peerAlloc.allocateCents(resolveInvoiceTotalCents(inv));

    mergeAllocatedVatLines(
      extractInvoiceVatLines(inv),
      peerAlloc.allocateCents,
      mergedVatLinesByRate,
    );
  }

  const roundedAllocatedTotal = centsToEur(allocatedInvoicesTotalCents);
  const diffEur = roundCurrency(Math.abs(params.grossOutflow - roundedAllocatedTotal));
  const invoiceMatchStatus: BbvaInvoiceMatchStatus =
    diffEur <= 0.5 || params.invoiceDifferenceAccepted ? "matched" : "partial";

  return {
    reconciled: true,
    invoiceNotRequired: false,
    invoiceDifferenceAccepted: params.invoiceDifferenceAccepted,
    invoiceMatchStatus,
    linkedInvoicesTotalEur: roundedAllocatedTotal,
    vatProfile: params.linkedList[0]!.vatProfile,
    vatSource: "invoice",
    vatBaseEur: centsToEur(totalBaseCents),
    vatAmountEur: centsToEur(totalVatCents),
    irpfAmountEur: centsToEur(totalIrpfCents),
    customBaseEur: params.customBaseEur,
    customVatEur: params.customVatEur,
    supplierNote: params.supplierNote,
    matchedRuleId: null,
    linkedInvoiceId: params.linkedInvoiceId,
    linkedInvoiceIds: params.linkedInvoiceIds,
    vatLines: formatMergedVatLines(params.linkedList, hasMultiPeerSplit, mergedVatLinesByRate),
  };
}
