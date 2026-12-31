import { formatEur, roundCurrency, type AdminSettingsOutput } from "@in-and-out/domain";
import { For, Show } from "solid-js";

function parseNumberOrZero(rawValue: string): number {
  const num = Number(rawValue);
  return Number.isFinite(num) ? num : 0;
}

export interface BookingOnlineSectionProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
}

export function BookingOnlineSection(props: BookingOnlineSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex items-center justify-between gap-4">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Reservas online</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Activa o desactiva temporalmente la reserva de citas desde la web y la app de clientes.
          </p>
        </div>
        <label class="inline-flex cursor-pointer items-center gap-2.5">
          <input
            id="settings-booking-online"
            type="checkbox"
            checked={props.enabled}
            onChange={(e) => props.onToggle(e.currentTarget.checked)}
            class="h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
          />
          <span class="text-xs font-semibold text-stone-800">
            {props.enabled ? "Habilitadas" : "Deshabilitadas"}
          </span>
        </label>
      </div>
    </section>
  );
}

export interface AiModeSectionProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
}

export function AiModeSection(props: AiModeSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex items-center justify-between gap-4">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">AI Mode en la web</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Activa o desactiva el asistente AI Mode en la web de clientes.
          </p>
        </div>
        <label class="inline-flex cursor-pointer items-center gap-2.5">
          <input
            id="settings-ai-mode"
            type="checkbox"
            checked={props.enabled}
            onChange={(e) => props.onToggle(e.currentTarget.checked)}
            class="h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
          />
          <span class="text-xs font-semibold text-stone-800">
            {props.enabled ? "Habilitado" : "Deshabilitado"}
          </span>
        </label>
      </div>
    </section>
  );
}

export interface CashAdjustmentsSectionProps {
  physicalCenters: AdminSettingsOutput["physicalCenters"];
  cashAdjustments: Record<string, number>;
  cashDrawerRawTotals?: Record<string, number>;
  onCashChange: (centerId: string, rawValue: string) => void;
  onResetCashToZero: (centerId: string) => void;
}

export function CashAdjustmentsSection(props: CashAdjustmentsSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <h2 class="text-sm font-semibold text-stone-900">Ajustes de caja</h2>
      <p class="mt-0.5 text-xs text-stone-500">
        Importe base de ajuste en efectivo por centro físico activo.
      </p>

      <div class="mt-4 space-y-3">
        <Show
          when={props.physicalCenters.length > 0}
          fallback={<p class="text-xs text-stone-400">No hay centros físicos activos.</p>}
        >
          <For each={props.physicalCenters}>
            {(center) => {
              const rawTotal = () => props.cashDrawerRawTotals?.[center.id] ?? 0;
              const adjustment = () => props.cashAdjustments[center.id] ?? 0;
              const currentCash = () => roundCurrency(rawTotal() + adjustment());
              const isAlreadyZero = () => Math.abs(currentCash()) < 0.005;

              return (
                <div class="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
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
                    <Show when={props.cashDrawerRawTotals !== undefined}>
                      <p class="mt-0.5 pl-4.5 text-[11px] text-stone-500 tabular-nums">
                        Caja actual:{" "}
                        <span
                          class={
                            isAlreadyZero()
                              ? "font-semibold text-emerald-700"
                              : "font-semibold text-stone-800"
                          }
                        >
                          {formatEur(currentCash(), { decimals: 2 })}
                        </span>
                      </p>
                    </Show>
                  </div>

                  <div class="flex items-center gap-2">
                    <div class="relative w-full sm:w-44">
                      <input
                        id={`cash-adjustment-${center.id}`}
                        type="number"
                        step="0.01"
                        value={adjustment()}
                        onInput={(e) => props.onCashChange(center.id, e.currentTarget.value)}
                        class="w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pr-8 pl-3 text-right text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                      />
                      <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">
                        €
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={props.cashDrawerRawTotals === undefined || isAlreadyZero()}
                      onClick={() => props.onResetCashToZero(center.id)}
                      title={`Ajustar a ${formatEur(roundCurrency(-rawTotal()) || 0, { decimals: 2 })} para dejar la caja en 0,00 €`}
                      class="shrink-0 cursor-pointer rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:border-[#56ab29] hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Poner a 0
                    </button>
                  </div>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </section>
  );
}

export interface EmployeeHolidaySectionProps {
  minDaysHolidayRequest: number;
  onMinDaysChange: (days: number) => void;
}

export function EmployeeHolidaySection(props: EmployeeHolidaySectionProps) {
  return (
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
            value={props.minDaysHolidayRequest}
            onInput={(e) => props.onMinDaysChange(parseNumberOrZero(e.currentTarget.value))}
            class="w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pr-12 pl-3 text-right text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          />
          <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">
            días
          </span>
        </div>
      </div>
    </section>
  );
}

export interface OnlineShippingSectionProps {
  sendingCharge: number;
  freeChargeLimit: number;
  onSendingChargeChange: (amount: number) => void;
  onFreeChargeLimitChange: (amount: number) => void;
}

export function OnlineShippingSection(props: OnlineShippingSectionProps) {
  return (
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
              value={props.sendingCharge}
              onInput={(e) => props.onSendingChargeChange(parseNumberOrZero(e.currentTarget.value))}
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
              value={props.freeChargeLimit}
              onInput={(e) =>
                props.onFreeChargeLimitChange(parseNumberOrZero(e.currentTarget.value))
              }
              class="w-full rounded-xl border border-stone-300 bg-stone-50/50 py-2 pr-8 pl-3 text-right text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
            <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">
              €
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
