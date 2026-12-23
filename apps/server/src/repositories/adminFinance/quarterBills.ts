import {
  adminGenerateBillsResponseSchema,
  roundCurrency,
  type AdminGenerateBillsInput,
  type AdminGenerateBillsResponse,
  type ApiError,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { getMadridDateParts, getMadridDayRange } from "../booking.js";
import { computeNextSequentialBillNumber } from "../desktopBills.js";
import { normalizeCashRow, normalizeCenterInfo, type FinanceCashRow } from "./cashNormalization.js";
import {
  BANK_DEPOSIT_DESCRIPTION,
  buildClientIdMatch,
  buildMongoIdFilter,
  DEFAULT_BILL_REF,
  escapeRegex,
  normalizeBillNumber,
} from "./mongoFilters.js";

export interface QuarterBillPdfGroup {
  billNumber: string;
  dateStr: string;
  timestampMs: number;
  centerId: LegacyCenterId;
  billInfo: {
    name: string;
    nif: string;
    address: string;
    city: string;
    cap: string;
  };
  items: Array<{
    description: string;
    amountEur: number;
    paymentType: "tarjeta" | "efectivo" | "stripe" | "sabadell";
  }>;
}

export interface QuarterBillPdfSummaryCenter {
  centerId: LegacyCenterId;
  label: string;
  fromMs: number;
  toMs: number;
  cardEur: number;
  cashEur: number;
  onlineEur: number;
  totalEur: number;
}

async function fetchTargetCashItems(db: Db, ids: readonly string[]): Promise<FinanceCashRow[]> {
  const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
  const objectIds = uniqueIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));

  const rawTargetDocs = await db
    .collection<Record<string, unknown>>("cash")
    .find({
      $or: [
        ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
        { _id: { $in: uniqueIds as unknown as ObjectId[] } },
      ],
    })
    .toArray();

  return rawTargetDocs
    .map(normalizeCashRow)
    .filter((row): row is FinanceCashRow => row !== null)
    .sort((a, b) => a.date - b.date);
}

async function buildCenterBillRefMap(db: Db): Promise<Map<string, string>> {
  const centerDocs = await db
    .collection<Record<string, unknown>>("centers")
    .find({}, { projection: { id: 1, billRef: 1 } })
    .toArray();
  const billRefByCenter = new Map<string, string>();
  for (const center of centerDocs) {
    if (typeof center.id !== "string") continue;
    const ref =
      typeof center.billRef === "string" && center.billRef.trim()
        ? center.billRef.trim()
        : DEFAULT_BILL_REF;
    billRefByCenter.set(center.id, ref);
  }
  return billRefByCenter;
}

async function fetchExistingBillNumbersForRef(db: Db, billRef: string): Promise<string[]> {
  const prefixRegex = new RegExp(`^${escapeRegex(billRef)}\\d+$`);
  const [cashNums, orderNums] = await Promise.all([
    db
      .collection("cash")
      .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
      .toArray(),
    db
      .collection("orders")
      .find({ billNumber: prefixRegex }, { projection: { billNumber: 1 } })
      .toArray(),
  ]);
  const existing: string[] = [];
  for (const doc of [...cashNums, ...orderNums]) {
    const num = normalizeBillNumber((doc as Record<string, unknown>).billNumber);
    if (num) existing.push(num);
  }
  return existing;
}

function createBillNumberAllocator(
  db: Db,
  billRefByCenter: ReadonlyMap<string, string>,
): (centerId: LegacyCenterId) => Promise<string> {
  const existingNumbersByRef = new Map<string, string[]>();
  return async (centerId: LegacyCenterId): Promise<string> => {
    const billRef = billRefByCenter.get(centerId) ?? DEFAULT_BILL_REF;
    let existing = existingNumbersByRef.get(billRef);
    if (!existing) {
      existing = await fetchExistingBillNumbersForRef(db, billRef);
      existingNumbersByRef.set(billRef, existing);
    }
    const nextNumber = computeNextSequentialBillNumber(billRef, existing);
    existing.push(nextNumber);
    return nextNumber;
  };
}

