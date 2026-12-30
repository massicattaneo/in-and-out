import type { AdminApiClient } from "@in-and-out/api-client";
import { For, Show } from "solid-js";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { createSuppliersPageState } from "./suppliers/createSuppliersPageState";
import { InvoiceRequestModal } from "./suppliers/InvoiceRequestModal";
import { SupplierEditDrawer } from "./suppliers/SupplierEditDrawer";
import { supplierHasAnyContact } from "./suppliers/supplierPresentation";
import { SuppliersTable } from "./suppliers/SuppliersTable";

export interface FinanceSuppliersPageProps {
  adminClient: AdminApiClient;
}

function SuppliersHeaderActions(props: {
  syncing: boolean;
  runningBatchWeb: boolean;
  batchWebStatus: string | null;
  aiAvailable: boolean;
  missingContactCount: number;
  onSync: () => void;
  onRunBatchWeb: () => void;
  onStopBatchWeb: () => void;
  onNewSupplier: () => void;
}) {
  return (
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        disabled={props.syncing}
        onClick={() => props.onSync()}
        class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
      >
        {props.syncing ? "Sincronizando..." : "Sincronizar historial"}
      </button>

      <Show when={props.runningBatchWeb}>
        <button
          type="button"
          onClick={() => props.onStopBatchWeb()}
          class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
        >
          Detener ({props.batchWebStatus ?? "IA..."})
        </button>
      </Show>

      <Show when={!props.runningBatchWeb && props.missingContactCount > 0}>
        <button
          type="button"
          onClick={() => props.onRunBatchWeb()}
          class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
        >
          Extraer de facturas ({props.missingContactCount})
        </button>
      </Show>

      <button
        type="button"
        onClick={() => props.onNewSupplier()}
        class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-[#499322]"
      >
        + Nuevo proveedor
      </button>
    </div>
  );
}

export function FinanceSuppliersPage(props: FinanceSuppliersPageProps) {
  const periodState = useFinancePeriod();
  const state = createSuppliersPageState({
    getAdminClient: () => props.adminClient,
    periodState,
  });

  const filterPills = () => [
    { id: "all" as const, label: "Todos", count: state.items().length },
    {
      id: "pending" as const,
      label: "Con facturas pendientes",
      count: state.items().filter((s) => s.pendingBbvaCount > 0).length,
    },
    {
      id: "missing_contact" as const,
      label: "Sin contacto",
      count: state.items().filter((s) => !supplierHasAnyContact(s)).length,
    },
  ];

  return (
    <>
      <FinanceShell
        title="Proveedores"
        subtitle="Directorio de contactos extraídos de tus facturas y seguimiento de solicitudes"
        periodState={periodState}
        headerActions={
          <SuppliersHeaderActions
            syncing={state.syncing()}
            runningBatchWeb={state.runningBatchWeb()}
            batchWebStatus={state.batchWebStatus()}
            aiAvailable={state.aiAvailable()}
            missingContactCount={state.missingContactItems().length}
            onSync={() => void state.syncFromHistory()}
            onRunBatchWeb={() => void state.runBatchWebEnrich()}
            onStopBatchWeb={() => state.stopBatchWebEnrich()}
            onNewSupplier={() => state.setEditingSupplier("new")}
          />
        }
      >
        <Show when={state.error()}>
          {(msg) => (
            <p
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700"
            >
              {msg()}
            </p>
          )}
        </Show>

        <Show when={state.notice()}>
          {(msg) => (
            <p
              role="status"
              class="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800"
            >
              {msg()}
            </p>
          )}
        </Show>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1">
            <For each={filterPills()}>
              {(pill) => (
                <button
                  type="button"
                  onClick={() => state.setFilter(pill.id)}
                  class={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                    state.filter() === pill.id
                      ? "bg-stone-900 text-white"
                      : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
                  }`}
                >
                  {pill.label} ({pill.count})
                </button>
              )}
            </For>
          </div>
          <input
            type="search"
            aria-label="Buscar proveedores"
            placeholder="Buscar por nombre, NIF, email o teléfono..."
            value={state.search()}
            onInput={(e) => state.setSearch(e.currentTarget.value)}
            class="w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none sm:w-72"
          />
        </div>

        <SuppliersTable
          items={state.filteredItems()}
          loading={state.loading()}
          aiAvailable={state.aiAvailable()}
          enrichingId={state.enrichingId()}
          onEdit={(sup) => state.setEditingSupplier(sup)}
          onEnrichFromInvoices={(sup) => void state.enrichSingleFromInvoices(sup)}
          onRequestInvoices={(sup) => state.setRequestSupplierKey(sup.supplierKey)}
        />
      </FinanceShell>

      <SupplierEditDrawer
        supplier={state.editingSupplier()}
        adminClient={props.adminClient}
        saving={state.saving()}
        aiAvailable={state.aiAvailable()}
        enriching={Boolean(
          state.editingSupplier() &&
            state.editingSupplier() !== "new" &&
            state.enrichingId() === (state.editingSupplier() as { id: string }).id,
        )}
        onClose={() => state.setEditingSupplier(null)}
        onSave={(input) => state.saveSupplier(input)}
        onDelete={(id) => void state.deleteSupplier(id)}
        onEnrichFromInvoices={(sup) => void state.enrichSingleFromInvoices(sup)}
      />

      <InvoiceRequestModal
        open={Boolean(state.requestSupplierKey())}
        adminClient={props.adminClient}
        period={periodState.period()}
        target={state.requestSupplierKey() ? { supplierKey: state.requestSupplierKey()! } : null}
        onClose={() => state.setRequestSupplierKey(null)}
        onChanged={() => state.triggerRefresh()}
      />
    </>
  );
}
