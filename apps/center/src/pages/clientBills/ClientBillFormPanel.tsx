import type { DesktopClientBillDay, DesktopClientDetail } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatCurrencyEur, formatLongSpanishDate } from "../cashDateUtils";
import type { BillingFormState } from "./createClientBillsState";

const BILL_INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none";

function BillFiscalFields(props: { form: BillingFormState }) {
  return (
    <div class="space-y-2.5">
      <div>
        <label
          for="bill-info-name"
          class="block text-[11px] font-semibold text-stone-600 uppercase"
        >
          Nombre / Razón social *
        </label>
        <input
          id="bill-info-name"
          type="text"
          required
          value={props.form.billName()}
          onInput={(e) => props.form.setBillName(e.currentTarget.value)}
          placeholder="Nombre completo o empresa"
          class={BILL_INPUT_CLASS}
        />
      </div>

      <div>
        <label for="bill-info-nif" class="block text-[11px] font-semibold text-stone-600 uppercase">
          NIF / CIF *
        </label>
        <input
          id="bill-info-nif"
          type="text"
          required
          value={props.form.billNif()}
          onInput={(e) => props.form.setBillNif(e.currentTarget.value)}
          placeholder="Ej. 12345678A"
          class={BILL_INPUT_CLASS}
        />
      </div>

      <div>
        <label
          for="bill-info-address"
          class="block text-[11px] font-semibold text-stone-600 uppercase"
        >
          Dirección *
        </label>
        <input
          id="bill-info-address"
          type="text"
          required
          value={props.form.billAddress()}
          onInput={(e) => props.form.setBillAddress(e.currentTarget.value)}
          placeholder="Calle, número, piso..."
          class={BILL_INPUT_CLASS}
        />
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label
            for="bill-info-city"
            class="block text-[11px] font-semibold text-stone-600 uppercase"
          >
            Ciudad *
          </label>
          <input
            id="bill-info-city"
            type="text"
            required
            value={props.form.billCity()}
            onInput={(e) => props.form.setBillCity(e.currentTarget.value)}
            placeholder="Málaga"
            class={BILL_INPUT_CLASS}
          />
        </div>

        <div>
          <label
            for="bill-info-cap"
            class="block text-[11px] font-semibold text-stone-600 uppercase"
          >
            Código postal *
          </label>
          <input
            id="bill-info-cap"
            type="text"
            required
            value={props.form.billCap()}
            onInput={(e) => props.form.setBillCap(e.currentTarget.value)}
            placeholder="29002"
            class={BILL_INPUT_CLASS}
          />
        </div>
      </div>
    </div>
  );
}

interface BillFormActionsProps {
  clientEmail: string | null | undefined;
  isFormComplete: boolean;
  hasUnsavedChanges: boolean;
  saving: boolean;
  canDownloadPdf: boolean;
  downloadUrl: string | null;
  canSendEmail: boolean;
  sendingEmail: boolean;
  onOpenSendEmail: () => void;
}

function BillFormActions(props: BillFormActionsProps) {
  return (
    <div class="mt-1 flex flex-col gap-2">
      <button
        type="submit"
        disabled={props.saving || !props.isFormComplete}
        class="w-full cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {props.saving ? "Guardando..." : "Guardar / Vista previa"}
      </button>

      <div class="grid grid-cols-2 gap-2">
        <Show
          when={props.canDownloadPdf && props.downloadUrl}
          fallback={
            <button
              type="button"
              disabled
              class="w-full cursor-not-allowed rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-400"
            >
              Descargar PDF
            </button>
          }
        >
          {(href) => (
            <a
              href={href()}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex w-full items-center justify-center rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 transition hover:bg-stone-50"
            >
              Descargar PDF
            </a>
          )}
        </Show>

        <button
          type="button"
          disabled={!props.canSendEmail || props.sendingEmail}
          onClick={() => props.onOpenSendEmail()}
          class="w-full cursor-pointer rounded-lg border border-stone-900 bg-stone-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:border-stone-200 disabled:bg-stone-100 disabled:text-stone-400"
        >
          Enviar por correo
        </button>
      </div>

      <Show when={!props.clientEmail?.trim()}>
        <p class="text-[11px] text-amber-700">
          Añade un correo electrónico al cliente (botón Editar) para poder enviar la factura por
          correo.
        </p>
      </Show>
      <Show when={props.clientEmail?.trim() && props.hasUnsavedChanges}>
        <p class="text-[11px] text-stone-500">
          Guarda los datos de facturación para habilitar el envío por correo.
        </p>
      </Show>
    </div>
  );
}

export interface ClientBillFormPanelProps {
  client: DesktopClientDetail;
  selectedDay: DesktopClientBillDay | null;
  form: BillingFormState;
  hasUnsavedChanges: boolean;
  saving: boolean;
  saveError: string | null;
  saveNotice: string | null;
  emailSuccess: string | null;
  canDownloadPdf: boolean;
  downloadUrl: string | null;
  canSendEmail: boolean;
  sendingEmail: boolean;
  onSubmit: (event: SubmitEvent) => void;
  onOpenSendEmail: () => void;
}

export function ClientBillFormPanel(props: ClientBillFormPanelProps) {
  return (
    <div class="flex min-h-0 flex-col overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-4 shadow-xs lg:col-span-4 xl:col-span-4">
      <Show
        when={props.selectedDay}
        fallback={
          <div class="flex flex-1 items-center justify-center text-center text-xs text-stone-500">
            Selecciona un día facturable de la lista para gestionar su factura.
          </div>
        }
      >
        {(day) => (
          <form onSubmit={(e) => props.onSubmit(e)} class="flex flex-col gap-3">
            <div class="border-b border-stone-200 pb-2.5">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-sm font-semibold text-stone-900">Datos factura</h2>
                <Show
                  when={day().billNumber}
                  fallback={
                    <span class="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600 uppercase">
                      Sin emitir
                    </span>
                  }
                >
                  <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-[11px] font-semibold text-[#36671b]">
                    Factura Nº {day().billNumber}
                  </span>
                </Show>
              </div>
              <p class="mt-1 text-xs text-stone-500">
                {formatLongSpanishDate(day().dateStr)} · Total:{" "}
                <strong class="font-semibold text-stone-800">
                  {formatCurrencyEur(day().totalAmountEur)}
                </strong>
              </p>
            </div>

            <BillFiscalFields form={props.form} />

            <Show when={props.saveError}>
              {(msg) => (
                <p
                  role="alert"
                  class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {msg()}
                </p>
              )}
            </Show>

            <Show when={props.saveNotice}>
              {(msg) => (
                <p class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-2 text-xs font-medium text-[#36671b]">
                  {msg()}
                </p>
              )}
            </Show>

            <Show when={props.emailSuccess}>
              {(msg) => (
                <p class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-2 text-xs font-medium text-[#36671b]">
                  {msg()}
                </p>
              )}
            </Show>

            <BillFormActions
              clientEmail={props.client.email}
              isFormComplete={props.form.isComplete()}
              hasUnsavedChanges={props.hasUnsavedChanges}
              saving={props.saving}
              canDownloadPdf={props.canDownloadPdf}
              downloadUrl={props.downloadUrl}
              canSendEmail={props.canSendEmail}
              sendingEmail={props.sendingEmail}
              onOpenSendEmail={props.onOpenSendEmail}
            />
          </form>
        )}
      </Show>
    </div>
  );
}
