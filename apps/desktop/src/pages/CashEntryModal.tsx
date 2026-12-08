import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopCashEditableCenter,
  DesktopCashEntry,
  DesktopClientSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import {
  buildDefaultMadridDatetimeLocal,
  madridDatetimeLocalToUtcMs,
  toMadridDatetimeLocal,
} from "./cashDateUtils";

export interface CashEntryModalProps {
  open: boolean;
  mode: "create" | "edit";
  selectedDate: string;
  entry?: DesktopCashEntry | null;
  client?: DesktopClientSummary | null;
  initialAmount?: number;
  initialDescription?: string;
  initialCart?: readonly string[];
  initialCenterId?: LegacyCenterId;
  editableCenters: readonly DesktopCashEditableCenter[];
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onSaved: (entryDateMs: number) => void;
}

/** Modal for creating (`+ CAJA` / client click) or editing (`MODIFICA CAJA`) a cash movement. */
export function CashEntryModal(props: CashEntryModalProps) {
  const [dateTimeLocal, setDateTimeLocal] = createSignal("");
  const [amountStr, setAmountStr] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [paymentType, setPaymentType] = createSignal<"tarjeta" | "efectivo" | "">("");
  const [centerUser, setCenterUser] = createSignal<LegacyCenterId>("salitre");
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  createEffect(() => {
    if (!props.open) return;
    setErrorMsg(null);
    const defaultCenter = props.editableCenters[0]?.id ?? "salitre";
    if (props.mode === "edit" && props.entry) {
      setDateTimeLocal(toMadridDatetimeLocal(props.entry.date));
      setAmountStr(String(props.entry.amount));
      setDescription(props.entry.description);
      setPaymentType(props.entry.type === "tarjeta" ? "tarjeta" : "efectivo");
      setCenterUser(props.entry.user);
    } else {
      const preferredCenter =
        props.initialCenterId && props.editableCenters.some((c) => c.id === props.initialCenterId)
          ? props.initialCenterId
          : defaultCenter;
      setDateTimeLocal(buildDefaultMadridDatetimeLocal(props.selectedDate));
      setAmountStr(props.initialAmount !== undefined ? String(props.initialAmount) : "");
      setDescription(props.initialDescription ?? "");
      setPaymentType("");
      setCenterUser(preferredCenter);
    }
  });

  const clientLabel = () => {
    if (props.mode === "edit" && props.entry) {
      return props.entry.clientName || "SIN CONTACTO";
    }
    if (props.client) {
      return [props.client.name, props.client.surname].filter(Boolean).join(" ") || "SIN CONTACTO";
    }
    return "SIN CONTACTO";
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (submitting()) return;

    const timestampMs = madridDatetimeLocalToUtcMs(dateTimeLocal());
    if (timestampMs === null) {
      setErrorMsg("Introduce una fecha y hora válidas.");
      return;
    }

    const parsedAmount = Number(amountStr().replace(",", ".").trim());
    if (!amountStr().trim() || !Number.isFinite(parsedAmount)) {
      setErrorMsg("Introduce un valor numérico válido.");
      return;
    }

    const cleanDescription = description().trim();
    if (!cleanDescription) {
      setErrorMsg("La descripción es obligatoria.");
      return;
    }

    const chosenType = paymentType();
    if (chosenType !== "tarjeta" && chosenType !== "efectivo") {
      setErrorMsg("Selecciona el tipo de pago (Tarjeta o Efectivo).");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (props.mode === "edit" && props.entry) {
        await props.desktopClient.cash.update.mutate({
          id: props.entry.id,
          amount: parsedAmount,
          date: timestampMs,
          description: cleanDescription,
          type: chosenType,
          user: centerUser(),
        });
      } else {
        await props.desktopClient.cash.create.mutate({
          amount: parsedAmount,
          clientId: props.client?.id ?? "",
          date: timestampMs,
          description: cleanDescription,
          type: chosenType,
          user: centerUser(),
          ...(props.initialCart && props.initialCart.length > 0
            ? { cart: [...props.initialCart] }
            : {}),
        });
      }
      props.onSaved(timestampMs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo guardar el movimiento.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DesktopModal
      open={props.open}
      titleId="cash-entry-modal-title"
      title={props.mode === "edit" ? "Modifica caja" : "Nueva caja"}
      subtitle={
        props.mode === "edit"
          ? "Actualiza los datos del movimiento de caja."
          : "Registra un cobro o gasto en caja."
      }
      busy={submitting()}
      onClose={props.onClose}
    >
      <form
        class="flex min-h-0 flex-1 flex-col overflow-y-auto p-5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div class="space-y-3.5">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label for="cash-entry-datetime" class="block text-xs font-medium text-stone-700">
                Fecha y hora *
              </label>
              <input
                id="cash-entry-datetime"
                type="datetime-local"
                value={dateTimeLocal()}
                onInput={(e) => setDateTimeLocal(e.currentTarget.value)}
                disabled={submitting()}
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
                value={clientLabel()}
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
                value={amountStr()}
                onInput={(e) => setAmountStr(e.currentTarget.value)}
                disabled={submitting()}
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
          </div>

          <div>
            <label for="cash-entry-description" class="block text-xs font-medium text-stone-700">
              Descripción *
            </label>
            <textarea
              id="cash-entry-description"
              rows={2}
              maxLength={500}
              value={description()}
              onInput={(e) => setDescription(e.currentTarget.value)}
              disabled={submitting()}
              class="mt-1 w-full resize-y rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
            />
          </div>

          <fieldset>
            <legend class="block text-xs font-medium text-stone-700">Tipo *</legend>
            <div class="mt-1.5 grid grid-cols-2 gap-2.5">
              <label
                class={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  paymentType() === "tarjeta"
                    ? "border-[#56ab29] bg-[#56ab29]/10 text-stone-900"
                    : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                }`}
              >
                <input
                  type="radio"
                  name="cash-entry-type"
                  value="tarjeta"
                  checked={paymentType() === "tarjeta"}
                  onChange={() => setPaymentType("tarjeta")}
                  disabled={submitting()}
                  class="accent-[#56ab29]"
                />
                <span>Tarjeta</span>
              </label>

              <label
                class={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  paymentType() === "efectivo"
                    ? "border-[#56ab29] bg-[#56ab29]/10 text-stone-900"
                    : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                }`}
              >
                <input
                  type="radio"
                  name="cash-entry-type"
                  value="efectivo"
                  checked={paymentType() === "efectivo"}
                  onChange={() => setPaymentType("efectivo")}
                  disabled={submitting()}
                  class="accent-[#56ab29]"
                />
                <span>Efectivo</span>
              </label>
            </div>
          </fieldset>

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
            {submitting() ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
