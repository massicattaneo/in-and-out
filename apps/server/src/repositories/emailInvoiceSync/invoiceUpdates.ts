import {
  apiError,
  type AdminUpdateSupplierInvoiceInput,
  type ApiError,
  type SupplierInvoice,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { ObjectId, type Collection, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { normalizeLinkedIdArray } from "../vatCalculator.js";
import { syncBidirectionalBbvaLinks } from "./bbvaMatching.js";
import { normalizeSupplierInvoiceDoc } from "./invoiceNormalization.js";
import {
  computeQuarterKeyFromMs,
  fromMongoPromise,
  readNumberOrNow,
  readOptionalString,
  readStringArray,
  SUPPLIER_INVOICES_COLLECTION,
} from "./invoiceStorage.js";

const DIRECT_UPDATE_KEYS = [
  "status",
  "invoiceNumber",
  "supplierName",
  "supplierNif",
  "baseEur",
  "vatRate",
  "vatEur",
  "irpfEur",
  "totalEur",
  "vatProfile",
  "notes",
] as const;

function applyDirectScalarUpdates(
  input: AdminUpdateSupplierInvoiceInput,
  existing: Record<string, unknown>,
  setFields: Record<string, unknown>,
): void {
  for (const key of DIRECT_UPDATE_KEYS) {
    if (input[key] !== undefined) {
      setFields[key] = input[key];
    }
  }
  if (input.invoiceDateMs !== undefined) {
    setFields.invoiceDateMs = input.invoiceDateMs;
    const effectiveDate = input.invoiceDateMs ?? readNumberOrNow(existing.emailDateMs);
    setFields.quarterKey = computeQuarterKeyFromMs(effectiveDate);
  }
}

function resolveIrpfAmount(
  input: AdminUpdateSupplierInvoiceInput,
  existing: Record<string, unknown>,
): number {
  if (typeof input.irpfEur === "number") return input.irpfEur;
  if (typeof existing.irpfEur === "number") return existing.irpfEur;
  return 0;
}

function applyVatLinesUpdate(
  input: AdminUpdateSupplierInvoiceInput,
  existing: Record<string, unknown>,
  setFields: Record<string, unknown>,
): void {
  if (input.vatLines === undefined) return;
  const cleanLines: SupplierInvoiceVatLine[] = input.vatLines
    .filter((line) => line.baseEur > 0 || line.vatEur > 0)
    .map((line) => ({
      rate: line.rate,
      baseEur: Math.round(line.baseEur * 100) / 100,
      vatEur: Math.round(line.vatEur * 100) / 100,
    }));
  setFields.vatLines = cleanLines;
  if (cleanLines.length === 0) return;

  const sumBase = Math.round(cleanLines.reduce((acc, l) => acc + l.baseEur, 0) * 100) / 100;
  const sumVat = Math.round(cleanLines.reduce((acc, l) => acc + l.vatEur, 0) * 100) / 100;
  setFields.baseEur = sumBase;
  setFields.vatEur = sumVat;
  setFields.vatRate = cleanLines.length === 1 ? cleanLines[0]!.rate : null;
  if (input.totalEur === undefined) {
    const irpfVal = resolveIrpfAmount(input, existing);
    setFields.totalEur = Math.round((sumBase + sumVat - irpfVal) * 100) / 100;
  }
}

function resolveNextLinkedBbvaIds(input: AdminUpdateSupplierInvoiceInput): string[] {
  if (input.linkedBbvaIds !== undefined) {
    return normalizeLinkedIdArray(input.linkedBbvaIds, null);
  }
  return input.linkedBbvaId ? [input.linkedBbvaId] : [];
}

async function applyBbvaLinkUpdate(params: {
  bbvaCol: Collection<Record<string, unknown>>;
  input: AdminUpdateSupplierInvoiceInput;
  existing: Record<string, unknown>;
  setFields: Record<string, unknown>;
}): Promise<void> {
  const { bbvaCol, input, existing, setFields } = params;
  if (input.linkedBbvaIds === undefined && input.linkedBbvaId === undefined) return;

  const previousBbvaIds = normalizeLinkedIdArray(
    readStringArray(existing.linkedBbvaIds),
    readOptionalString(existing.linkedBbvaId),
  );
  const nextBbvaIds = resolveNextLinkedBbvaIds(input);

  await syncBidirectionalBbvaLinks({
    bbvaCol,
    invoiceId: input.id,
    previousBbvaIds,
    nextBbvaIds,
  });

  setFields.linkedBbvaIds = nextBbvaIds;
  setFields.linkedBbvaId = nextBbvaIds[0] ?? null;
  const shouldAutoConfirm =
    nextBbvaIds.length > 0 && input.status === undefined && existing.status === "pending_review";
  if (shouldAutoConfirm) {
    setFields.status = "confirmed";
  }
}

async function executeSupplierInvoiceUpdate(
  db: Db,
  input: AdminUpdateSupplierInvoiceInput,
): Promise<SupplierInvoice | null> {
  const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
  const bbvaCol = db.collection<Record<string, unknown>>("bbva");
  const invoiceOid = new ObjectId(input.id);

  const existing = await invoicesCol.findOne({ _id: invoiceOid });
  if (!existing) return null;

  const setFields: Record<string, unknown> = { updatedAt: Date.now() };
  applyDirectScalarUpdates(input, existing, setFields);
  applyVatLinesUpdate(input, existing, setFields);

  const nextBase = input.baseEur !== undefined ? input.baseEur : existing.baseEur;
  const nextTotal = input.totalEur !== undefined ? input.totalEur : existing.totalEur;
  if (typeof nextBase === "number" && typeof nextTotal === "number" && nextTotal > 0) {
    setFields.extractionStatus = "parsed";
  }

  await applyBbvaLinkUpdate({ bbvaCol, input, existing, setFields });

  await invoicesCol.updateOne({ _id: invoiceOid }, { $set: setFields });
  const updated = await invoicesCol.findOne({ _id: invoiceOid });
  return updated ? normalizeSupplierInvoiceDoc(updated) : null;
}

/**
 * Updates a supplier invoice's metadata, status, fiscal amounts, and bidirectional BBVA link.
 */
export function updateSupplierInvoice(
  db: Db,
  input: AdminUpdateSupplierInvoiceInput,
): ResultAsync<SupplierInvoice, ApiError> {
  if (!ObjectId.isValid(input.id)) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Identificador de factura no válido.",
      }),
    );
  }

  return fromMongoPromise(
    executeSupplierInvoiceUpdate(db, input),
    "Failed to update supplier invoice",
  ).andThen((updated) =>
    updated
      ? ResultAsync.fromSafePromise(Promise.resolve(updated))
      : errAsync(
          apiError({
            code: "NOT_FOUND",
            service: "adminFinance",
            message: "Factura recibida no encontrada.",
          }),
        ),
  );
}
