import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopCashEditableCenter,
  DesktopCashEntry,
  DesktopClientSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, Show } from "solid-js";
import {
  CashEntryBonusBanner,
  redeemSelectedBonus,
  useCashEntryBonusAdvisor,
  type UsableBonusOption,
} from "./CashEntryBonusAdvisor";
import {
  CashEntryPrimaryFields,
  PaymentTypeFieldset,
  type CashPaymentMethodSelection,
} from "./CashEntryFormFields";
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
  bookingId?: string;
  editableCenters: readonly DesktopCashEditableCenter[];
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onSaved: (entryDateMs: number, paidVia?: "cash" | "bonus") => void;
}

interface ValidatedCashEntryInput {
  amount: number;
  date: number;
  description: string;
  type: "tarjeta" | "efectivo";
}

function resolveClientLabel(
  entryContext: Pick<CashEntryModalProps, "mode" | "entry" | "client">,
): string {
  if (entryContext.mode === "edit" && entryContext.entry) {
    return entryContext.entry.clientName || "SIN CONTACTO";
  }
  if (entryContext.client) {
    return (
      [entryContext.client.name, entryContext.client.surname].filter(Boolean).join(" ") ||
      "SIN CONTACTO"
    );
  }
  return "SIN CONTACTO";
}

function resolveInitialFormState(entryContext: CashEntryModalProps): {
  dateTimeLocal: string;
  amountStr: string;
  description: string;
  paymentType: CashPaymentMethodSelection;
  centerUser: LegacyCenterId;
} {
  const defaultCenter = entryContext.editableCenters[0]?.id ?? "salitre";
  if (entryContext.mode === "edit" && entryContext.entry) {
    return {
      dateTimeLocal: toMadridDatetimeLocal(entryContext.entry.date),
      amountStr: String(entryContext.entry.amount),
      description: entryContext.entry.description,
      paymentType: entryContext.entry.type === "tarjeta" ? "tarjeta" : "efectivo",
      centerUser: entryContext.entry.user,
    };
  }
  const preferredCenter =
    entryContext.initialCenterId &&
    entryContext.editableCenters.some((c) => c.id === entryContext.initialCenterId)
      ? entryContext.initialCenterId
      : defaultCenter;
  return {
    dateTimeLocal: buildDefaultMadridDatetimeLocal(entryContext.selectedDate),
    amountStr: entryContext.initialAmount !== undefined ? String(entryContext.initialAmount) : "",
    description: entryContext.initialDescription ?? "",
    paymentType: "",
    centerUser: preferredCenter,
  };
}

function validateCashEntryInput(input: {
  dateTimeLocal: string;
  amountStr: string;
  description: string;
  paymentType: CashPaymentMethodSelection;
}): { ok: true; value: ValidatedCashEntryInput } | { ok: false; error: string } {
  const timestampMs = madridDatetimeLocalToUtcMs(input.dateTimeLocal);
  if (timestampMs === null) {
    return { ok: false, error: "Introduce una fecha y hora válidas." };
  }

  const parsedAmount = Number(input.amountStr.replace(",", ".").trim());
  if (!input.amountStr.trim() || !Number.isFinite(parsedAmount)) {
    return { ok: false, error: "Introduce un valor numérico válido." };
  }

  const cleanDescription = input.description.trim();
  if (!cleanDescription) {
    return { ok: false, error: "La descripción es obligatoria." };
  }

  if (input.paymentType !== "tarjeta" && input.paymentType !== "efectivo") {
    return { ok: false, error: "Selecciona el tipo de pago (Tarjeta o Efectivo)." };
  }

  return {
    ok: true,
    value: {
      amount: parsedAmount,
      date: timestampMs,
      description: cleanDescription,
      type: input.paymentType,
    },
  };
}

async function persistCashEntry(
  entryContext: CashEntryModalProps,
  validated: ValidatedCashEntryInput,
  centerUser: LegacyCenterId,
): Promise<void> {
  if (entryContext.mode === "edit" && entryContext.entry) {
    await entryContext.desktopClient.cash.update.mutate({
      id: entryContext.entry.id,
      amount: validated.amount,
      date: validated.date,
      description: validated.description,
      type: validated.type,
      user: centerUser,
    });
    return;
  }

  const cleanBookingId = entryContext.bookingId?.trim() ?? "";
  await entryContext.desktopClient.cash.create.mutate({
    amount: validated.amount,
    clientId: entryContext.client?.id ?? "",
    date: validated.date,
    description: validated.description,
    type: validated.type,
    user: centerUser,
    ...(entryContext.initialCart && entryContext.initialCart.length > 0
      ? { cart: [...entryContext.initialCart] }
      : {}),
    ...(cleanBookingId ? { bookingId: cleanBookingId } : {}),
  });
}

