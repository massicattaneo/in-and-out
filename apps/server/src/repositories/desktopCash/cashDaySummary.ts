import {
  BANK_DEPOSIT_DESCRIPTION,
  desktopCashCenterSummarySchema,
  desktopCashDayResponseSchema,
  MAX_DRAWER_CASH_EUR,
  roundCurrency,
  type DesktopCashCenterSummary,
  type DesktopCashDayResponse,
  type DesktopCashEntry,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { getMadridDayRange, madridLocalToUtcMs } from "../booking.js";
import {
  asIdString,
  mapRawCashDoc,
  normalizeCashUser,
  resolveBookingMetaByIds,
  resolveClientNamesByIds,
  resolveVisibleCashCenters,
  type CashLinkedBookingMeta,
} from "./cashNormalization.js";

const CASH_STARTING_DATE_MS = madridLocalToUtcMs("2021-10-12", 0);

interface PhysicalCenterMeta {
  readonly id: string;
  readonly label: string;
  readonly color: string;
}

async function fetchCumulativeCashUpTo(
  db: Db,
  centerId: string,
  tillMs: number,
  adjustment: number,
): Promise<number> {
  const rows = await db
    .collection("cash")
    .aggregate<{ total?: number }>([
      {
        $match: {
          type: "efectivo",
          user: centerId,
          date: { $gte: CASH_STARTING_DATE_MS, $lte: tillMs },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$amount" },
        },
      },
    ])
    .toArray();

  const total = typeof rows[0]?.total === "number" ? rows[0].total : 0;
  return roundCurrency(total + adjustment);
}

function extractCashAdjustments(settingsDoc: unknown): Record<string, unknown> {
  if (
    settingsDoc &&
    typeof settingsDoc === "object" &&
    "cashAdjustments" in settingsDoc &&
    settingsDoc.cashAdjustments !== null &&
    typeof settingsDoc.cashAdjustments === "object"
  ) {
    return settingsDoc.cashAdjustments as Record<string, unknown>;
  }
  return {};
}

async function fetchCumulativeCashByCenter(
  db: Db,
  physicalCenterIds: readonly string[],
  dayEndMs: number,
  cashAdjustments: Record<string, unknown>,
): Promise<Map<string, number>> {
  const cumulativeCashEntries = await Promise.all(
    physicalCenterIds.map(async (centerId) => {
      const rawAdj = cashAdjustments[centerId];
      const adjustment = typeof rawAdj === "number" && Number.isFinite(rawAdj) ? rawAdj : 0;
      const total = await fetchCumulativeCashUpTo(db, centerId, dayEndMs, adjustment);
      return [centerId, total] as const;
    }),
  );
  return new Map<string, number>(cumulativeCashEntries);
}

function mapAndSortCashEntries(
  rawCashRows: readonly Record<string, unknown>[],
  clientNameById: ReadonlyMap<string, string>,
  bookingMetaById: ReadonlyMap<string, CashLinkedBookingMeta>,
): DesktopCashEntry[] {
  const entries: DesktopCashEntry[] = [];
  for (const raw of rawCashRows) {
    const mapped = mapRawCashDoc(raw, clientNameById, bookingMetaById);
    if (mapped) entries.push(mapped);
  }
  entries.sort((a, b) => b.date - a.date);
  return entries;
}

function buildPhysicalCenterSummary(
  center: PhysicalCenterMeta,
  entries: readonly DesktopCashEntry[],
  rawCumulativeEndOfDay: number,
): DesktopCashCenterSummary {
  const centerEntries = entries.filter((entry) => entry.user === center.id);
  const cash = roundCurrency(
    centerEntries
      .filter((entry) => entry.amount > 0 && entry.type === "efectivo")
      .reduce((sum, entry) => sum + entry.amount, 0),
  );
  const netCashToday = roundCurrency(
    centerEntries
      .filter((entry) => entry.type === "efectivo")
      .reduce((sum, entry) => sum + entry.amount, 0),
  );
  const card = roundCurrency(
    centerEntries
      .filter((entry) => entry.amount > 0 && entry.type === "tarjeta")
      .reduce((sum, entry) => sum + entry.amount, 0),
  );
  const debit = roundCurrency(
    centerEntries
      .filter((entry) => entry.amount < 0 && entry.description !== BANK_DEPOSIT_DESCRIPTION)
      .reduce((sum, entry) => sum - entry.amount, 0),
  );
  const deposit = roundCurrency(
    centerEntries
      .filter((entry) => entry.amount < 0 && entry.description === BANK_DEPOSIT_DESCRIPTION)
      .reduce((sum, entry) => sum - entry.amount, 0),
  );
  const actualCashBeforeToday = Math.min(
    MAX_DRAWER_CASH_EUR,
    roundCurrency(rawCumulativeEndOfDay - netCashToday),
  );
  const totalDrawerCash = Math.min(MAX_DRAWER_CASH_EUR, roundCurrency(rawCumulativeEndOfDay));

  return desktopCashCenterSummarySchema.parse({
    centerId: normalizeCashUser(center.id),
    label: center.label,
    color: center.color,
    isOnline: false,
    card,
    debit,
    deposit,
    cash,
    actualCashBeforeToday,
    totalDrawerCash,
    sabadell: 0,
  });
}

function buildOnlineCenterSummary(entries: readonly DesktopCashEntry[]): DesktopCashCenterSummary {
  const onlineEntries = entries.filter((entry) => entry.user === "online");
  const sabadell = roundCurrency(
    onlineEntries
      .filter((entry) => entry.amount > 0 && entry.type === "sabadell")
      .reduce((sum, entry) => sum + entry.amount, 0),
  );

  return desktopCashCenterSummarySchema.parse({
    centerId: "online",
    label: "ONLINE",
    color: "#e7e5e4",
    isOnline: true,
    card: 0,
    debit: 0,
    deposit: 0,
    cash: 0,
    actualCashBeforeToday: 0,
    totalDrawerCash: 0,
    sabadell,
  });
}

async function hydrateDayCashEntries(
  db: Db,
  rawRows: readonly Record<string, unknown>[],
): Promise<DesktopCashEntry[]> {
  const [clientNameById, bookingMetaById] = await Promise.all([
    resolveClientNamesByIds(
      db,
      rawRows.map((row) => asIdString(row.clientId)),
    ),
    resolveBookingMetaByIds(
      db,
      rawRows.map((row) => asIdString(row.bookingId)),
    ),
  ]);
  return mapAndSortCashEntries(rawRows, clientNameById, bookingMetaById);
}

/** Fetches day cash movements and per-center drawer summaries for `/caja`. */
export async function fetchDesktopCashDay(
  db: Db,
  desktopUser: DesktopUser,
  dateStr: string,
): Promise<DesktopCashDayResponse> {
  const { dayStartMs, dayEndMs } = getMadridDayRange(dateStr);
  const { physicalCenters, includeOnline } = await resolveVisibleCashCenters(db, desktopUser);
  const visibleCenterIds: LegacyCenterId[] = [
    ...physicalCenters.map((c) => normalizeCashUser(c.id)),
    ...(includeOnline ? (["online"] as const) : []),
  ];

  const [rawCashRows, settingsDoc] = await Promise.all([
    visibleCenterIds.length > 0
      ? db
          .collection("cash")
          .find({
            user: { $in: visibleCenterIds },
            date: { $gte: dayStartMs, $lte: dayEndMs },
          })
          .sort({ date: -1 })
          .toArray()
      : Promise.resolve([]),
    db.collection("settings").findOne({}),
  ]);

  const cashAdjustments = extractCashAdjustments(settingsDoc);
  const physicalCenterIds = physicalCenters.map((center) => center.id);
  const cumulativeByCenter = await fetchCumulativeCashByCenter(
    db,
    physicalCenterIds,
    dayEndMs,
    cashAdjustments,
  );

  const entries = await hydrateDayCashEntries(db, rawCashRows as Record<string, unknown>[]);

  const summaries: DesktopCashCenterSummary[] = physicalCenters.map((center) =>
    buildPhysicalCenterSummary(center, entries, cumulativeByCenter.get(center.id) ?? 0),
  );
  if (includeOnline) {
    summaries.push(buildOnlineCenterSummary(entries));
  }

  const totalEntradas = roundCurrency(
    summaries.reduce((sum, item) => sum + item.card + item.cash + item.sabadell, 0),
  );

  return desktopCashDayResponseSchema.parse({
    date: dateStr,
    entries,
    summaries,
    totalEntradas,
    editableCenters: physicalCenters.map((c) => ({
      id: normalizeCashUser(c.id),
      label: c.label,
      color: c.color,
    })),
    isMultipleCenter: visibleCenterIds.length > 1,
  });
}
