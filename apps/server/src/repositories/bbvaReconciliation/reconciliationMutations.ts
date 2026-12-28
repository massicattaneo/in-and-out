import {
  adminReconcileMutationResponseSchema,
  apiError,
  type AdminReconcileGroupInput,
  type AdminReconcileMutationResponse,
  type AdminUnlinkReconciliationPairInput,
  type ApiError,
} from "@in-and-out/domain";
import { ObjectId, type Collection, type Db } from "mongodb";
import { errAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { SUPPLIER_INVOICES_COLLECTION } from "../emailInvoiceSync.js";
import { normalizeLinkedIdArray } from "../vatCalculator.js";

type DocumentCollection = Collection<Record<string, unknown>>;

interface BbvaLinkSnapshot {
  _id: unknown;
  linkedInvoiceIds: string[];
  linkedInvoiceId: string | null;
  reconciled: boolean;
  invoiceNotRequired: boolean;
  invoiceDifferenceAccepted: boolean;
}

function toObjectIdIfValid(id: string): ObjectId | string {
  return ObjectId.isValid(id) ? new ObjectId(id) : id;
}

function extractStringIds(raw: unknown): string[] | undefined {
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : undefined;
}

function extractOptionalString(raw: unknown): string | null {
  return typeof raw === "string" ? raw : null;
}

function deduplicateTrimmedIds(ids: readonly string[]): string[] {
  return Array.from(new Set(ids.map((s) => s.trim()).filter(Boolean)));
}

async function linkBbvaEntryToInvoices(params: {
  bbvaCol: DocumentCollection;
  bbvaId: string;
  invoiceIds: readonly string[];
  acceptDifference: boolean;
  snapshots: BbvaLinkSnapshot[];
}): Promise<void> {
  const { bbvaCol, bbvaId, invoiceIds, acceptDifference, snapshots } = params;
  const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
  if (!bbvaDoc) return;

  const previousInvoiceIds = normalizeLinkedIdArray(
    extractStringIds(bbvaDoc.linkedInvoiceIds),
    extractOptionalString(bbvaDoc.linkedInvoiceId),
  );
  const mergedInvoiceIds = normalizeLinkedIdArray(
    [...previousInvoiceIds, ...invoiceIds],
    previousInvoiceIds[0] ?? null,
  );

  snapshots.push({
    _id: bbvaDoc._id,
    linkedInvoiceIds: previousInvoiceIds,
    linkedInvoiceId: previousInvoiceIds[0] ?? null,
    reconciled: bbvaDoc.reconciled === true,
    invoiceNotRequired: bbvaDoc.invoiceNotRequired === true,
    invoiceDifferenceAccepted: bbvaDoc.invoiceDifferenceAccepted === true,
  });

  await bbvaCol.updateOne(
    { _id: bbvaDoc._id },
    {
      $set: {
        linkedInvoiceIds: mergedInvoiceIds,
        linkedInvoiceId: mergedInvoiceIds[0] ?? null,
        reconciled: true,
        invoiceNotRequired: false,
        ...(acceptDifference ? { invoiceDifferenceAccepted: true } : {}),
      },
    },
  );
}

async function linkInvoiceToBbvaEntries(params: {
  invoicesCol: DocumentCollection;
  invoiceId: string;
  bbvaIds: readonly string[];
  now: number;
}): Promise<void> {
  const { invoicesCol, invoiceId, bbvaIds, now } = params;
  const invDoc = await invoicesCol.findOne({ _id: toObjectIdIfValid(invoiceId) as ObjectId });
  if (!invDoc) return;

  const mergedBbvaIds = normalizeLinkedIdArray(
    [...(extractStringIds(invDoc.linkedBbvaIds) ?? []), ...bbvaIds],
    extractOptionalString(invDoc.linkedBbvaId),
  );
  const setFields: Record<string, unknown> = {
    linkedBbvaIds: mergedBbvaIds,
    linkedBbvaId: mergedBbvaIds[0] ?? null,
    updatedAt: now,
  };
  if (invDoc.status === "pending_review") {
    setFields.status = "confirmed";
  }

  await invoicesCol.updateOne({ _id: invDoc._id }, { $set: setFields });
}

async function rollbackBbvaLinkSnapshots(
  bbvaCol: DocumentCollection,
  snapshots: readonly BbvaLinkSnapshot[],
): Promise<void> {
  for (const snap of snapshots) {
    await bbvaCol
      .updateOne(
        { _id: snap._id as ObjectId },
        {
          $set: {
            linkedInvoiceIds: snap.linkedInvoiceIds,
            linkedInvoiceId: snap.linkedInvoiceId,
            reconciled: snap.reconciled,
            invoiceNotRequired: snap.invoiceNotRequired,
            invoiceDifferenceAccepted: snap.invoiceDifferenceAccepted,
          },
        },
      )
      .catch(() => {});
  }
}

async function executeReconcileGroup(params: {
  db: Db;
  uniqueBbvaIds: readonly string[];
  uniqueInvoiceIds: readonly string[];
  acceptDifference: boolean;
  now: number;
}): Promise<AdminReconcileMutationResponse> {
  const { db, uniqueBbvaIds, uniqueInvoiceIds, acceptDifference, now } = params;
  const bbvaCol = db.collection<Record<string, unknown>>("bbva");
  const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
  const snapshots: BbvaLinkSnapshot[] = [];

  try {
    for (const bbvaId of uniqueBbvaIds) {
      await linkBbvaEntryToInvoices({
        bbvaCol,
        bbvaId,
        invoiceIds: uniqueInvoiceIds,
        acceptDifference,
        snapshots,
      });
    }
    for (const invoiceId of uniqueInvoiceIds) {
      await linkInvoiceToBbvaEntries({ invoicesCol, invoiceId, bbvaIds: uniqueBbvaIds, now });
    }
  } catch (err) {
    // Compensating rollback for BBVA updates if invoice linking fails mid-flight
    await rollbackBbvaLinkSnapshots(bbvaCol, snapshots);
    throw err;
  }

  return adminReconcileMutationResponseSchema.parse({
    linkedPairs: uniqueBbvaIds.length * uniqueInvoiceIds.length,
  });
}

/**
 * Bidirectionally links a group of BBVA entries (`bbvaIds`) with a group of supplier invoices (`invoiceIds`).
 * Supports 1:1, 1:N, N:1, and M:N without wiping unrelated links, with compensating rollback
 * on partial failure (MongoDB 3.6 has no multi-document transactions).
 */
export function reconcileBbvaInvoiceGroup(
  db: Db,
  input: AdminReconcileGroupInput,
  nowMs?: number,
): ResultAsync<AdminReconcileMutationResponse, ApiError> {
  const uniqueBbvaIds = deduplicateTrimmedIds(input.bbvaIds);
  const uniqueInvoiceIds = deduplicateTrimmedIds(input.invoiceIds);

  if (uniqueBbvaIds.length === 0 || uniqueInvoiceIds.length === 0) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Debes seleccionar al menos un movimiento BBVA y una factura.",
      }),
    );
  }

  return fromMongoPromise(
    executeReconcileGroup({
      db,
      uniqueBbvaIds,
      uniqueInvoiceIds,
      acceptDifference: input.acceptDifference === true,
      now: nowMs ?? Date.now(),
    }),
    "Failed to reconcile BBVA entries with supplier invoices",
  );
}

