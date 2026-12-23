import type { LegacyCenterId } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";

export interface CompletePayBonusModalProps {
  open: boolean;
  defaultAmount: number;
  editableCenters: readonly { id: LegacyCenterId; label: string }[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    amount: number;
    type: "tarjeta" | "efectivo";
    centerId?: LegacyCenterId;
  }) => void;
}

export function CompletePayBonusModal(props: CompletePayBonusModalProps) {
  const [amountStr, setAmountStr] = createSignal("");
  const [payType, setPayType] = createSignal<"tarjeta" | "efectivo" | "">("");
  const [centerId, setCenterId] = createSignal<LegacyCenterId>("salitre");
  const [localError, setLocalError] = createSignal<string | null>(null);

  createEffect(() => {
    if (props.open) {
      setAmountStr(props.defaultAmount > 0 ? props.defaultAmount.toFixed(2) : "");
      setPayType("");
      setCenterId(props.editableCenters[0]?.id ?? "salitre");
      setLocalError(null);
    }
  });

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const parsed = Number(amountStr().replace(",", ".").trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setLocalError("Introduce un importe positivo válido.");
      return;
    }
    const chosenType = payType();
    if (chosenType !== "tarjeta" && chosenType !== "efectivo") {
      setLocalError("Selecciona Tarjeta o Efectivo.");
      return;
    }
    setLocalError(null);
    props.onSubmit({ amount: parsed, type: chosenType, centerId: centerId() });
  };

  return (
    <DesktopModal
      open={props.open}
      titleId="complete-pay-bonus-title"
      title="Completa el pago del bono"
      busy={props.busy}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <form class="space-y-3.5 p-5" onSubmit={handleSubmit}>
        <div>
          <label for="bonus-pay-amount" class="block text-xs font-medium text-stone-700">
            Valor (€) *
          </label>
          <input
            id="bonus-pay-amount"
            type="number"
            step="0.01"
            min="0.01"
            value={amountStr()}
            onInput={(e) => setAmountStr(e.currentTarget.value)}
            disabled={props.busy}
            autofocus
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <Show when={props.editableCenters.length > 1}>
          <div>
            <label for="bonus-pay-center" class="block text-xs font-medium text-stone-700">
              Centro
            </label>
            <select
              id="bonus-pay-center"
              value={centerId()}
              onChange={(e) => setCenterId(e.currentTarget.value as LegacyCenterId)}
              disabled={props.busy}
              class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
            >
              <For each={props.editableCenters}>
                {(c) => <option value={c.id}>{c.label}</option>}
              </For>
            </select>
          </div>
        </Show>

        <fieldset>
          <legend class="block text-xs font-medium text-stone-700">Tipo *</legend>
          <div class="mt-1.5 grid grid-cols-2 gap-2">
            <label class="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800">
              <input
                type="radio"
                name="bonus-pay-type"
                value="tarjeta"
                checked={payType() === "tarjeta"}
                onChange={() => setPayType("tarjeta")}
                class="accent-[#56ab29]"
              />
              <span>Tarjeta</span>
            </label>
            <label class="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800">
              <input
                type="radio"
                name="bonus-pay-type"
                value="efectivo"
                checked={payType() === "efectivo"}
                onChange={() => setPayType("efectivo")}
                class="accent-[#56ab29]"
              />
              <span>Efectivo</span>
            </label>
          </div>
        </fieldset>

        <Show when={localError() ?? props.error}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={props.busy}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {props.busy ? "Guardando..." : "Guardar pago"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}

export interface UseCreditBonusModalProps {
  open: boolean;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (payload: { amount: number; note: string }) => void;
}

export function UseCreditBonusModal(props: UseCreditBonusModalProps) {
  const [amountStr, setAmountStr] = createSignal("");
  const [note, setNote] = createSignal("");
  const [localError, setLocalError] = createSignal<string | null>(null);

  createEffect(() => {
    if (props.open) {
      setAmountStr("");
      setNote("");
      setLocalError(null);
    }
  });

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const parsed = Number(amountStr().replace(",", ".").trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setLocalError("Introduce un valor positivo mayor que 0.");
      return;
    }
    const cleanNote = note().trim();
    if (!cleanNote) {
      setLocalError("La nota es obligatoria.");
      return;
    }
    setLocalError(null);
    props.onSubmit({ amount: parsed, note: cleanNote });
  };

  return (
    <DesktopModal
      open={props.open}
      titleId="use-credit-bonus-title"
      title="Utilizar bono"
      busy={props.busy}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <form class="space-y-3.5 p-5" onSubmit={handleSubmit}>
        <div>
          <label for="credit-bonus-amount" class="block text-xs font-medium text-stone-700">
            Valor (positivo para quitar) *
          </label>
          <input
            id="credit-bonus-amount"
            type="number"
            step="0.01"
            min="0.01"
            value={amountStr()}
            onInput={(e) => setAmountStr(e.currentTarget.value)}
            disabled={props.busy}
            autofocus
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <div>
          <label for="credit-bonus-note" class="block text-xs font-medium text-stone-700">
            Nota *
          </label>
          <input
            id="credit-bonus-note"
            type="text"
            maxLength={300}
            value={note()}
            onInput={(e) => setNote(e.currentTarget.value)}
            disabled={props.busy}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <Show when={localError() ?? props.error}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={props.busy}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {props.busy ? "Guardando..." : "Descontar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
