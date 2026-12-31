import {
  apiError,
  centerDocSchema,
  DEFAULT_SEASONAL_ANIMATIONS,
  normalizeSeasonalAnimations,
  resolveScheduledSeasonalAnimation,
  roundCurrency,
  settingsDocSchema,
  type AdminSettingsCenterSummary,
  type AdminSettingsOutput,
  type ApiError,
  type SeasonalAnimationId,
  type UpdateAdminSettingsInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import { CASH_STARTING_DATE_MS } from "./adminDashboard/periodBounds.js";
import { getMadridDateParts, getMadridDayRange } from "./booking.js";

const DEFAULT_SETTINGS = {
  bookingOnlineEnabled: true,
  aiModeEnabled: true,
  cashAdjustments: {} as Record<string, number>,
  minDaysHolidayRequest: 15,
  sendingCharge: 0,
  freeChargeLimit: 0,
  seasonalAnimations: { ...DEFAULT_SEASONAL_ANIMATIONS } as Record<string, boolean>,
};

export async function isAiModeEnabledInSettings(db: Db): Promise<boolean> {
  const raw = await db.collection("settings").findOne({}, { projection: { aiModeEnabled: 1 } });
  if (
    raw &&
    typeof raw === "object" &&
    "aiModeEnabled" in raw &&
    typeof raw.aiModeEnabled === "boolean"
  ) {
    return raw.aiModeEnabled;
  }
  return DEFAULT_SETTINGS.aiModeEnabled;
}

export async function getActiveSeasonalAnimation(
  db: Db,
  now: Date = new Date(),
): Promise<SeasonalAnimationId | null> {
  const scheduled = resolveScheduledSeasonalAnimation(now);
  if (!scheduled) return null;

  const raw = await db
    .collection("settings")
    .findOne({}, { projection: { seasonalAnimations: 1 } });
  const rawMap =
    raw && typeof raw === "object" && "seasonalAnimations" in raw
      ? (raw.seasonalAnimations as Record<string, boolean> | undefined)
      : undefined;
  const normalized = normalizeSeasonalAnimations(rawMap);
  return normalized[scheduled] ? scheduled : null;
}

function extractOpenPhysicalCenters(rawCenters: readonly unknown[]): AdminSettingsCenterSummary[] {
  const physicalCenters: AdminSettingsCenterSummary[] = [];
  for (const rawCenter of rawCenters) {
    const parsed = centerDocSchema.safeParse(rawCenter);
    if (!parsed.success) continue;
    if (!parsed.data.physical || parsed.data.closed) continue;
    physicalCenters.push({
      id: parsed.data.id,
      index: parsed.data.index,
      label: parsed.data.label,
      color: parsed.data.color,
    });
  }
  physicalCenters.sort((a, b) => a.index - b.index);
  return physicalCenters;
}

function buildCenterCashAdjustments(
  rawAdjustments: Readonly<Record<string, number>>,
  physicalCenters: readonly AdminSettingsCenterSummary[],
): Record<string, number> {
  const cashAdjustments: Record<string, number> = { ...rawAdjustments };
  for (const center of physicalCenters) {
    if (
      typeof cashAdjustments[center.id] !== "number" ||
      !Number.isFinite(cashAdjustments[center.id])
    ) {
      cashAdjustments[center.id] = 0;
    }
  }
  return cashAdjustments;
}

async function fetchCashDrawerRawTotals(
  db: Db,
  physicalCenters: readonly AdminSettingsCenterSummary[],
): Promise<Record<string, number>> {
  const totals: Record<string, number> = {};
  for (const center of physicalCenters) totals[center.id] = 0;
  if (physicalCenters.length === 0) return totals;

  const { dateStr } = getMadridDateParts(Date.now());
  const { dayEndMs } = getMadridDayRange(dateStr);
  const cashCol = db.collection("cash");
  if (typeof cashCol.aggregate !== "function") return totals;

  const rows = await cashCol
    .aggregate<{ _id?: unknown; total?: unknown }>([
      {
        $match: {
          type: "efectivo",
          date: { $gte: CASH_STARTING_DATE_MS, $lte: dayEndMs },
        },
      },
      { $group: { _id: "$user", total: { $sum: "$amount" } } },
    ])
    .toArray();

  for (const row of rows) {
    if (
      typeof row._id === "string" &&
      row._id in totals &&
      typeof row.total === "number" &&
      Number.isFinite(row.total)
    ) {
      totals[row._id] = roundCurrency(row.total);
    }
  }
  return totals;
}

export async function getAdminSettings(db: Db): Promise<AdminSettingsOutput> {
  const [rawSettings, rawCenters] = await Promise.all([
    db.collection("settings").findOne({}),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
  ]);

  const parsedSettings = rawSettings ? settingsDocSchema.safeParse(rawSettings) : null;
  const base = parsedSettings?.success ? parsedSettings.data : DEFAULT_SETTINGS;
  const physicalCenters = extractOpenPhysicalCenters(rawCenters);
  const cashAdjustments = buildCenterCashAdjustments(base.cashAdjustments, physicalCenters);
  const cashDrawerRawTotals = await fetchCashDrawerRawTotals(db, physicalCenters);

  return {
    bookingOnlineEnabled: Boolean(base.bookingOnlineEnabled),
    aiModeEnabled: base.aiModeEnabled ?? DEFAULT_SETTINGS.aiModeEnabled,
    cashAdjustments,
    cashDrawerRawTotals,
    minDaysHolidayRequest: Math.max(0, Math.round(base.minDaysHolidayRequest ?? 0)),
    sendingCharge: Number.isFinite(base.sendingCharge) ? base.sendingCharge : 0,
    freeChargeLimit: Number.isFinite(base.freeChargeLimit) ? base.freeChargeLimit : 0,
    seasonalAnimations: normalizeSeasonalAnimations(base.seasonalAnimations),
    physicalCenters,
  };
}

export function updateAdminSettings(
  db: Db,
  input: UpdateAdminSettingsInput,
): ResultAsync<AdminSettingsOutput, ApiError> {
  return ResultAsync.fromPromise(db.collection("settings").findOne({}), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load settings",
      service: "admin-settings",
      originalError: error,
    }),
  ).andThen((existing) => {
    const payload: Record<string, unknown> = {
      bookingOnlineEnabled: input.bookingOnlineEnabled,
      cashAdjustments: input.cashAdjustments,
      minDaysHolidayRequest: input.minDaysHolidayRequest,
      sendingCharge: input.sendingCharge,
      freeChargeLimit: input.freeChargeLimit,
    };
    if (input.aiModeEnabled !== undefined) {
      payload.aiModeEnabled = input.aiModeEnabled;
    } else if (!existing) {
      payload.aiModeEnabled = DEFAULT_SETTINGS.aiModeEnabled;
    }
    if (input.seasonalAnimations) {
      payload.seasonalAnimations = normalizeSeasonalAnimations(input.seasonalAnimations);
    }

    const writePromise: Promise<unknown> = existing
      ? db.collection("settings").updateOne({ _id: existing._id }, { $set: payload })
      : db.collection("settings").insertOne({ _id: new ObjectId(), ...payload });

    return ResultAsync.fromPromise(writePromise, (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to save settings",
        service: "admin-settings",
        originalError: error,
      }),
    ).andThen(() =>
      ResultAsync.fromPromise(getAdminSettings(db), (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to reload settings",
          service: "admin-settings",
          originalError: error,
        }),
      ),
    );
  });
}
