import {
  apiError,
  centerDocSchema,
  settingsDocSchema,
  type AdminSettingsCenterSummary,
  type AdminSettingsOutput,
  type ApiError,
  type UpdateAdminSettingsInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { ResultAsync } from "neverthrow";

const DEFAULT_SETTINGS = {
  bookingOnlineEnabled: true,
  cashAdjustments: {} as Record<string, number>,
  minDaysHolidayRequest: 15,
  sendingCharge: 0,
  freeChargeLimit: 0,
};

export async function getAdminSettings(db: Db): Promise<AdminSettingsOutput> {
  const [rawSettings, rawCenters] = await Promise.all([
    db.collection("settings").findOne({}),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
  ]);

  const parsedSettings = rawSettings ? settingsDocSchema.safeParse(rawSettings) : null;
  const base = parsedSettings?.success ? parsedSettings.data : DEFAULT_SETTINGS;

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

  const cashAdjustments: Record<string, number> = { ...base.cashAdjustments };
  for (const center of physicalCenters) {
    if (typeof cashAdjustments[center.id] !== "number" || !Number.isFinite(cashAdjustments[center.id])) {
      cashAdjustments[center.id] = 0;
    }
  }

  return {
    bookingOnlineEnabled: Boolean(base.bookingOnlineEnabled),
    cashAdjustments,
    minDaysHolidayRequest: Math.max(0, Math.round(base.minDaysHolidayRequest ?? 0)),
    sendingCharge: Number.isFinite(base.sendingCharge) ? base.sendingCharge : 0,
    freeChargeLimit: Number.isFinite(base.freeChargeLimit) ? base.freeChargeLimit : 0,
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
    const payload = {
      bookingOnlineEnabled: input.bookingOnlineEnabled,
      cashAdjustments: input.cashAdjustments,
      minDaysHolidayRequest: input.minDaysHolidayRequest,
      sendingCharge: input.sendingCharge,
      freeChargeLimit: input.freeChargeLimit,
    };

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
