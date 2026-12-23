import type { SupplierInvoiceSuggestedBbva } from "@in-and-out/domain";
import type { Collection, ObjectId } from "mongodb";
import { normalizeLinkedIdArray } from "../vatCalculator.js";
import {
  DAY_MS,
  readOptionalString,
  readStringArray,
  toObjectIdIfValid,
  type BbvaCandidateDoc,
} from "./invoiceStorage.js";

export interface SuggestedMatchInvoiceInput {
  totalEur: number | null;
  invoiceDateMs: number | null;
  emailDateMs: number;
  supplierName: string | null;
  fromName: string;
}

interface MatchEvaluationContext {
  totalEur: number | null;
  refDateMs: number;
  maxDaysWindow: number;
  supplierTokens: readonly string[];
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function tokenizeSupplier(raw: string): string[] {
  return normalizeSearchText(raw)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(
      (token) =>
        token.length >= 4 &&
        !/^(?:slu|sl|sa|sau|spain|espana|malaga|madrid|facturas|info|gmail|hotmail)$/.test(token),
    );
}

function scoreAmountMatch(
  invoiceTotalEur: number | null,
  absBbvaAmount: number,
): { score: number; reason: string | null } | null {
  if (invoiceTotalEur === null || invoiceTotalEur <= 0) {
    return { score: 0, reason: null };
  }
  const diffEur = Math.abs(invoiceTotalEur - absBbvaAmount);
  if (diffEur <= 0.05) return { score: 70, reason: "Importe exacto" };
  if (diffEur <= 1.0) return { score: 35, reason: "Importe muy cercano" };
  return null;
}

function scoreDateProximity(diffDays: number): { score: number; reason: string | null } {
  if (diffDays <= 5) return { score: 10, reason: "Fecha próxima" };
  if (diffDays <= 10) return { score: 5, reason: null };
  return { score: 0, reason: null };
}

function evaluateBbvaCandidate(
  bbva: BbvaCandidateDoc,
  context: MatchEvaluationContext,
): SupplierInvoiceSuggestedBbva | null {
  if (bbva.amount >= 0) return null;
  const bbvaLinkedIds = normalizeLinkedIdArray(bbva.linkedInvoiceIds, bbva.linkedInvoiceId);
  if (bbvaLinkedIds.length > 0) return null;

  const diffDays = Math.abs(bbva.date - context.refDateMs) / DAY_MS;
  if (diffDays > context.maxDaysWindow) return null;

  const amountScore = scoreAmountMatch(context.totalEur, Math.abs(bbva.amount));
  if (!amountScore) return null;

  const reasons: string[] = [];
  let score = amountScore.score;
  if (amountScore.reason) reasons.push(amountScore.reason);

  const descNorm = normalizeSearchText(bbva.description);
  if (context.supplierTokens.some((token) => descNorm.includes(token))) {
    score += 25;
    reasons.push("Proveedor coincide");
  }

  const dateScore = scoreDateProximity(diffDays);
  score += dateScore.score;
  if (dateScore.reason) reasons.push(dateScore.reason);

  if (score < 45) return null;

  return {
    bbvaId: bbva.id,
    date: bbva.date,
    description: bbva.description,
    amount: bbva.amount,
    score,
    reason: reasons.join(" · "),
  };
}

/**
 * Suggests candidate negative BBVA entries matching a supplier invoice by amount, date, and supplier name.
 */
export function computeSuggestedBbvaMatches(
  invoice: SuggestedMatchInvoiceInput,
  bbvaDocs: readonly BbvaCandidateDoc[],
): SupplierInvoiceSuggestedBbva[] {
  const context: MatchEvaluationContext = {
    totalEur: invoice.totalEur,
    refDateMs: invoice.invoiceDateMs ?? invoice.emailDateMs,
    maxDaysWindow: invoice.invoiceDateMs ? 18 : 24,
    supplierTokens: tokenizeSupplier(`${invoice.supplierName ?? ""} ${invoice.fromName}`),
  };

  const candidates: SupplierInvoiceSuggestedBbva[] = [];
  for (const bbva of bbvaDocs) {
    const candidate = evaluateBbvaCandidate(bbva, context);
    if (candidate) candidates.push(candidate);
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 5);
}

async function detachInvoiceFromBbva(
  bbvaCol: Collection<Record<string, unknown>>,
  bbvaId: string,
  invoiceId: string,
): Promise<void> {
  const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
  if (!bbvaDoc) return;

  const remaining = normalizeLinkedIdArray(
    readStringArray(bbvaDoc.linkedInvoiceIds),
    readOptionalString(bbvaDoc.linkedInvoiceId),
  ).filter((invId) => invId !== invoiceId);

  await bbvaCol.updateOne(
    { _id: bbvaDoc._id },
    {
      $set: {
        linkedInvoiceIds: remaining,
        linkedInvoiceId: remaining[0] ?? null,
      },
    },
  );
}

async function attachInvoiceToBbva(
  bbvaCol: Collection<Record<string, unknown>>,
  bbvaId: string,
  invoiceId: string,
): Promise<void> {
  const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
  if (!bbvaDoc) return;

  const existingIds = readStringArray(bbvaDoc.linkedInvoiceIds) ?? [];
  const merged = normalizeLinkedIdArray(
    [...existingIds, invoiceId],
    readOptionalString(bbvaDoc.linkedInvoiceId),
  );

  await bbvaCol.updateOne(
    { _id: bbvaDoc._id },
    {
      $set: {
        linkedInvoiceIds: merged,
        linkedInvoiceId: merged[0] ?? null,
        reconciled: true,
        invoiceNotRequired: false,
      },
    },
  );
}

export async function syncBidirectionalBbvaLinks(params: {
  bbvaCol: Collection<Record<string, unknown>>;
  invoiceId: string;
  previousBbvaIds: readonly string[];
  nextBbvaIds: readonly string[];
}): Promise<void> {
  const removedBbvaIds = params.previousBbvaIds.filter((id) => !params.nextBbvaIds.includes(id));
  const addedBbvaIds = params.nextBbvaIds.filter((id) => !params.previousBbvaIds.includes(id));

  for (const bbvaId of removedBbvaIds) {
    await detachInvoiceFromBbva(params.bbvaCol, bbvaId, params.invoiceId);
  }
  for (const bbvaId of addedBbvaIds) {
    await attachInvoiceToBbva(params.bbvaCol, bbvaId, params.invoiceId);
  }
}