async function resolveSameDayClientCashGroup(
  db: Db,
  cashItem: FinanceCashRow,
): Promise<FinanceCashRow[]> {
  if (!cashItem.clientId) return [cashItem];
  const { dateStr } = getMadridDateParts(cashItem.date);
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
  const sameDayDocs = await db
    .collection<Record<string, unknown>>("cash")
    .find({
      ...buildClientIdMatch(cashItem.clientId),
      date: { $gte: dayStartMs, $lte: dayEndMs },
      description: { $ne: BANK_DEPOSIT_DESCRIPTION },
    })
    .toArray();

  const parsedSameDay = sameDayDocs
    .map(normalizeCashRow)
    .filter((row): row is FinanceCashRow => row !== null);
  return parsedSameDay.length > 0 ? parsedSameDay : [cashItem];
}

async function resolveClientFullName(db: Db, clientId: string): Promise<string> {
  if (!clientId) return "Sin contacto";
  const clientDoc = await db
    .collection<Record<string, unknown>>("users")
    .findOne(buildMongoIdFilter(clientId), { projection: { name: 1, surname: 1 } });
  if (!clientDoc) return "Sin contacto";
  const firstName = typeof clientDoc.name === "string" ? clientDoc.name : "";
  const lastName = typeof clientDoc.surname === "string" ? clientDoc.surname : "";
  const fullName = `${firstName} ${lastName}`.trim();
  return fullName || "Sin contacto";
}

async function assignQuarterBillToGroup(params: {
  db: Db;
  cashItem: FinanceCashRow;
  allocateNextBillNumber: (centerId: LegacyCenterId) => Promise<string>;
  processedCashIds: Set<string>;
  generatedBillNumbers: Set<string>;
}): Promise<number> {
  const { db, cashItem, allocateNextBillNumber, processedCashIds, generatedBillNumbers } = params;
  const groupEntries = await resolveSameDayClientCashGroup(db, cashItem);
  const clientName = await resolveClientFullName(db, cashItem.clientId);
  const existingBillInfo =
    groupEntries.find((entry) => entry.billInfo)?.billInfo ?? cashItem.billInfo;
  const billInfo = { name: clientName, ...existingBillInfo };

  let billNumber = groupEntries.find((entry) => entry.billNumber)?.billNumber ?? null;
  if (!billNumber) {
    billNumber = await allocateNextBillNumber(groupEntries[0]!.user);
    generatedBillNumbers.add(billNumber);
  }

  for (const entry of groupEntries) {
    processedCashIds.add(entry.id);
    await db
      .collection("cash")
      .updateOne(buildMongoIdFilter(entry.id), { $set: { billNumber, billInfo } });
  }
  return groupEntries.length;
}

/**
 * Batch-generates sequential `billNumber`s for the provided `cash` entry IDs, grouping
 * same-client same-day entries (`Europe/Madrid`) under a single `billNumber` and resolving
 * missing `billInfo` from `users`.
 */
export function generateAdminQuarterBills(
  db: Db,
  input: AdminGenerateBillsInput,
): ResultAsync<AdminGenerateBillsResponse, ApiError> {
  return fromMongoPromise(
    (async () => {
      const [cashItems, billRefByCenter] = await Promise.all([
        fetchTargetCashItems(db, input.ids),
        buildCenterBillRefMap(db),
      ]);
      const allocateNextBillNumber = createBillNumberAllocator(db, billRefByCenter);
      const processedCashIds = new Set<string>();
      const generatedBillNumbers = new Set<string>();
      let updatedEntries = 0;

      for (const cashItem of cashItems) {
        if (processedCashIds.has(cashItem.id)) continue;
        updatedEntries += await assignQuarterBillToGroup({
          db,
          cashItem,
          allocateNextBillNumber,
          processedCashIds,
          generatedBillNumbers,
        });
      }

      return adminGenerateBillsResponseSchema.parse({
        updatedEntries,
        generatedBills: generatedBillNumbers.size,
      });
    })(),
    "Failed to generate quarterly bills",
  );
}

function trimOrFallback(value: string | undefined, fallback = ""): string {
  return value?.trim() || fallback;
}

function buildPdfBillRecipient(
  billing: FinanceCashRow["billInfo"],
): QuarterBillPdfGroup["billInfo"] {
  return {
    name: trimOrFallback(billing?.name, "Sin contacto"),
    nif: trimOrFallback(billing?.nif),
    address: trimOrFallback(billing?.address),
    city: trimOrFallback(billing?.city),
    cap: trimOrFallback(billing?.cap),
  };
}

