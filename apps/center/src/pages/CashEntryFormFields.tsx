import type { DesktopCashEditableCenter, LegacyCenterId } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { UsableBonusOption } from "./CashEntryBonusAdvisor";
import { formatCurrencyEur } from "./cashDateUtils";

export type CashPaymentMethodSelection = "tarjeta" | "efectivo" | "bono" | "";

export interface CashEntryPrimaryFieldsProps {
  dateTimeLocal: string;
  onDateTimeChange: (value: string) => void;
  clientLabel: string;
  amountStr: string;
  onAmountChange: (value: string) => void;
  centerUser: LegacyCenterId;
  onCenterChange: (value: LegacyCenterId) => void;
  editableCenters: readonly DesktopCashEditableCenter[];
  description: string;
  onDescriptionChange: (value: string) => void;
  disabled: boolean;
  amountDisabled?: boolean;
  centerDisabled?: boolean;
}

export function CashEntryPrimaryFields(props: CashEntryPrimaryFieldsProps) {
  return (
    <>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="cash-entry-datetime" class="block text-xs font-medium text-stone-700">
            Fecha y hora *
          </label>
          <input
            id="cash-entry-datetime"
            type="datetime-local"
            value={props.dateTimeLocal}
            onInput={(e) => props.onDateTimeChange(e.currentTarget.value)}
            disabled={props.disabled}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
          />
        </div>

        <div>
          <label for="cash-entry-client" class="block text-xs font-medium text-stone-700">
            Cliente
          </label>
          <input
            id="cash-entry-client"
            type="text"
            value={props.clientLabel}
            disabled
            class="mt-1 w-full rounded-lg border border-stone-200 bg-stone-100 px-3 py-1.5 text-sm text-stone-600"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="cash-entry-amount" class="block text-xs font-medium text-stone-700">
            Valor (€) *
          </label>
          <input
            id="cash-entry-amount"
            type="number"
            step="0.01"
            placeholder="Ej. 45.00 o -20.00"
            value={props.amountStr}
            onInput={(e) => props.onAmountChange(e.currentTarget.value)}
            disabled={props.disabled || props.amountDisabled}
            autofocus
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100 disabled:text-stone-400"
          />
        </div>

        <div>
          <label for="cash-entry-center" class="block text-xs font-medium text-stone-700">
            Centro *
          </label>
          <select
            id="cash-entry-center"
            value={props.centerUser}
            onChange={(e) => props.onCenterChange(e.currentTarget.value as LegacyCenterId)}
            disabled={props.disabled || props.centerDisabled}
            class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100 disabled:text-stone-400"
          >
            <For each={props.editableCenters}>
              {(center) => <option value={center.id}>{center.label}</option>}
            </For>
          </select>
        </div>
      </div>

      <div>
        <label for="cash-entry-description" class="block text-xs font-medium text-stone-700">
          Descripción *
        </label>
        <textarea
          id="cash-entry-description"
          rows={2}
          maxLength={500}
          value={props.description}
          onInput={(e) => props.onDescriptionChange(e.currentTarget.value)}
          disabled={props.disabled}
          class="mt-1 w-full resize-y rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
        />
      </div>
    </>
  );
}

export interface PaymentTypeFieldsetProps {
  paymentType: CashPaymentMethodSelection;
  onChange: (value: "tarjeta" | "efectivo" | "bono") => void;
  disabled: boolean;
  usableBonuses?: readonly UsableBonusOption[];
  selectedBonusId?: string;
  onSelectBonusId?: (bonusId: string) => void;
}

