import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientSummary, LegacyCenterId } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import { formatClientPhone } from "./ClientSearchRail";

export interface ConfirmActionDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmActionDialog(props: ConfirmActionDialogProps) {
  return (
    <DesktopModal
      open={props.open}
      titleId="confirm-action-dialog-title"
      title={props.title}
      busy={props.busy}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <div class="p-5">
        <p class="text-sm text-stone-700">{props.message}</p>
        <Show when={props.error}>
          {(err) => (
            <p
              role="alert"
              class="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>
        <div class="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onConfirm()}
            class={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50 ${
              props.danger ? "bg-rose-600 hover:bg-rose-700" : "bg-[#56ab29] hover:bg-[#499322]"
            }`}
          >
            {props.busy ? "Procesando..." : (props.confirmLabel ?? "Confirmar")}
          </button>
        </div>
      </div>
    </DesktopModal>
  );
}

export interface PromptCodeDialogProps {
  open: boolean;
  title: string;
  message: string;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (code: string) => void;
}

export function PromptCodeDialog(props: PromptCodeDialogProps) {
  const [code, setCode] = createSignal("");

  createEffect(() => {
    if (props.open) setCode("");
  });

  return (
    <DesktopModal
      open={props.open}
      titleId="prompt-code-dialog-title"
      title={props.title}
      busy={props.busy}
      maxWidthClass="max-w-sm"
      onClose={() => props.onClose()}
    >
      <form
        class="p-5"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSubmit(code().trim());
        }}
      >
        <p class="text-sm text-stone-700">{props.message}</p>
        <input
          type="password"
          aria-label="Código"
          value={code()}
          onInput={(e) => setCode(e.currentTarget.value)}
          disabled={props.busy}
          autofocus
          class="mt-3 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
        <Show when={props.error}>
          {(err) => (
            <p
              role="alert"
              class="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>
        <div class="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={props.busy}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:opacity-50"
          >
            {props.busy ? "Verificando..." : "Confirmar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}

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

export interface GiftOrderToClientModalProps {
  open: boolean;
  itemTitle: string;
  desktopClient: DesktopApiClient;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (targetClientId: string) => void;
}

export function GiftOrderToClientModal(props: GiftOrderToClientModalProps) {
  const [search, setSearch] = createSignal("");
  const [results, setResults] = createSignal<DesktopClientSummary[]>([]);
  const [selected, setSelected] = createSignal<DesktopClientSummary | null>(null);
  const [loading, setLoading] = createSignal(false);

  const loadClients = async (query: string) => {
    setLoading(true);
    try {
      const res = await props.desktopClient.clients.list.query({
        offset: 0,
        limit: 30,
        ...(query.trim() ? { search: query.trim() } : {}),
      });
      setResults(res.items);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (props.open) {
      setSearch("");
      setSelected(null);
      void loadClients("");
    }
  });

  return (
    <DesktopModal
      open={props.open}
      titleId="gift-order-client-title"
      title="Convertir en bono para cliente"
      subtitle={props.itemTitle}
      busy={props.busy}
      onClose={() => props.onClose()}
    >
      <div class="space-y-3 p-5">
        <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
          Seleccionado:{" "}
          <strong class="text-stone-900">
            {selected() ? `${selected()!.name} ${selected()!.surname}`.trim() : "NINGUNO"}
          </strong>
        </div>

        <input
          type="text"
          aria-label="Buscar cliente destinatario"
          placeholder="Buscar cliente por nombre, teléfono o email..."
          value={search()}
          onInput={(e) => {
            const val = e.currentTarget.value;
            setSearch(val);
            void loadClients(val);
          }}
          class="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />

        <div class="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-stone-200 p-1.5">
          <Show when={!loading()} fallback={<p class="p-2 text-xs text-stone-500">Buscando...</p>}>
            <For each={results()}>
              {(cli) => (
                <button
                  type="button"
                  onClick={() => setSelected(cli)}
                  class={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                    selected()?.id === cli.id
                      ? "bg-[#56ab29]/20 font-semibold text-stone-900"
                      : "hover:bg-stone-100"
                  }`}
                >
                  <span class="capitalize">
                    {cli.name.toLowerCase()} {cli.surname.toLowerCase()}
                  </span>
                  <span class="text-stone-500 tabular-nums">{formatClientPhone(cli.tel)}</span>
                </button>
              )}
            </For>
          </Show>
        </div>

        <Show when={props.error}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        <div class="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!selected() || props.busy}
            onClick={() => {
              const target = selected();
              if (target) props.onConfirm(target.id);
            }}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {props.busy ? "Convirtiendo..." : "Confirmar regalo"}
          </button>
        </div>
      </div>
    </DesktopModal>
  );
}