async function unlinkInvoiceFromBbvaDoc(
  bbvaCol: DocumentCollection,
  bbvaId: string,
  invoiceId: string,
): Promise<void> {
  const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
  if (!bbvaDoc) return;

  const remaining = normalizeLinkedIdArray(
    extractStringIds(bbvaDoc.linkedInvoiceIds),
    extractOptionalString(bbvaDoc.linkedInvoiceId),
  ).filter((id) => id !== invoiceId);

  await bbvaCol.updateOne(
    { _id: bbvaDoc._id },
    {
      $set: {
        linkedInvoiceIds: remaining,
        linkedInvoiceId: remaining[0] ?? null,
        invoiceDifferenceAccepted: false,
      },
    },
  );
}

async function unlinkBbvaFromInvoiceDoc(params: {
  invoicesCol: DocumentCollection;
  invoiceId: string;
  bbvaId: string;
  now: number;
}): Promise<void> {
  const { invoicesCol, invoiceId, bbvaId, now } = params;
  const invDoc = await invoicesCol.findOne({ _id: toObjectIdIfValid(invoiceId) as ObjectId });
  if (!invDoc) return;

  const remaining = normalizeLinkedIdArray(
    extractStringIds(invDoc.linkedBbvaIds),
    extractOptionalString(invDoc.linkedBbvaId),
  ).filter((id) => id !== bbvaId);

  await invoicesCol.updateOne(
    { _id: invDoc._id },
    { $set: { linkedBbvaIds: remaining, linkedBbvaId: remaining[0] ?? null, updatedAt: now } },
  );
}

/**
 * Bidirectionally removes a single (bbvaId, invoiceId) link without disturbing other links on either record.
 */
export function unlinkBbvaInvoicePair(
  db: Db,
  input: AdminUnlinkReconciliationPairInput,
  nowMs?: number,
): ResultAsync<AdminReconcileMutationResponse, ApiError> {
  return fromMongoPromise(
    (async () => {
      const bbvaCol = db.collection<Record<string, unknown>>("bbva");
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const now = nowMs ?? Date.now();

      await unlinkInvoiceFromBbvaDoc(bbvaCol, input.bbvaId, input.invoiceId);
      await unlinkBbvaFromInvoiceDoc({
        invoicesCol,
        invoiceId: input.invoiceId,
        bbvaId: input.bbvaId,
        now,
      });

      return adminReconcileMutationResponseSchema.parse({ linkedPairs: 1 });
    })(),
    "Failed to unlink BBVA entry and supplier invoice",
  );
}
