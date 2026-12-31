import type { AdminApiClient } from "@in-and-out/api-client";
import {
  DEFAULT_SEASONAL_ANIMATIONS,
  roundCurrency,
  SEASONAL_ANIMATION_IDS,
  type AdminSettingsOutput,
  type SeasonalAnimationId,
  type SeasonalAnimationsSettings,
} from "@in-and-out/domain";
import { createSignal, onMount } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";

interface SettingsDraftSnapshot {
  bookingOnlineEnabled: boolean;
  aiModeEnabled: boolean;
  cashAdjustments: Record<string, number>;
  minDaysHolidayRequest: number;
  sendingCharge: number;
  freeChargeLimit: number;
  seasonalAnimations: SeasonalAnimationsSettings;
}

function parseNumericInput(rawValue: string): number {
  const parsed = rawValue.trim() === "" ? 0 : Number(rawValue);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function buildSettingsUpdatePayload(snapshot: SettingsDraftSnapshot): SettingsDraftSnapshot {
  return {
    bookingOnlineEnabled: snapshot.bookingOnlineEnabled,
    aiModeEnabled: snapshot.aiModeEnabled,
    cashAdjustments: snapshot.cashAdjustments,
    minDaysHolidayRequest: Math.max(0, Math.round(snapshot.minDaysHolidayRequest)),
    sendingCharge: Math.max(0, snapshot.sendingCharge),
    freeChargeLimit: Math.max(0, snapshot.freeChargeLimit),
    seasonalAnimations: snapshot.seasonalAnimations,
  };
}

function createSettingsDraft() {
  const [bookingOnlineEnabled, setBookingOnlineEnabled] = createSignal(true);
  const [aiModeEnabled, setAiModeEnabled] = createSignal(true);
  const [cashAdjustments, setCashAdjustments] = createSignal<Record<string, number>>({});
  const [minDaysHolidayRequest, setMinDaysHolidayRequest] = createSignal(0);
  const [sendingCharge, setSendingCharge] = createSignal(0);
  const [freeChargeLimit, setFreeChargeLimit] = createSignal(0);
  const [seasonalAnimations, setSeasonalAnimations] = createSignal<SeasonalAnimationsSettings>({
    ...DEFAULT_SEASONAL_ANIMATIONS,
  });

  const readSnapshot = (): SettingsDraftSnapshot => ({
    bookingOnlineEnabled: bookingOnlineEnabled(),
    aiModeEnabled: aiModeEnabled(),
    cashAdjustments: cashAdjustments(),
    minDaysHolidayRequest: minDaysHolidayRequest(),
    sendingCharge: sendingCharge(),
    freeChargeLimit: freeChargeLimit(),
    seasonalAnimations: seasonalAnimations(),
  });

  const applyFromSettings = (loaded: AdminSettingsOutput) => {
    setBookingOnlineEnabled(loaded.bookingOnlineEnabled);
    setAiModeEnabled(loaded.aiModeEnabled);
    setCashAdjustments({ ...loaded.cashAdjustments });
    setMinDaysHolidayRequest(loaded.minDaysHolidayRequest);
    setSendingCharge(loaded.sendingCharge);
    setFreeChargeLimit(loaded.freeChargeLimit);
    setSeasonalAnimations({ ...loaded.seasonalAnimations });
  };

  return {
    bookingOnlineEnabled,
    setBookingOnlineEnabled,
    aiModeEnabled,
    setAiModeEnabled,
    cashAdjustments,
    minDaysHolidayRequest,
    setMinDaysHolidayRequest,
    sendingCharge,
    setSendingCharge,
    freeChargeLimit,
    setFreeChargeLimit,
    seasonalAnimations,
    activeSeasonalCount: () =>
      SEASONAL_ANIMATION_IDS.filter((id) => seasonalAnimations()[id]).length,
    serialize: () => JSON.stringify(readSnapshot()),
    toUpdatePayload: () => buildSettingsUpdatePayload(readSnapshot()),
    applyFromSettings,
    updateCashForCenter: (centerId: string, rawValue: string) =>
      setCashAdjustments((prev) => ({ ...prev, [centerId]: parseNumericInput(rawValue) })),
    setCashAdjustmentExact: (centerId: string, value: number) =>
      setCashAdjustments((prev) => ({ ...prev, [centerId]: Object.is(value, -0) ? 0 : value })),
    toggleSeasonalAnimation: (id: SeasonalAnimationId, enabled: boolean) =>
      setSeasonalAnimations((prev) => ({ ...prev, [id]: enabled })),
  };
}

interface SettingsLifecycleSignals {
  getAdminClient: () => AdminApiClient;
  draft: ReturnType<typeof createSettingsDraft>;
  hydrate: (loaded: AdminSettingsOutput) => void;
}

function createSettingsPersistence(deps: SettingsLifecycleSignals) {
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      deps.hydrate(await deps.getAdminClient().settings.get.query());
    } catch (error) {
      setLoadError(formatErrorMessage(error, "No se pudieron cargar los ajustes generales."));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      const payload = deps.draft.toUpdatePayload();
      deps.hydrate(await deps.getAdminClient().settings.update.mutate(payload));
      setSaveSuccess("Ajustes guardados correctamente.");
    } catch (error) {
      setSaveError(formatErrorMessage(error, "No se pudieron guardar los cambios."));
    } finally {
      setSaving(false);
    }
  };

  const clearSaveFeedback = () => {
    setSaveError(null);
    setSaveSuccess(null);
  };

  return {
    loading,
    saving,
    loadError,
    saveError,
    saveSuccess,
    loadSettings,
    handleSave,
    clearSaveFeedback,
  };
}

export function createAjustesState(getAdminClient: () => AdminApiClient) {
  const [settings, setSettings] = createSignal<AdminSettingsOutput | null>(null);
  const draft = createSettingsDraft();
  const { isDirty, markClean } = createDirtyTracker(() => draft.serialize());

  const hydrate = (loaded: AdminSettingsOutput) => {
    setSettings(loaded);
    draft.applyFromSettings(loaded);
    markClean();
  };

  const persistence = createSettingsPersistence({ getAdminClient, draft, hydrate });

  onMount(() => {
    void persistence.loadSettings();
  });

  const resetChanges = () => {
    const current = settings();
    if (!current) return;
    hydrate(current);
    persistence.clearSaveFeedback();
  };

  const resetCashDrawerToZero = (centerId: string) => {
    const rawTotal = settings()?.cashDrawerRawTotals?.[centerId];
    if (typeof rawTotal !== "number" || !Number.isFinite(rawTotal)) return;
    draft.setCashAdjustmentExact(centerId, roundCurrency(-rawTotal));
  };

  return {
    loading: persistence.loading,
    saving: persistence.saving,
    loadError: persistence.loadError,
    saveError: persistence.saveError,
    saveSuccess: persistence.saveSuccess,
    settings,
    isDirty,
    draft,
    loadSettings: persistence.loadSettings,
    handleSave: persistence.handleSave,
    resetChanges,
    resetCashDrawerToZero,
  };
}