async function submitCashEntryForm(params: {
  entryContext: CashEntryModalProps;
  dateTimeLocal: string;
  amountStr: string;
  description: string;
  paymentType: CashPaymentMethodSelection;
  centerUser: LegacyCenterId;
  activeBonus: UsableBonusOption | null;
}): Promise<{ ok: true; dateMs: number; paidVia: "cash" | "bonus" } | { ok: false; error: string }> {
  if (params.paymentType === "bono") {
    if (!params.activeBonus) return { ok: false, error: "Selecciona un bono disponible." };
    const result = await redeemSelectedBonus({
      desktopClient: params.entryContext.desktopClient,
      bonus: params.activeBonus,
      amountStr: params.amountStr,
      description: params.description,
    });
    return result.ok ? { ok: true, dateMs: Date.now(), paidVia: "bonus" } : result;
  }

  const validation = validateCashEntryInput({
    dateTimeLocal: params.dateTimeLocal,
    amountStr: params.amountStr,
    description: params.description,
    paymentType: params.paymentType,
  });
  if (!validation.ok) return validation;
  await persistCashEntry(params.entryContext, validation.value, params.centerUser);
  return { ok: true, dateMs: validation.value.date, paidVia: "cash" };
}

function resolveCashSubmitLabel(submitting: boolean, isUsingBonus: boolean): string {
  if (submitting) return isUsingBonus ? "Descontando..." : "Guardando...";
  return isUsingBonus ? "Descontar bono" : "Guardar";
}

/** Modal for creating (`+ CAJA` / client click) or editing (`MODIFICA CAJA`) a cash movement. */
export function CashEntryModal(props: CashEntryModalProps) {
  const [dateTimeLocal, setDateTimeLocal] = createSignal("");
  const [amountStr, setAmountStr] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [paymentType, setPaymentType] = createSignal<CashPaymentMethodSelection>("");
  const [selectedBonusId, setSelectedBonusId] = createSignal("");
  const [centerUser, setCenterUser] = createSignal<LegacyCenterId>("salitre");
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  const advisor = useCashEntryBonusAdvisor({
    open: () => props.open,
    mode: () => props.mode,
    clientId: () => props.client?.id ?? null,
    initialCart: () => props.initialCart,
    desktopClient: () => props.desktopClient,
  });

  const activeBonus = createMemo(() => {
    const list = advisor().usable;
    return list.find((b) => b.id === selectedBonusId()) ?? list[0] ?? null;
  });
  const isUsingBonus = () => paymentType() === "bono" && Boolean(activeBonus());
  const isUsingSessionBonus = () => isUsingBonus() && !activeBonus()?.isCreditBonus;

  createEffect(() => {
    if (!props.open) return;
    setErrorMsg(null);
    setSelectedBonusId("");
    const initial = resolveInitialFormState(props);
    setDateTimeLocal(initial.dateTimeLocal);
    setAmountStr(initial.amountStr);
    setDescription(initial.description);
    setPaymentType(initial.paymentType);
    setCenterUser(initial.centerUser);
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (submitting()) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const outcome = await submitCashEntryForm({
        entryContext: props,
        dateTimeLocal: dateTimeLocal(),
        amountStr: amountStr(),
        description: description(),
        paymentType: paymentType(),
        centerUser: centerUser(),
        activeBonus: activeBonus(),
      });
      if (!outcome.ok) setErrorMsg(outcome.error);
      else props.onSaved(outcome.dateMs, outcome.paidVia);
    } catch (err) {
      const fallback = isUsingBonus()
        ? "No se pudo descontar el bono."
        : "No se pudo guardar el movimiento.";
      setErrorMsg(err instanceof Error ? err.message : fallback);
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
          <CashEntryBonusBanner
            open={props.open}
            mode={props.mode}
            clientId={props.client?.id ?? null}
            advisor={advisor()}
            isUsingBonus={isUsingBonus()}
            onSelectUseBonus={() => setPaymentType("bono")}
            onNavigateClient={() => props.onClose()}
          />

          <CashEntryPrimaryFields
            dateTimeLocal={dateTimeLocal()}
            onDateTimeChange={setDateTimeLocal}
            clientLabel={resolveClientLabel(props)}
            amountStr={amountStr()}
            onAmountChange={setAmountStr}
            centerUser={centerUser()}
            onCenterChange={setCenterUser}
            editableCenters={props.editableCenters}
            description={description()}
            onDescriptionChange={setDescription}
            disabled={submitting()}
            amountDisabled={isUsingSessionBonus()}
            centerDisabled={isUsingBonus()}
          />

          <PaymentTypeFieldset
            paymentType={paymentType()}
            onChange={setPaymentType}
            disabled={submitting()}
            usableBonuses={props.mode === "create" ? advisor().usable : []}
            selectedBonusId={activeBonus()?.id ?? ""}
            onSelectBonusId={setSelectedBonusId}
          />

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
            class={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition disabled:opacity-50 ${
              isUsingBonus()
                ? "bg-emerald-600 hover:bg-emerald-700"
                : "bg-[#56ab29] hover:bg-[#499322]"
            }`}
          >
            {resolveCashSubmitLabel(submitting(), isUsingBonus())}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
