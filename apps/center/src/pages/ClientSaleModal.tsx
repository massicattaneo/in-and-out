import type { DesktopApiClient } from "@in-and-out/api-client";
import type { LegacyCenterId } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import { formatCurrencyEur } from "./cashDateUtils";
import {
  executeClientSale,
  getDisplaySaleValue,
  getSaleAmountFieldLabel,
  getSaleInitialFormValues,
  getSaleModalTitle,
  getSaleTitleFieldLabel,
  isSaleTitleLocked,
  validateClientSaleInput,
  type ClientSaleModalConfig,
  type SalePaymentMethod,
} from "./clientSale/clientSaleSubmission";

export type { ClientSaleModalConfig };

export interface ClientSaleModalProps {
  open: boolean;
  config: ClientSaleModalConfig | null;
  clientId: string;
  editableCenters: readonly { id: LegacyCenterId; label: string }[];
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onCompleted: (clearedCart: boolean) => void;
}

interface SalePaymentTypeFieldsetProps {
  value: SalePaymentMethod | "";
  onChange: (method: SalePaymentMethod) => void;
}

function SalePaymentTypeFieldset(props: SalePaymentTypeFieldsetProps) {
  return (
    <fieldset>
      <legend class="block text-xs font-medium text-stone-700">Tipo *</legend>
      <div class="mt-1.5 grid grid-cols-2 gap-2">
        <label class="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800">
          <input
            type="radio"
            name="client-sale-type"
            value="tarjeta"
            checked={props.value === "tarjeta"}
            onChange={() => props.onChange("tarjeta")}
            class="accent-[#56ab29]"
          />
          <span>Tarjeta</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800">
          <input
            type="radio"
            name="client-sale-type"
            value="efectivo"
            checked={props.value === "efectivo"}
            onChange={() => props.onChange("efectivo")}
            class="accent-[#56ab29]"
          />
          <span>Efectivo</span>
        </label>
      </div>
    </fieldset>
  );
}

interface SaleTitleFieldProps {
  label: string;
  value: string;
  isCart: boolean;
  disabled: boolean;
  locked: boolean;
  onInput: (value: string) => void;
}

function SaleTitleField(props: SaleTitleFieldProps) {
  return (
    <div>
      <label for="client-sale-title" class="block text-xs font-medium text-stone-700">
        {props.label}
      </label>
      <Show
        when={props.isCart}
        fallback={
          <input
            id="client-sale-title"
            type="text"
            value={props.value}
            disabled={props.disabled || props.locked}
            onInput={(e) => props.onInput(e.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100 disabled:text-stone-600"
          />
        }
      >
        <textarea
          id="client-sale-title"
          rows={3}
          value={props.value}
          disabled={props.disabled}
          onInput={(e) => props.onInput(e.currentTarget.value)}
          class="mt-1 w-full resize-y rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </Show>
    </div>
  );
}

interface SaleAmountAndCenterFieldsProps {
  amountLabel: string;
  amountStr: string;
  centerId: LegacyCenterId;
  editableCenters: readonly { id: LegacyCenterId; label: string }[];
  disabled: boolean;
  onAmountInput: (value: string) => void;
  onCenterChange: (centerId: LegacyCenterId) => void;
}

function SaleAmountAndCenterFields(props: SaleAmountAndCenterFieldsProps) {
  return (
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
        <label for="client-sale-amount" class="block text-xs font-medium text-stone-700">
          {props.amountLabel}
        </label>
        <input
          id="client-sale-amount"
          type="number"
          step="0.01"
          min="0"
          value={props.amountStr}
          disabled={props.disabled}
          autofocus
          onInput={(e) => props.onAmountInput(e.currentTarget.value)}
          class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <Show when={props.editableCenters.length > 0}>
        <div>
          <label for="client-sale-center" class="block text-xs font-medium text-stone-700">
            Centro
          </label>
          <select
            id="client-sale-center"
            value={props.centerId}
            disabled={props.disabled}
            onChange={(e) => props.onCenterChange(e.currentTarget.value as LegacyCenterId)}
            class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
          >
            <For each={props.editableCenters}>{(c) => <option value={c.id}>{c.label}</option>}</For>
          </select>
        </div>
      </Show>
    </div>
  );
}

/** Unified modal for confirming cart purchases, preset/custom bonuses, gift credit cards, and promotions. */
export function ClientSaleModal(props: ClientSaleModalProps) {
  const [titleOrDesc, setTitleOrDesc] = createSignal("");
  const [amountStr, setAmountStr] = createSignal("");
  const [payType, setPayType] = createSignal<SalePaymentMethod | "">("");
  const [centerId, setCenterId] = createSignal<LegacyCenterId>("salitre");
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  createEffect(() => {
    const cfg = props.config;
    if (!props.open || !cfg) return;
    setErrorMsg(null);
    setPayType("");
    setCenterId(props.editableCenters[0]?.id ?? "salitre");

    const initial = getSaleInitialFormValues(cfg);
    setTitleOrDesc(initial.titleOrDesc);
    setAmountStr(initial.amountStr);
  });

  const displaySaleValue = () => getDisplaySaleValue(props.config);

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const cfg = props.config;
    if (submitting() || !cfg) return;

    const validated = validateClientSaleInput({
      config: cfg,
      titleOrDesc: titleOrDesc(),
      amountStr: amountStr(),
      payType: payType(),
    });
    if (!validated.ok) {
      setErrorMsg(validated.error);
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const clearedCart = await executeClientSale({
        desktopClient: props.desktopClient,
        clientId: props.clientId,
        centerId: centerId(),
        config: cfg,
        title: validated.title,
        amount: validated.amount,
        payType: validated.payType,
      });
      props.onCompleted(clearedCart);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo completar la operación.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DesktopModal
      open={props.open && Boolean(props.config)}
      titleId="client-sale-modal-title"
      title={getSaleModalTitle(props.config)}
      busy={submitting()}
      maxWidthClass="max-w-md"
      onClose={() => props.onClose()}
    >
      <form class="space-y-3.5 p-5" onSubmit={(e) => void handleSubmit(e)}>
        <Show when={displaySaleValue() !== null}>
          <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs font-medium text-stone-700">
            VALOR:{" "}
            <strong class="text-stone-900 tabular-nums">
              {formatCurrencyEur(displaySaleValue() ?? 0)}
            </strong>
          </div>
        </Show>

        <SaleTitleField
          label={getSaleTitleFieldLabel(props.config)}
          value={titleOrDesc()}
          isCart={props.config?.kind === "cart"}
          disabled={submitting()}
          locked={isSaleTitleLocked(props.config)}
          onInput={setTitleOrDesc}
        />

        <SaleAmountAndCenterFields
          amountLabel={getSaleAmountFieldLabel(props.config)}
          amountStr={amountStr()}
          centerId={centerId()}
          editableCenters={props.editableCenters}
          disabled={submitting()}
          onAmountInput={setAmountStr}
          onCenterChange={setCenterId}
        />

        <SalePaymentTypeFieldset value={payType()} onChange={setPayType} />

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

        <div class="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={submitting()}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {submitting() ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
