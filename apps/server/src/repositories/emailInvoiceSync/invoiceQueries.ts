import {
  adminListSupplierInvoicesResponseSchema,
  bbvaVatProfileSchema,
  type AdminListSupplierInvoicesInput,
  type AdminListSupplierInvoicesResponse,
  type ApiError,
  type SupplierInvoice,
  type SupplierInvoiceStatus,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { normalizeLinkedIdArray, type LinkedSupplierInvoiceTax } from "../vatCalculator.js";
import { computeSuggestedBbvaMatches } from "./bbvaMatching.js";
import { normalizeSupplierInvoiceDoc } from "./invoiceNormalization.js";
import {
  asIdString,
  DAY_MS,
  fromMongoPromise,
  readNumberOrNow,
  readOptionalNumber,
  readOptionalString,
  readStringArray,
  readStringOrEmpty,
  SUPPLIER_INVOICES_COLLECTION,
  type BbvaCandidateDoc,
} from "./invoiceStorage.js";

function toBbvaCandidateDoc(doc: Record<string, unknown>): BbvaCandidateDoc {
  const linkedInvoiceIds = normalizeLinkedIdArray(
    readStringArray(doc.linkedInvoiceIds),
    readOptionalString(doc.linkedInvoiceId),
  );
  return {
    id: asIdString(doc._id),
    date: typeof doc.date === "number" ? doc.date : 0,
    description: readStringOrEmpty(doc.description),
    amount: typeof doc.amount === "number" ? doc.amount : 0,
    linkedInvoiceId: linkedInvoiceIds[0] ?? null,
    linkedInvoiceIds,
  };
}

function buildInvoiceListItem(
  doc: Record<string, unknown>,
  bbvaCandidates: readonly BbvaCandidateDoc[],
): SupplierInvoice | null {
  const linkedBbvaIds = normalizeLinkedIdArray(
    readStringArray(doc.linkedBbvaIds),
    readOptionalString(doc.linkedBbvaId),
  );
  const status = (doc.status ?? "pending_review") as SupplierInvoiceStatus;
  const shouldSuggest = linkedBbvaIds.length === 0 && status !== "discarded";
  const suggestions = shouldSuggest
    ? computeSuggestedBbvaMatches(
        {
          totalEur: readOptionalNumber(doc.totalEur),
          invoiceDateMs: readOptionalNumber(doc.invoiceDateMs),
          emailDateMs: readNumberOrNow(doc.emailDateMs),
          supplierName: readOptionalString(doc.supplierName),
          fromName: readStringOrEmpty(doc.fromName),
        },
        bbvaCandidates,
      )
    : [];
  return normalizeSupplierInvoiceDoc(doc, suggestions);
}

function countInvoicesByStatus(allItems: readonly SupplierInvoice[]) {
  return {
    all: allItems.filter((item) => item.status !== "discarded").length,
    pendingReview: allItems.filter((item) => item.status === "pending_review").length,
    confirmed: allItems.filter((item) => item.status === "confirmed").length,
    unlinked: allItems.filter(
      (item) => item.status !== "discarded" && item.linkedBbvaIds.length === 0,
    ).length,
    missingAttachment: allItems.filter((item) => item.status === "missing_attachment").length,
    discarded: allItems.filter((item) => item.status === "discarded").length,
  };
}

function matchesInvoiceListFilter(
  item: SupplierInvoice,
  input: AdminListSupplierInvoicesInput,
): boolean {
  if (input.mailbox && item.mailbox !== input.mailbox) return false;
  if (input.status && item.status !== input.status) return false;
  if (input.unlinkedOnly && (item.linkedBbvaIds.length > 0 || item.status === "discarded")) {
    return false;
  }
  return true;
}

/**
 * Lists supplier invoices for the selected period with counts and live BBVA match suggestions.
 */
export function listSupplierInvoices(
  db: Db,
  input: AdminListSupplierInvoicesInput,
): ResultAsync<AdminListSupplierInvoicesResponse, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db
        .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
        .find({
          $or: [
            { invoiceDateMs: { $gte: input.fromMs, $lte: input.toMs } },
            {
              invoiceDateMs: null,
              emailDateMs: { $gte: input.fromMs, $lte: input.toMs },
            },
          ],
        })
        .sort({ invoiceDateMs: -1, emailDateMs: -1 })
        .toArray(),
      db
        .collection<Record<string, unknown>>("bbva")
        .find({
          date: {
            $gte: input.fromMs - 20 * DAY_MS,
            $lte: input.toMs + 20 * DAY_MS,
          },
          amount: { $lt: 0 },
        })
        .project({
          _id: 1,
          date: 1,
          description: 1,
          amount: 1,
          linkedInvoiceId: 1,
          linkedInvoiceIds: 1,
        })
        .toArray(),
    ]),
    "Failed to list supplier invoices",
  ).map(([docs, rawBbva]) => {
    const bbvaCandidates = rawBbva
      .map(toBbvaCandidateDoc)
      .filter((entry) => Boolean(entry.id) && entry.amount < 0);

    const allItems = docs
      .map((doc) => buildInvoiceListItem(doc, bbvaCandidates))
      .filter((item): item is SupplierInvoice => item !== null);

    return adminListSupplierInvoicesResponseSchema.parse({
      items: allItems.filter((item) => matchesInvoiceListFilter(item, input)),
      counts: countInvoicesByStatus(allItems),
    });
  });
}

function toLinkedSupplierInvoiceTax(doc: Record<string, unknown>): LinkedSupplierInvoiceTax | null {
  const id = asIdString(doc._id);
  if (!id || typeof doc.baseEur !== "number" || typeof doc.vatEur !== "number") {
    return null;
  }

  const linkedBbvaIds = normalizeLinkedIdArray(
    readStringArray(doc.linkedBbvaIds),
    readOptionalString(doc.linkedBbvaId),
  );
  const parsedProfile = bbvaVatProfileSchema.safeParse(doc.vatProfile);

  return {
    id,
    vatProfile: parsedProfile.success ? parsedProfile.data : "standard_21",
    baseEur: doc.baseEur,
    vatEur: doc.vatEur,
    irpfEur: typeof doc.irpfEur === "number" ? doc.irpfEur : 0,
    totalEur: typeof doc.totalEur === "number" ? doc.totalEur : undefined,
    vatLines: Array.isArray(doc.vatLines) ? (doc.vatLines as SupplierInvoiceVatLine[]) : [],
    linkedBbvaIds,
  };
}

/**
 * Loads linked supplier invoice tax payloads by ID so Plan 1's `computeBbvaEntryTax`
 * uses exact invoice base/VAT/IRPF values (`vatSource: "invoice"`).
 */
export async function loadLinkedSupplierInvoicesMap(
  db: Db,
  linkedInvoiceIds: readonly string[],
): Promise<Map<string, LinkedSupplierInvoiceTax>> {
  const map = new Map<string, LinkedSupplierInvoiceTax>();
  const validObjectIds = Array.from(new Set(linkedInvoiceIds))
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  if (validObjectIds.length === 0) return map;

  const docs = await db
    .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
    .find(
      { _id: { $in: validObjectIds }, status: { $ne: "discarded" } },
      {
        projection: {
          _id: 1,
          vatProfile: 1,
          baseEur: 1,
          vatEur: 1,
          irpfEur: 1,
          totalEur: 1,
          vatLines: 1,
          linkedBbvaId: 1,
          linkedBbvaIds: 1,
        },
      },
    )
    .toArray();

  for (const doc of docs) {
    const entry = toLinkedSupplierInvoiceTax(doc);
    if (entry) map.set(entry.id, entry);
  }

  return map;
}
