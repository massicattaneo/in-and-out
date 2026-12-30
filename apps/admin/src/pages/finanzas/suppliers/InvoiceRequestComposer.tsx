import type { MissingInvoiceSupplierGroup } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import { formatShortDate } from "../reconciliation/reconciliationPresentation";
import { formatRequestBadgeLabel } from "./supplierPresentation";

export interface InvoiceRequestComposerProps {
  group: MissingInvoiceSupplierGroup;
  replyToEmail: string;
  aiAvailable: boolean;
  sending: boolean;
  enriching: boolean;
  savingContact: boolean;
  selectedBbvaIds: readonly string[];
  supplierName: string;
  recipientEmail: string;
  recipientWhatsapp: string;
  isReminder: boolean;
  subject: string;
  bodyText: string;
  hasNextGroup: boolean;
  pendingManualChannel: "whatsapp" | "copied" | null;
  onToggleBbvaItem: (entryId: string) => void;
  onSupplierNameChange: (value: string) => void;
  onRecipientEmailChange: (value: string) => void;
  onRecipientWhatsappChange: (value: string) => void;
  onSaveContact: () => void;
  onReminderChange: (value: boolean) => void;
  onSubjectChange: (value: string) => void;
  onBodyTextChange: (value: string) => void;
  onEnrichFromInvoices: () => void;
  onSendEmail: (advanceNext: boolean) => void;
  onOpenWhatsapp: () => void;
  onCopyText: () => void;
  onConfirmManualRequested: () => void;
}