function ExpandableBonusOption(props: {
  selected: boolean;
  bonuses: readonly UsableBonusOption[];
  selectedBonusId: string;
  disabled: boolean;
  onChooseBonusType: () => void;
  onSelectBonusId: (bonusId: string) => void;
}) {
  const activeBonus = () =>
    props.bonuses.find((b) => b.id === props.selectedBonusId) ?? props.bonuses[0];
  const headerBadge = () =>
    props.bonuses.length === 1
      ? `${props.bonuses[0]?.title} · ${props.bonuses[0]?.detail}`
      : `${props.bonuses.length} disponibles`;

  return (
    <div
      class={`mt-2 rounded-lg border transition ${
        props.selected
          ? "border-emerald-500 bg-emerald-50/70"
          : "border-emerald-200/90 bg-emerald-50/35 hover:bg-emerald-50/60"
      }`}
    >
      <label class="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-emerald-950">
        <span class="flex items-center gap-2">
          <input
            type="radio"
            name="cash-entry-type"
            value="bono"
            checked={props.selected}
            onChange={() => props.onChooseBonusType()}
            disabled={props.disabled}
            class="accent-emerald-600"
          />
          <span class="font-semibold">Usar bono</span>
        </span>
        <span class="truncate rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800">
          {headerBadge()}
        </span>
      </label>

      <Show when={props.selected}>
        <div class="space-y-2 border-t border-emerald-200/80 px-3 py-2.5 text-[11.5px] text-emerald-950">
          <Show when={props.bonuses.length > 1}>
            <div class="space-y-1.5">
              <For each={props.bonuses}>
                {(bonus) => (
                  <label class="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-emerald-200/80 bg-white/80 px-2.5 py-1.5">
                    <span class="flex min-w-0 items-center gap-2">
                      <input
                        type="radio"
                        name="cash-entry-bonus-id"
                        value={bonus.id}
                        checked={activeBonus()?.id === bonus.id}
                        onChange={() => props.onSelectBonusId(bonus.id)}
                        disabled={props.disabled}
                        class="accent-emerald-600"
                      />
                      <span class="truncate font-medium">{bonus.title}</span>
                    </span>
                    <span class="shrink-0 text-[10.5px] font-semibold text-emerald-700 tabular-nums">
                      {bonus.detail}
                    </span>
                  </label>
                )}
              </For>
            </div>
          </Show>

          <Show when={activeBonus()}>
            {(bonus) => (
              <div class="space-y-1 text-[11px] text-emerald-900">
                <Show
                  when={bonus().isCreditBonus}
                  fallback={
                    <p>
                      <span class="font-semibold">Se descontará:</span>{" "}
                      {bonus().redeemSummary || bonus().title}
                    </p>
                  }
                >
                  <p>
                    Se descontará el importe indicado arriba del saldo disponible (
                    <span class="font-semibold tabular-nums">
                      {formatCurrencyEur(bonus().remainingCredit)}
                    </span>
                    ).
                  </p>
                </Show>
                <Show when={bonus().partialCoverage}>
                  <p class="rounded bg-amber-100/80 px-2 py-1 text-[10.5px] font-medium text-amber-900">
                    Este bono cubre {bonus().redeemTreatmentIds.length} de {bonus().totalCartCount}{" "}
                    tratamientos de la cita. Recuerda cobrar el resto aparte.
                  </p>
                </Show>
                <Show when={bonus().remainingToPay > 0}>
                  <p class="text-[10.5px] font-medium text-amber-800">
                    Pendiente de pago en este bono: {formatCurrencyEur(bonus().remainingToPay)}
                  </p>
                </Show>
              </div>
            )}
          </Show>
        </div>
      </Show>
    </div>
  );
}

export function PaymentTypeFieldset(props: PaymentTypeFieldsetProps) {
  return (
    <fieldset>
      <legend class="block text-xs font-medium text-stone-700">Tipo *</legend>
      <div class="mt-1.5 grid grid-cols-2 gap-2.5">
        <label
          class={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
            props.paymentType === "tarjeta"
              ? "border-[#56ab29] bg-[#56ab29]/10 text-stone-900"
              : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
          }`}
        >
          <input
            type="radio"
            name="cash-entry-type"
            value="tarjeta"
            checked={props.paymentType === "tarjeta"}
            onChange={() => props.onChange("tarjeta")}
            disabled={props.disabled}
            class="accent-[#56ab29]"
          />
          <span>Tarjeta</span>
        </label>

        <label
          class={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
            props.paymentType === "efectivo"
              ? "border-[#56ab29] bg-[#56ab29]/10 text-stone-900"
              : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
          }`}
        >
          <input
            type="radio"
            name="cash-entry-type"
            value="efectivo"
            checked={props.paymentType === "efectivo"}
            onChange={() => props.onChange("efectivo")}
            disabled={props.disabled}
            class="accent-[#56ab29]"
          />
          <span>Efectivo</span>
        </label>
      </div>

      <Show when={(props.usableBonuses?.length ?? 0) > 0}>
        <ExpandableBonusOption
          selected={props.paymentType === "bono"}
          bonuses={props.usableBonuses ?? []}
          selectedBonusId={props.selectedBonusId ?? ""}
          disabled={props.disabled}
          onChooseBonusType={() => props.onChange("bono")}
          onSelectBonusId={(id) => props.onSelectBonusId?.(id)}
        />
      </Show>
    </fieldset>
  );
}