function buildQuarterBillPdfGroup(billNumber: string, rows: FinanceCashRow[]): QuarterBillPdfGroup {
  rows.sort((a, b) => a.date - b.date);
  const first = rows[0]!;
  const billing = rows.find((row) => row.billInfo)?.billInfo;

  return {
    billNumber,
    dateStr: getMadridDateParts(first.date).dateStr,
    timestampMs: first.date,
    centerId: first.user,
    billInfo: buildPdfBillRecipient(billing),
    items: rows.map((row) => ({
      description: row.description || "Servicio de belleza",
      amountEur: roundCurrency(row.amount),
      paymentType: row.type,
    })),
  };
}

function accumulateCenterPdfSummary(
  allRows: readonly FinanceCashRow[],
  centerLabelMap: ReadonlyMap<LegacyCenterId, string>,
): QuarterBillPdfSummaryCenter[] {
  const summaryMap = new Map<LegacyCenterId, QuarterBillPdfSummaryCenter>();
  for (const row of allRows) {
    const existing = summaryMap.get(row.user) ?? {
      centerId: row.user,
      label: centerLabelMap.get(row.user) ?? row.user,
      fromMs: row.date,
      toMs: row.date,
      cardEur: 0,
      cashEur: 0,
      onlineEur: 0,
      totalEur: 0,
    };
    existing.fromMs = Math.min(existing.fromMs, row.date);
    existing.toMs = Math.max(existing.toMs, row.date);
    if (row.type === "tarjeta") existing.cardEur = roundCurrency(existing.cardEur + row.amount);
    else if (row.type === "efectivo")
      existing.cashEur = roundCurrency(existing.cashEur + row.amount);
    else existing.onlineEur = roundCurrency(existing.onlineEur + row.amount);
    existing.totalEur = roundCurrency(existing.cardEur + existing.cashEur + existing.onlineEur);
    summaryMap.set(row.user, existing);
  }
  return Array.from(summaryMap.values()).filter((summary) => summary.totalEur !== 0);
}

function buildCenterLabelMap(
  centerDocs: readonly Record<string, unknown>[],
): Map<LegacyCenterId, string> {
  const centerLabelMap = new Map<LegacyCenterId, string>();
  for (const doc of centerDocs) {
    const center = normalizeCenterInfo(doc);
    if (center) centerLabelMap.set(center.id, center.label);
  }
  return centerLabelMap;
}

function groupBilledCashRows(cashDocs: readonly Record<string, unknown>[]): {
  byBillNumber: Map<string, FinanceCashRow[]>;
  allRows: FinanceCashRow[];
} {
  const byBillNumber = new Map<string, FinanceCashRow[]>();
  const allRows: FinanceCashRow[] = [];
  for (const doc of cashDocs) {
    const row = normalizeCashRow(doc);
    if (!row || !row.billNumber) continue;
    allRows.push(row);
    const list = byBillNumber.get(row.billNumber) ?? [];
    list.push(row);
    byBillNumber.set(row.billNumber, list);
  }
  return { byBillNumber, allRows };
}

export function loadQuarterBillsForPdf(
  db: Db,
  billNumbers: readonly string[],
): ResultAsync<{ bills: QuarterBillPdfGroup[]; summary: QuarterBillPdfSummaryCenter[] }, ApiError> {
  return fromMongoPromise(
    (async () => {
      const cleaned = Array.from(new Set(billNumbers.map((n) => n.trim()).filter(Boolean)));
      const numericMatches = cleaned.map((n) => Number(n)).filter((n) => Number.isFinite(n));
      const [centerDocs, cashDocs] = await Promise.all([
        db.collection<Record<string, unknown>>("centers").find({}).toArray(),
        db
          .collection<Record<string, unknown>>("cash")
          .find({ billNumber: { $in: [...cleaned, ...numericMatches] } })
          .sort({ date: 1 })
          .toArray(),
      ]);

      const centerLabelMap = buildCenterLabelMap(centerDocs);
      const { byBillNumber, allRows } = groupBilledCashRows(cashDocs);
      const bills = cleaned
        .map((billNumber) => {
          const rows = byBillNumber.get(billNumber);
          return rows && rows.length > 0 ? buildQuarterBillPdfGroup(billNumber, rows) : null;
        })
        .filter((group): group is QuarterBillPdfGroup => group !== null)
        .sort((a, b) => a.timestampMs - b.timestampMs);

      return { bills, summary: accumulateCenterPdfSummary(allRows, centerLabelMap) };
    })(),
    "Failed to load bills for quarterly PDF export",
  );
}
