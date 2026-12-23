import {
  apiError,
  desktopClientBillDaySchema,
  desktopSaveClientBillResponseSchema,
  roundCurrency,
  type ApiError,
  type DesktopBillInfo,
  type DesktopSaveClientBillInput,
  type DesktopSaveClientBillResponse,
  type LegacyCenterId,
} from "@in-and-out/domain";
import type { Db, Document, WithId } from "mongodb";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import type { BillTokenService } from "../../pdf/billToken.js";
import type { BillPdfLineItem } from "../../pdf/createBillPdf.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { getMadridDayRange } from "../booking.js";
import {
  buildClientIdMatch,
  buildMongoIdFilter,
  buildSignedBillPdfDownloadPath,
  buildSignedBillPdfViewPath,
  hasCompleteBillRecipient,
  normalizeBillNumber,
  normalizeBillRecipient,
  normalizeCenterId,
  readFiniteAmount,
  trimBillRecipient,
} from "./billNormalization.js";
import { generateNextBillNumberForCenter } from "./billNumberSequence.js";

export interface ClientBillPdfData {
  billNumber: string;
  dateStr: string;
  billInfo: DesktopBillInfo;
  items: BillPdfLineItem[];
  totalAmountEur: number;
}

interface PersistDayBillParams {
  db: Db;
  cleanClientId: string;
  input: DesktopSaveClientBillInput;
  entries: readonly WithId<Document>[];
  dayStartMs: number;
  billNumber: string;
  primaryCenterId: LegacyCenterId;
  billTokens: BillTokenService;
}

function summarizeDayEntries(
  entries: readonly Record<string, unknown>[],
  dayStartMs: number,
): { totalAmountEur: number; earliestMs: number } {
  let totalAmountEur = 0;
  let earliestMs = Number.POSITIVE_INFINITY;

  for (const row of entries) {
    const amount = readFiniteAmount(row.amount);
    const ts = typeof row.date === "number" && Number.isFinite(row.date) ? row.date : dayStartMs;
    totalAmountEur = roundCurrency(totalAmountEur + amount);
    earliestMs = Math.min(earliestMs, ts);
  }

  return {
    totalAmountEur,
    earliestMs: Number.isFinite(earliestMs) ? earliestMs : dayStartMs,
  };
}

function resolveBillNumberForEntries(
  db: Db,
  entries: readonly WithId<Document>[],
  primaryCenterId: LegacyCenterId,
): ResultAsync<string, ApiError> {
  const existingBillNumber = entries
    .map((entry) => normalizeBillNumber((entry as Record<string, unknown>).billNumber))
    .find((value): value is string => Boolean(value));

  return existingBillNumber
    ? okAsync(existingBillNumber)
    : fromMongoPromise(
        generateNextBillNumberForCenter(db, primaryCenterId),
        "Failed to generate sequential invoice number",
      );
}

function persistDayBillEntries(
  params: PersistDayBillParams,
): ResultAsync<DesktopSaveClientBillResponse, ApiError> {
  const { db, cleanClientId, input, entries, dayStartMs, billNumber, primaryCenterId, billTokens } =
    params;
  const billInfo = trimBillRecipient(input.billInfo);
  const entryIds = entries.map((entry) => entry._id);

  return fromMongoPromise(
    db
      .collection("cash")
      .updateMany({ _id: { $in: entryIds } }, { $set: { billNumber, billInfo } }),
    "Failed to persist invoice details",
  ).map(() => {
    const token = billTokens.signToken(cleanClientId, input.dateStr);
    const previewPath = buildSignedBillPdfViewPath(cleanClientId, input.dateStr, token);
    const downloadPath = buildSignedBillPdfDownloadPath(cleanClientId, input.dateStr, token);
    const { totalAmountEur, earliestMs } = summarizeDayEntries(entries, dayStartMs);

    const day = desktopClientBillDaySchema.parse({
      dateStr: input.dateStr,
      timestampMs: earliestMs,
      totalAmountEur,
      billNumber,
      billInfo,
      entriesCount: entries.length,
      centerId: primaryCenterId,
      previewPath,
    });

    return desktopSaveClientBillResponseSchema.parse({
      day,
      previewPath,
      downloadPath,
    });
  });
}

/** Saves/updates `billInfo` and assigns a sequential `billNumber` (if missing) for a client's day. */
export function saveDesktopClientBill(
  db: Db,
  input: DesktopSaveClientBillInput,
  options: { billTokens: BillTokenService },
): ResultAsync<DesktopSaveClientBillResponse, ApiError> {
  const cleanClientId = input.clientId.trim();
  const { dayStartMs, dayEndMs } = getMadridDayRange(input.dateStr);

  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(cleanClientId), { projection: { _id: 1 } }),
      db
        .collection("cash")
        .find({
          ...buildClientIdMatch(cleanClientId),
          isDeposit: { $ne: true },
          date: { $gte: dayStartMs, $lte: dayEndMs },
        })
        .sort({ date: 1 })
        .toArray(),
    ]),
    "Failed to load client cash entries for invoice",
  ).andThen(([clientDoc, entries]) => {
    if (!clientDoc) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Cliente no encontrado", service: "desktop-bills" }),
      );
    }
    if (entries.length === 0) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "No hay movimientos de caja para este cliente en esa fecha",
          service: "desktop-bills",
        }),
      );
    }

    const primaryCenterId = normalizeCenterId((entries[0] as Record<string, unknown>).user);
    return resolveBillNumberForEntries(db, entries, primaryCenterId).andThen((billNumber) =>
      persistDayBillEntries({
        db,
        cleanClientId,
        input,
        entries,
        dayStartMs,
        billNumber,
        primaryCenterId,
        billTokens: options.billTokens,
      }),
    );
  });
}

/** Fetches the persisted invoice data required to render a client day invoice PDF. */
export async function fetchDesktopClientBillPdfData(
  db: Db,
  clientId: string,
  dateStr: string,
): Promise<ClientBillPdfData | null> {
  const cleanClientId = clientId.trim();
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);

  const entries = await db
    .collection("cash")
    .find({
      ...buildClientIdMatch(cleanClientId),
      isDeposit: { $ne: true },
      date: { $gte: dayStartMs, $lte: dayEndMs },
    })
    .sort({ date: 1 })
    .toArray();

  if (entries.length === 0) return null;

  let billNumber: string | null = null;
  let billInfo: DesktopBillInfo | null = null;
  let totalAmountEur = 0;
  const items: BillPdfLineItem[] = [];

  for (const entry of entries) {
    const row = entry as Record<string, unknown>;
    const amount = readFiniteAmount(row.amount);
    const description =
      typeof row.description === "string" && row.description.trim()
        ? row.description.trim()
        : "Servicios de estética";

    if (!billNumber) billNumber = normalizeBillNumber(row.billNumber);
    if (!billInfo) billInfo = normalizeBillRecipient(row.billInfo);

    totalAmountEur = roundCurrency(totalAmountEur + amount);
    items.push({ description, amountEur: roundCurrency(amount) });
  }

  if (!billNumber || !hasCompleteBillRecipient(billInfo)) {
    return null;
  }

  return {
    billNumber,
    dateStr,
    billInfo,
    items,
    totalAmountEur,
  };
}
