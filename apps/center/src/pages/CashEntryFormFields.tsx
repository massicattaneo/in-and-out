import type { DesktopCashEditableCenter, LegacyCenterId } from "@in-and-out/domain";
import { For } from "solid-js";

export type CashPaymentMethodSelection = "tarjeta" | "efectivo" | "";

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
            disabled={props.disabled}
            autofocus
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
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
            disabled={props.disabled}
            class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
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
  onChange: (value: "tarjeta" | "efectivo") => void;
  disabled: boolean;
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
    </fieldset>
  );
}
