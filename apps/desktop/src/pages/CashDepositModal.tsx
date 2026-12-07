import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopCashEditableCenter, LegacyCenterId } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import { buildDefaultMadridDatetimeLocal, madridDatetimeLocalToUtcMs } from "./cashDateUtils";

export interface CashDepositModalProps {
  open: boolean;
  selectedDate: string;
  editableCenters: readonly DesktopCashEditableCenter[];
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onSaved: (entryDateMs: number) => void;
}

/** Modal for recording a bank cash deposit (`+ DEPOSITO`). */
export function CashDepositModal(props: CashDepositModalProps) {
  const [dateTimeLocal, setDateTimeLocal] = createSignal("");
  const [amountStr, setAmountStr] = createSignal("");
  const [centerUser, setCenterUser] = createSignal<LegacyCenterId>("salitre");
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  createEffect(() => {
    if (!props.open) return;
    setErrorMsg(null);
    setDateTimeLocal(buildDefaultMadridDatetimeLocal(props.selectedDate));
    setAmountStr("");
    setCenterUser(props.editableCenters[0]?.id ?? "salitre");
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (submitting()) return;

    const timestampMs = madridDatetimeLocalToUtcMs(dateTimeLocal());
    if (timestampMs === null) {
      setErrorMsg("Introduce una fecha y hora válidas.");
      return;
    }

    const parsedAmount = Number(amountStr().replace(",", ".").trim());
    if (!amountStr().trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg("Introduce un valor positivo mayor que 0.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      await props.desktopClient.cash.createDeposit.mutate({
        amount: parsedAmount,
        date: timestampMs,
        user: centerUser(),
      });
      props.onSaved(timestampMs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo registrar el depósito.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DesktopModal
      open={props.open}
      titleId="cash-deposit-modal-title"
      title="Nuevo depósito"
      subtitle="Registra un ingreso de efectivo en el banco (Deposito en Banco)."
      busy={submitting()}
      maxWidthClass="max-w-md"
      onClose={props.onClose}
    >
      <form
        class="flex min-h-0 flex-1 flex-col overflow-y-auto p-5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div class="space-y-3.5">
          <div>
            <label for="cash-deposit-datetime" class="block text-xs font-medium text-stone-700">
              Fecha y hora *
            </label>
            <input
              id="cash-deposit-datetime"
              type="datetime-local"
              value={dateTimeLocal()}
              onInput={(e) => setDateTimeLocal(e.currentTarget.value)}
              disabled={submitting()}
              class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
            />
          </div>

          <div>
            <label for="cash-deposit-amount" class="block text-xs font-medium text-stone-700">
              Valor (positivo) *
            </label>
            <input
              id="cash-deposit-amount"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="Ej. 500.00"
              value={amountStr()}
              onInput={(e) => setAmountStr(e.currentTarget.value)}
              disabled={submitting()}
              autofocus
              class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
            />
          </div>

          <div>
            <label for="cash-deposit-center" class="block text-xs font-medium text-stone-700">
              Centro *
            </label>
            <select
              id="cash-deposit-center"
              value={centerUser()}
              onChange={(e) => setCenterUser(e.currentTarget.value as LegacyCenterId)}
              disabled={submitting()}
              class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
            >
              <For each={props.editableCenters}>
                {(center) => <option value={center.id}>{center.label}</option>}
              </For>
            </select>
          </div>

          <Show when={errorMsg()}>
            {(err) => (
              <p
                role="alert"
                class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                {err()}
              </p>
            )}
          </Show>
        </div>

        <div class="mt-5 flex items-center justify-end gap-2 border-t border-stone-100 pt-3.5">
          <button
            type="button"
            disabled={submitting()}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:opacity-50"
          >
            {submitting() ? "Guardando..." : "Guardar depósito"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