function ComposerContactFields(props: {
  supplierName: string;
  recipientEmail: string;
  recipientWhatsapp: string;
  savingContact: boolean;
  onSupplierNameChange: (v: string) => void;
  onRecipientEmailChange: (v: string) => void;
  onRecipientWhatsappChange: (v: string) => void;
  onSaveContact: () => void;
}) {
  return (
    <div class="space-y-2.5">
      <div>
        <label for="req-supplier-name" class="block text-[11px] font-semibold text-stone-600">
          Nombre del proveedor
        </label>
        <input
          id="req-supplier-name"
          type="text"
          placeholder="Nombre fiscal o comercial del proveedor"
          value={props.supplierName}
          onInput={(e) => props.onSupplierNameChange(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div class="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-[1fr_1fr_auto]">
        <div>
          <label for="req-supplier-email" class="block text-[11px] font-semibold text-stone-600">
            Email facturación
          </label>
          <input
            id="req-supplier-email"
            type="email"
            placeholder="facturacion@proveedor.es"
            value={props.recipientEmail}
            onInput={(e) => props.onRecipientEmailChange(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <div>
          <label for="req-supplier-wa" class="block text-[11px] font-semibold text-stone-600">
            WhatsApp / Teléfono
          </label>
          <input
            id="req-supplier-wa"
            type="tel"
            placeholder="+34 612 345 678"
            value={props.recipientWhatsapp}
            onInput={(e) => props.onRecipientWhatsappChange(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled={props.savingContact || !props.supplierName.trim()}
          onClick={() => props.onSaveContact()}
          class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-50"
        >
          {props.savingContact ? "Guardando..." : "Guardar proveedor"}
        </button>
      </div>
    </div>
  );
}

function ComposerPaymentsSelector(props: {
  items: MissingInvoiceSupplierGroup["bbvaItems"];
  selectedBbvaIds: readonly string[];
  isReminder: boolean;
  onToggleBbvaItem: (id: string) => void;
  onReminderChange: (v: boolean) => void;
}) {
  return (
    <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
      <div class="flex items-center justify-between gap-2">
        <p class="text-[11px] font-semibold text-stone-700">
          Pagos incluidos ({props.selectedBbvaIds.length}/{props.items.length})
        </p>
        <label class="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-stone-600">
          <input
            type="checkbox"
            checked={props.isReminder}
            onChange={(e) => props.onReminderChange(e.currentTarget.checked)}
            class="h-3.5 w-3.5 rounded border-stone-300 text-[#56ab29]"
          />
          <span>Tono recordatorio</span>
        </label>
      </div>
      <div class="mt-2 max-h-32 space-y-1 overflow-y-auto pr-1">
        <For each={props.items}>
          {(item) => (
            <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] ring-1 ring-stone-200/70">
              <div class="flex min-w-0 items-center gap-2">
                <input
                  type="checkbox"
                  checked={props.selectedBbvaIds.includes(item.id)}
                  onChange={() => props.onToggleBbvaItem(item.id)}
                  class="h-3.5 w-3.5 rounded border-stone-300 text-[#56ab29]"
                />
                <span class="truncate text-stone-700">
                  {formatShortDate(item.date)} · {item.description}
                </span>
              </div>
              <span class="shrink-0 font-bold text-stone-900 tabular-nums">
                {formatEuro(item.missingEur)}
              </span>
            </label>
          )}
        </For>
      </div>
    </div>
  );
}

function ComposerFooterActions(props: {
  sending: boolean;
  recipientEmail: string;
  recipientWhatsapp: string;
  hasNextGroup: boolean;
  pendingManualChannel: "whatsapp" | "copied" | null;
  onCopyText: () => void;
  onOpenWhatsapp: () => void;
  onConfirmManualRequested: () => void;
  onSendEmail: (advanceNext: boolean) => void;
}) {
  return (
    <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={props.sending}
          onClick={() => props.onCopyText()}
          class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          Copiar texto
        </button>
        <button
          type="button"
          disabled={props.sending || !props.recipientWhatsapp.trim()}
          onClick={() => props.onOpenWhatsapp()}
          class="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          WhatsApp ↗
        </button>
        <button
          type="button"
          disabled={props.sending}
          onClick={() => props.onConfirmManualRequested()}
          class={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
            props.pendingManualChannel
              ? "border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200"
              : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
          }`}
        >
          {props.pendingManualChannel === "whatsapp"
            ? "Confirmar solicitada (WhatsApp) ✓"
            : "Marcar como solicitada ✓"}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={props.sending || !props.recipientEmail.trim()}
          onClick={() => props.onSendEmail(false)}
          class="cursor-pointer rounded-xl bg-stone-900 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.sending ? "Enviando..." : "Enviar email"}
        </button>
        <Show when={props.hasNextGroup}>
          <button
            type="button"
            disabled={props.sending || !props.recipientEmail.trim()}
            onClick={() => props.onSendEmail(true)}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Enviar y siguiente →
          </button>
        </Show>
      </div>
    </div>
  );
}

export function InvoiceRequestComposer(props: InvoiceRequestComposerProps) {
  const reqBadge = () =>
    formatRequestBadgeLabel({
      requestCount: props.group.requestCount,
      lastRequestedAt: props.group.lastRequestedAt,
    });

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-sm font-bold text-stone-950">
              {props.supplierName.trim() || props.group.supplierName}
            </h3>
            <Show when={props.group.supplierNif}>
              {(nif) => <span class="text-[11px] text-stone-400">{nif()}</span>}
            </Show>
            <Show when={reqBadge()}>
              {(label) => (
                <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  {label()}
                </span>
              )}
            </Show>
          </div>
          <p class="mt-0.5 text-[11px] text-stone-500">
            Se enviará directamente desde <strong>{props.replyToEmail}</strong> · Datos fiscales
            HIDIME BELLEZA S.L. incluidos.
          </p>
        </div>

        <button
          type="button"
          disabled={props.enriching}
          onClick={() => props.onEnrichFromInvoices()}
          class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
        >
          {props.enriching ? "Buscando en facturas..." : "Buscar en facturas (IA)"}
        </button>
      </div>

      <div class="mt-3 space-y-3">
        <ComposerContactFields
          supplierName={props.supplierName}
          recipientEmail={props.recipientEmail}
          recipientWhatsapp={props.recipientWhatsapp}
          savingContact={props.savingContact}
          onSupplierNameChange={props.onSupplierNameChange}
          onRecipientEmailChange={props.onRecipientEmailChange}
          onRecipientWhatsappChange={props.onRecipientWhatsappChange}
          onSaveContact={props.onSaveContact}
        />

        <ComposerPaymentsSelector
          items={props.group.bbvaItems}
          selectedBbvaIds={props.selectedBbvaIds}
          isReminder={props.isReminder}
          onToggleBbvaItem={props.onToggleBbvaItem}
          onReminderChange={props.onReminderChange}
        />

        <div>
          <label for="req-email-subject" class="block text-[11px] font-semibold text-stone-600">
            Asunto del email
          </label>
          <input
            id="req-email-subject"
            type="text"
            value={props.subject}
            onInput={(e) => props.onSubjectChange(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <div>
          <label for="req-email-body" class="block text-[11px] font-semibold text-stone-600">
            Mensaje (editable)
          </label>
          <textarea
            id="req-email-body"
            rows={9}
            value={props.bodyText}
            onInput={(e) => props.onBodyTextChange(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs leading-relaxed text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>
      </div>

      <ComposerFooterActions
        sending={props.sending}
        recipientEmail={props.recipientEmail}
        recipientWhatsapp={props.recipientWhatsapp}
        hasNextGroup={props.hasNextGroup}
        pendingManualChannel={props.pendingManualChannel}
        onCopyText={props.onCopyText}
        onOpenWhatsapp={props.onOpenWhatsapp}
        onConfirmManualRequested={props.onConfirmManualRequested}
        onSendEmail={props.onSendEmail}
      />
    </div>
  );
}
