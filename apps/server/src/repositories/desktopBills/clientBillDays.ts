import {
  apiError,
  desktopClientBillDaySchema,
  desktopClientBillDaysResponseSchema,
  roundCurrency,
  type ApiError,
  type DesktopBillInfo,
  type DesktopClientBillDay,
  type DesktopClientBillDaysResponse,
  type LegacyCenterId,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import type { BillTokenService } from "../../pdf/billToken.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { getMadridDateParts } from "../booking.js";
import {
  buildClientIdMatch,
  buildMongoIdFilter,
  buildSignedBillPdfViewPath,
  hasCompleteBillRecipient,
  normalizeBillNumber,
  normalizeBillRecipient,
  normalizeCenterId,
  readFiniteAmount,
} from "./billNormalization.js";

export interface RawCashRowForGrouping {
  date: number;
  amount: number;
  description?: string;
  user?: unknown;
  billNumber?: unknown;
  billInfo?: unknown;
  isDeposit?: unknown;
}

interface DayBillAccumulator {
  dateStr: string;
  timestampMs: number;
  totalAmountEur: number;
  billNumber: string | null;
  billInfo: DesktopBillInfo | null;
  entriesCount: number;
  centerId: LegacyCenterId;
}

function accumulateCashRowByDay(
  grouped: Map<string, DayBillAccumulator>,
  row: RawCashRowForGrouping,
): void {
  if (row.isDeposit === true) return;
  if (typeof row.date !== "number" || !Number.isFinite(row.date)) return;

  const amount = readFiniteAmount(row.amount);
  const { dateStr } = getMadridDateParts(row.date);
  const billNumber = normalizeBillNumber(row.billNumber);
  const billInfo = normalizeBillRecipient(row.billInfo);
  const centerId = normalizeCenterId(row.user);

  const existing = grouped.get(dateStr);
  if (!existing) {
    grouped.set(dateStr, {
      dateStr,
      timestampMs: row.date,
      totalAmountEur: roundCurrency(amount),
      billNumber,
      billInfo,
      entriesCount: 1,
      centerId,
    });
    return;
  }

  existing.timestampMs = Math.min(existing.timestampMs, row.date);
  existing.totalAmountEur = roundCurrency(existing.totalAmountEur + amount);
  existing.entriesCount += 1;
  if (!existing.billNumber && billNumber) {
    existing.billNumber = billNumber;
  }
  if (!existing.billInfo && billInfo) {
    existing.billInfo = billInfo;
  }
}

function buildClientBillDay(
  clientId: string,
  group: DayBillAccumulator,
  billTokens?: BillTokenService,
): DesktopClientBillDay {
  const previewPath =
    group.billNumber && hasCompleteBillRecipient(group.billInfo) && billTokens
      ? buildSignedBillPdfViewPath(
          clientId,
          group.dateStr,
          billTokens.signToken(clientId, group.dateStr),
        )
      : null;

  return desktopClientBillDaySchema.parse({
    ...group,
    previewPath,
  });
}

function toGroupingCashRow(doc: Record<string, unknown>): RawCashRowForGrouping {
  return {
    date: typeof doc.date === "number" ? doc.date : Number.NaN,
    amount: typeof doc.amount === "number" ? doc.amount : 0,
    description: typeof doc.description === "string" ? doc.description : "",
    user: doc.user,
    billNumber: doc.billNumber,
    billInfo: doc.billInfo,
    isDeposit: doc.isDeposit,
  };
}

/**
 * Groups raw `cash` rows by `Europe/Madrid` calendar day (`YYYY-MM-DD`),
 * sorted newest first.
 */
export function groupClientCashRowsByDay(
  clientId: string,
  rows: readonly RawCashRowForGrouping[],
  billTokens?: BillTokenService,
): { days: DesktopClientBillDay[]; lastBillInfo: DesktopBillInfo | null } {
  const grouped = new Map<string, DayBillAccumulator>();
  for (const row of rows) {
    accumulateCashRowByDay(grouped, row);
  }

  const sorted = Array.from(grouped.values()).sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  let lastBillInfo: DesktopBillInfo | null = null;

  const days = sorted.map((group) => {
    if (!lastBillInfo && group.billInfo) {
      lastBillInfo = group.billInfo;
    }
    return buildClientBillDay(clientId, group, billTokens);
  });

  return { days, lastBillInfo };
}

/** Lists all billable days for a client, grouped by `Europe/Madrid` calendar date (newest first). */
export function fetchDesktopClientBillDays(
  db: Db,
  clientId: string,
  options: { billTokens: BillTokenService },
): ResultAsync<DesktopClientBillDaysResponse, ApiError> {
  const cleanClientId = clientId.trim();
  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(cleanClientId), { projection: { _id: 1 } }),
      db
        .collection("cash")
        .find({
          ...buildClientIdMatch(cleanClientId),
          isDeposit: { $ne: true },
        })
        .sort({ date: -1 })
        .toArray(),
    ]),
    "Failed to load client billable days",
  ).andThen(([clientDoc, rawCashDocs]) => {
    if (!clientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente no encontrado",
          service: "desktop-bills",
        }),
      );
    }

    const rows = rawCashDocs.map((doc) => toGroupingCashRow(doc as Record<string, unknown>));
    const { days, lastBillInfo } = groupClientCashRowsByDay(
      cleanClientId,
      rows,
      options.billTokens,
    );
    return okAsync(
      desktopClientBillDaysResponseSchema.parse({
        clientId: cleanClientId,
        days,
        lastBillInfo,
      }),
    );
  });
}
