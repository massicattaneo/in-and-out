import type { AdminApiClient } from "@in-and-out/api-client";
import { estimateRecoverableVatFromGross } from "@in-and-out/domain";
import { createMemo, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import {
  createInvoiceRequestModalState,
  type InvoiceRequestModalTarget,
} from "./createInvoiceRequestModalState";

export type { InvoiceRequestModalTarget };
import { InvoiceRequestBatchPanel } from "./InvoiceRequestBatchPanel";
import { InvoiceRequestComposer } from "./InvoiceRequestComposer";
import { InvoiceRequestGroupList } from "./InvoiceRequestGroupList";

export interface InvoiceRequestModalProps {
  open: boolean;
  adminClient: AdminApiClient;
  period: { fromMs: number; toMs: number };
  target: InvoiceRequestModalTarget | null;
  onClose: () => void;
  onChanged: () => void;
}

function ModalFeedbackBanners(props: { error: string | null; notice: string | null }) {
  return (
    <Show when={props.error || props.notice}>
      <div class="space-y-1.5 border-b border-stone-100 bg-stone-50/70 px-5 py-2">
        <Show when={props.error}>
          {(msg) => (
            <p
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700"
            >
              {msg()}
            </p>
          )}
        </Show>
        <Show when={props.notice}>
          {(msg) => (
            <p
              role="status"
              class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
            >
              {msg()}
            </p>
          )}
        </Show>
      </div>
    </Show>
  );
}

export function InvoiceRequestModal(props: InvoiceRequestModalProps) {
  const state = createInvoiceRequestModalState({
    getAdminClient: () => props.adminClient,
    getOpen: () => props.open,
    getPeriod: () => props.period,
    getTarget: () => props.target,
    onChanged: () => props.onChanged(),
  });

  const hasNextGroup = () => {
    const list = state.filteredGroups();
    const idx = list.findIndex((g) => g.supplierKey === state.activeKey());
    return idx >= 0 && idx < list.length - 1;
  };
  const totalRecoverableVatEur = createMemo(() =>
    estimateRecoverableVatFromGross(
      state.groups().reduce((sum, g) => sum + g.totalMissingEur, 0),
      21,
    ),
  );

  return (
    <Show when={props.open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Solicitar facturas pendientes"
        class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[1px]"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div class="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div class="flex items-center justify-between gap-2 border-b border-stone-200 px-5 py-3.5">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-sm font-bold text-stone-950">Solicitar facturas faltantes</h2>
                <Show when={totalRecoverableVatEur() > 0}>
                  <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200 tabular-nums">
                    ~{formatEuro(totalRecoverableVatEur())} IVA recuperable (21%)
                  </span>
                </Show>
              </div>
              <p class="text-[11px] text-stone-500">
                Agrupadas por proveedor · Envío directo desde <strong>{state.replyToEmail()}</strong> o
                WhatsApp.
              </p>
            </div>
            <button
              type="button"
              onClick={() => props.onClose()}
              class="cursor-pointer rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100"
            >
              Cerrar
            </button>
          </div>

          <ModalFeedbackBanners error={state.error()} notice={state.notice()} />

          <Show
            when={!state.loading()}
            fallback={
              <div class="py-16 text-center text-xs text-stone-400">
                Agrupando pagos BBVA pendientes por proveedor...
              </div>
            }
          >
            <Show
              when={state.groups().length > 0}
              fallback={
                <div class="py-16 text-center text-xs text-stone-500">
                  ¡No hay pagos BBVA pendientes de factura en este periodo!
                </div>
              }
            >
              <div class="flex min-h-0 flex-1 flex-col lg:flex-row">
                <InvoiceRequestGroupList
                  groups={state.filteredGroups()}
                  allGroups={state.groups()}
                  readyForBatchCount={state.readyForBatchGroups().length}
                  activeKey={state.activeKey()}
                  filter={state.filter()}
                  search={state.search()}
                  onFilterChange={state.setFilter}
                  onSearchChange={state.setSearch}
                  onSelectGroup={state.selectGroup}
                  onOpenBatchMode={() => state.setBatchMode(true)}
                />

                <Show
                  when={state.batchMode()}
                  fallback={
                    <Show
                      when={state.activeGroup()}
                      fallback={
                        <div class="flex flex-1 items-center justify-center p-8 text-xs text-stone-400">
                          Selecciona un proveedor a la izquierda.
                        </div>
                      }
                    >
                      {(group) => (
                        <InvoiceRequestComposer
                          group={group()}
                          replyToEmail={state.replyToEmail()}
                          aiAvailable={state.aiAvailable()}
                          sending={state.sending()}
                          enriching={state.enriching()}
                          savingContact={state.savingContact()}
                          selectedBbvaIds={state.selectedBbvaIds()}
                          supplierName={state.supplierName()}
                          recipientEmail={state.recipientEmail()}
                          recipientWhatsapp={state.recipientWhatsapp()}
                          isReminder={state.isReminder()}
                          subject={state.subject()}
                          bodyText={state.bodyText()}
                          hasNextGroup={hasNextGroup()}
                          pendingManualChannel={state.pendingManualChannel()}
                          onToggleBbvaItem={state.toggleBbvaItem}
                          onSupplierNameChange={state.updateSupplierName}
                          onRecipientEmailChange={state.setRecipientEmail}
                          onRecipientWhatsappChange={state.setRecipientWhatsapp}
                          onSaveContact={() => void state.saveActiveContact()}
                          onReminderChange={state.setReminderMode}
                          onSubjectChange={state.setSubject}
                          onBodyTextChange={state.setBodyText}
                          onEnrichFromInvoices={() => void state.enrichActiveFromInvoices()}
                          onSendEmail={(advance) => void state.sendCurrent("email", advance)}
                          onOpenWhatsapp={() => state.openWhatsappOnly()}
                          onCopyText={() => void state.copyTextOnly()}
                          onConfirmManualRequested={() => void state.confirmManualRequested()}
                        />
                      )}
                    </Show>
                  }
                >
                  <InvoiceRequestBatchPanel
                    readyGroups={state.readyForBatchGroups()}
                    excludedKeys={state.batchExcludedKeys()}
                    replyToEmail={state.replyToEmail()}
                    sending={state.sending()}
                    result={state.batchResult()}
                    onToggleExclude={state.toggleBatchExclude}
                    onConfirmSend={() => void state.sendBatchEmails()}
                    onBack={() => state.setBatchMode(false)}
                  />
                </Show>
              </div>
            </Show>
          </Show>
        </div>
      </div>
    </Show>
  );
}
