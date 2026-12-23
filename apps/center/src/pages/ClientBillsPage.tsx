import type { DesktopApiClient } from "@in-and-out/api-client";
import { A, useParams, useSearchParams } from "@solidjs/router";
import { Show } from "solid-js";
import { ConfirmActionDialog } from "./ClientActionDialogs";
import { ClientFormModal } from "./ClientFormModal";
import { ClientBillFormPanel } from "./clientBills/ClientBillFormPanel";
import { ClientBillPdfPreviewPanel } from "./clientBills/ClientBillPdfPreviewPanel";
import { ClientBillableDaysSidebar } from "./clientBills/ClientBillableDaysSidebar";
import { createClientBillsState } from "./clientBills/createClientBillsState";

export interface ClientBillsPageProps {
  desktopClient: DesktopApiClient;
  apiBaseUrl: string;
}

/** Client invoices workspace (`/clientes/:id/facturas`). */
export function ClientBillsPage(props: ClientBillsPageProps) {
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams<{ q?: string }>();
  const clientId = () => decodeURIComponent(params.id ?? "").trim();
  const querySuffix = () => {
    const q = typeof searchParams.q === "string" ? searchParams.q : "";
    return q ? `?q=${encodeURIComponent(q)}` : "";
  };

  const state = createClientBillsState({
    getDesktopClient: () => props.desktopClient,
    getApiBaseUrl: () => props.apiBaseUrl,
    clientId,
  });

  return (
    <section
      aria-label="Facturas del cliente"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3.5"
    >
      <div class="flex shrink-0 items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <A
            href={`/clientes/${encodeURIComponent(clientId())}${querySuffix()}`}
            class="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 hover:text-stone-900"
          >
            <span aria-hidden="true">←</span>
            <span>Volver a la ficha</span>
          </A>
          <h1 class="text-sm font-semibold tracking-tight text-stone-900">Facturas del cliente</h1>
        </div>

        <button
          type="button"
          disabled={state.loader.loading()}
          onClick={() => void state.loader.loadClientBills(clientId())}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {state.loader.loading() ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      <Show when={state.loader.loadError()}>
        {(err) => (
          <div class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <div class="flex items-center justify-between gap-3">
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => void state.loader.loadClientBills(clientId())}
                class="cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          </div>
        )}
      </Show>

      <Show
        when={!state.loader.loading()}
        fallback={
          <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-4 text-xs text-stone-500 shadow-xs">
            Cargando días facturables del cliente...
          </div>
        }
      >
        <Show when={state.client()}>
          {(detail) => (
            <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
              <ClientBillableDaysSidebar
                client={detail()}
                days={state.days()}
                selectedDateStr={state.selectedDateStr()}
                onEditClient={() => state.setEditClientOpen(true)}
                onSelectDay={state.selectDay}
              />

              <ClientBillFormPanel
                client={detail()}
                selectedDay={state.selectedDay()}
                form={state.form}
                hasUnsavedChanges={state.derived.hasUnsavedChanges()}
                saving={state.save.saving()}
                saveError={state.save.error()}
                saveNotice={state.save.notice()}
                emailSuccess={state.email.success()}
                canDownloadPdf={state.derived.canDownloadPdf()}
                downloadUrl={state.derived.downloadUrl()}
                canSendEmail={state.derived.canSendEmail()}
                sendingEmail={state.email.sending()}
                onSubmit={(e) => void state.save.saveBill(e)}
                onOpenSendEmail={state.email.openConfirm}
              />

              <ClientBillPdfPreviewPanel
                billNumber={state.selectedDay()?.billNumber}
                previewUrl={state.derived.previewUrl()}
              />
            </div>
          )}
        </Show>
      </Show>

      <ClientFormModal
        open={state.editClientOpen()}
        mode="edit"
        client={state.client()}
        desktopClient={props.desktopClient}
        onClose={() => state.setEditClientOpen(false)}
        onSaved={(updated) => {
          state.setClient(updated);
          state.setEditClientOpen(false);
        }}
      />

      <ConfirmActionDialog
        open={state.email.confirmOpen()}
        title="Enviar factura por correo"
        message={`¿Enviar la factura Nº ${state.selectedDay()?.billNumber ?? ""} a ${state.client()?.email ?? ""}?`}
        confirmLabel="Sí, enviar factura"
        busy={state.email.sending()}
        error={state.email.error()}
        onClose={state.email.closeConfirm}
        onConfirm={() => void state.email.confirmSend()}
      />
    </section>
  );
}
