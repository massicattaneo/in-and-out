import type { AdminApiClient } from "@in-and-out/api-client";
import {
  DEFAULT_SEASONAL_ANIMATIONS,
  getSeasonalAnimationSchedule,
  SEASONAL_ANIMATION_IDS,
  type AdminSettingsOutput,
  type SeasonalAnimationId,
  type SeasonalAnimationsSettings,
} from "@in-and-out/domain";
import { createSignal, For, onMount, Show } from "solid-js";
import { AdminSaveBar, createDirtyTracker } from "../components/shared/AdminSaveBar";

export interface AjustesPageProps {
  adminClient: AdminApiClient;
}

export function AjustesPage(props: AjustesPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const [settings, setSettings] = createSignal<AdminSettingsOutput | null>(null);
  const [bookingOnlineEnabled, setBookingOnlineEnabled] = createSignal(true);
  const [cashAdjustments, setCashAdjustments] = createSignal<Record<string, number>>({});
  const [minDaysHolidayRequest, setMinDaysHolidayRequest] = createSignal(0);
  const [sendingCharge, setSendingCharge] = createSignal(0);
  const [freeChargeLimit, setFreeChargeLimit] = createSignal(0);
  const [seasonalAnimations, setSeasonalAnimations] = createSignal<SeasonalAnimationsSettings>({
    ...DEFAULT_SEASONAL_ANIMATIONS,
  });

  const seasonalSchedule = getSeasonalAnimationSchedule();
  const activeSeasonalCount = () =>
    SEASONAL_ANIMATION_IDS.filter((id) => seasonalAnimations()[id]).length;

  const { isDirty, markClean } = createDirtyTracker(() =>
    JSON.stringify({
      bookingOnlineEnabled: bookingOnlineEnabled(),
      cashAdjustments: cashAdjustments(),
      minDaysHolidayRequest: minDaysHolidayRequest(),
      sendingCharge: sendingCharge(),
      freeChargeLimit: freeChargeLimit(),
      seasonalAnimations: seasonalAnimations(),
    }),
  );

  const hydrate = (data: AdminSettingsOutput) => {
    setSettings(data);
    setBookingOnlineEnabled(data.bookingOnlineEnabled);
    setCashAdjustments({ ...data.cashAdjustments });
    setMinDaysHolidayRequest(data.minDaysHolidayRequest);
    setSendingCharge(data.sendingCharge);
    setFreeChargeLimit(data.freeChargeLimit);
    setSeasonalAnimations({ ...data.seasonalAnimations });
    markClean();
  };

  const loadSettings = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await props.adminClient.settings.get.query();
      hydrate(data);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar los ajustes generales.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadSettings();
  });

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const updated = await props.adminClient.settings.update.mutate({
        bookingOnlineEnabled: bookingOnlineEnabled(),
        cashAdjustments: cashAdjustments(),
        minDaysHolidayRequest: Math.max(0, Math.round(minDaysHolidayRequest())),
        sendingCharge: Math.max(0, sendingCharge()),
        freeChargeLimit: Math.max(0, freeChargeLimit()),
        seasonalAnimations: seasonalAnimations(),
      });
      hydrate(updated);
      setSaveSuccess("Ajustes guardados correctamente.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudieron guardar los cambios.");
    } finally {
      setSaving(false);
    }
  };

  const updateCashForCenter = (centerId: string, rawValue: string) => {
    const parsed = rawValue.trim() === "" ? 0 : Number(rawValue);
    setCashAdjustments((prev) => ({
      ...prev,
      [centerId]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  const toggleSeasonalAnimation = (id: SeasonalAnimationId, enabled: boolean) => {
    setSeasonalAnimations((prev) => ({
      ...prev,
      [id]: enabled,
    }));
  };

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div class="mx-auto max-w-3xl space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-xl font-bold tracking-tight text-stone-900">Ajustes Generales</h1>
              <p class="mt-0.5 text-xs text-stone-500">
                Configuración global de reservas online, ajustes de caja, vacaciones y envíos.
              </p>
            </div>
          </div>

          <Show when={loadError()}>
            {(err) => (
              <div
                role="alert"
                class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                <div class="font-semibold">Error al cargar ajustes</div>
                <div class="mt-1 text-xs">{err()}</div>
                <button
                  type="button"
                  onClick={() => void loadSettings()}
                  class="mt-3 cursor-pointer rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
                >
                  Reintentar
                </button>
              </div>
            )}
          </Show>

          <Show
            when={!loading() && settings()}
            fallback={
              <Show when={loading()}>
                <div class="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
                  Cargando ajustes...
                </div>
              </Show>
            }
          >
            {(current) => (
              <form id="admin-ajustes-form" onSubmit={(e) => void handleSave(e)} class="space-y-4">
                <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <div class="flex items-center justify-between gap-4">
                    <div>
                      <h2 class="text-sm font-semibold text-stone-900">Reservas online</h2>
                      <p class="mt-0.5 text-xs text-stone-500">
                        Activa o desactiva temporalmente la reserva de citas desde la web y la app
                        de clientes.
                      </p>
                    </div>
                    <label class="inline-flex cursor-pointer items-center gap-2.5">
                      <input
                        id="settings-booking-online"
                        type="checkbox"
                        checked={bookingOnlineEnabled()}
                        onChange={(e) => setBookingOnlineEnabled(e.currentTarget.checked)}
                        class="h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
                      />
                      <span class="text-xs font-semibold text-stone-800">
                        {bookingOnlineEnabled() ? "Habilitadas" : "Deshabilitadas"}
                      </span>
                    </label>
                  </div>
                </section>

                <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <h2 class="text-sm font-semibold text-stone-900">Ajustes de caja</h2>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Importe base de ajuste en efectivo por centro físico activo.
                  </p>

                  <div class="mt-4 space-y-3">
                    <Show
                      when={current().physicalCenters.length > 0}
                      fallback={
                        <p class="text-xs text-stone-400">No hay centros físicos activos.</p>
                      }
                    >
                      <For each={current().physicalCenters}>
                        {(center) => (
                          <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                            <label
                              for={`cash-adjustment-${center.id}`}
                              class="flex items-center gap-2 text-sm font-medium text-stone-800"
                            >
                              <span
                                class="h-2.5 w-2.5 rounded-full"
                                style={{ "background-color": center.color || "#56ab29" }}
                              />
                              <span>{center.label}</span>
                            </label>
                            <div class="relative w-full sm:w-48">
                              <input
                                id={`cash-adjustment-${center.id}`}
                                type="number"
                                step="0.01"
                                value={cashAdjustments()[center.id] ?? 0}
                                onInput={(e) =>
                                  updateCashForCenter(center.id, e.currentTarget.value)
                                }
                                class="w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pr-8 pl-3 text-right text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                              />
                              <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">
                                €
                              </span>
                            </div>
                          </div>
                        )}
                      </For>
                    </Show>
                  </div>
                </section>

                <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <h2 class="text-sm font-semibold text-stone-900">Ajustes empleados</h2>
                  <div class="mt-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                    <label for="settings-min-days-holiday" class="text-sm text-stone-700">
                      Días de antelación para pedir vacaciones
                    </label>
                    <div class="relative w-full sm:w-48">
                      <input
                        id="settings-min-days-holiday"
                        type="number"
                        min="0"
                        max="365"
                        step="1"
                        value={minDaysHolidayRequest()}
                        onInput={(e) => {
                          const num = Number(e.currentTarget.value);
                          setMinDaysHolidayRequest(Number.isFinite(num) ? num : 0);
                        }}
                        class="w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pr-12 pl-3 text-right text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                      />
                      <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">
                        días
                      </span>
                    </div>
                  </div>
                </section>

                <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <h2 class="text-sm font-semibold text-stone-900">Ajustes de compras online</h2>
                  <div class="mt-3 space-y-3">
                    <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                      <label for="settings-sending-charge" class="text-sm text-stone-700">
                        Gastos de envío
                      </label>
                      <div class="relative w-full sm:w-48">
                        <input
                          id="settings-sending-charge"
                          type="number"
                          min="0"
                          step="0.01"
                          value={sendingCharge()}
                          onInput={(e) => {
                            const num = Number(e.currentTarget.value);
                            setSendingCharge(Number.isFinite(num) ? num : 0);
                          }}
                          class="w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pr-8 pl-3 text-right text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                        />
                        <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">
                          €
                        </span>
                      </div>
                    </div>

                    <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                      <label for="settings-free-charge-limit" class="text-sm text-stone-700">
                        Envíos gratis a partir de
                      </label>
                      <div class="relative w-full sm:w-48">
                        <input
                          id="settings-free-charge-limit"
                          type="number"
                          min="0"
                          step="0.01"
                          value={freeChargeLimit()}
                          onInput={(e) => {
                            const num = Number(e.currentTarget.value);
                            setFreeChargeLimit(Number.isFinite(num) ? num : 0);
                          }}
                          class="w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pr-8 pl-3 text-right text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                        />
                        <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">
                          €
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <div class="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 class="text-sm font-semibold text-stone-900">Animaciones de portada</h2>
                      <p class="mt-0.5 text-xs text-stone-500">
                        Activa o desactiva cada efecto estacional de la homepage. Las fechas
                        móviles se calculan automáticamente.
                      </p>
                    </div>
                    <span class="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                      {activeSeasonalCount()}/{SEASONAL_ANIMATION_IDS.length} activas
                    </span>
                  </div>

                  <div class="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <For each={seasonalSchedule}>
                      {(entry) => {
                        const isEnabled = () => seasonalAnimations()[entry.id];
                        return (
                          <label
                            for={`settings-seasonal-${entry.id}`}
                            class={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                              isEnabled()
                                ? "border-stone-200 bg-stone-50/50 hover:bg-stone-50"
                                : "border-stone-100 bg-stone-50/30 opacity-65 hover:opacity-85"
                            }`}
                          >
                            <div class="min-w-0">
                              <div class="flex items-center gap-1.5">
                                <span aria-hidden="true" class="text-sm leading-none">
                                  {entry.emoji}
                                </span>
                                <span class="truncate text-xs font-semibold text-stone-900">
                                  {entry.label}
                                </span>
                                <Show when={entry.isActiveNow && isEnabled()}>
                                  <span class="rounded-full bg-[#56ab29]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#36671b]">
                                    Activa hoy
                                  </span>
                                </Show>
                              </div>
                              <div class="mt-0.5 text-[11px] text-stone-500">
                                {entry.windowLabel}
                              </div>
                            </div>
                            <input
                              id={`settings-seasonal-${entry.id}`}
                              type="checkbox"
                              checked={isEnabled()}
                              onChange={(e) =>
                                toggleSeasonalAnimation(entry.id, e.currentTarget.checked)
                              }
                              class="h-4 w-4 shrink-0 rounded border-stone-300 accent-[#56ab29]"
                            />
                          </label>
                        );
                      }}
                    </For>
                  </div>
                </section>
              </form>
            )}
          </Show>
        </div>
      </div>

      <Show when={!loading() && settings()}>
        <AdminSaveBar
          formId="admin-ajustes-form"
          saving={saving()}
          disabled={!isDirty()}
          onReset={() => {
            const current = settings();
            if (current) {
              hydrate(current);
              setSaveError(null);
              setSaveSuccess(null);
            }
          }}
          label="Guardar cambios"
          error={saveError()}
          success={saveSuccess()}
        />
      </Show>
    </div>
  );
}
