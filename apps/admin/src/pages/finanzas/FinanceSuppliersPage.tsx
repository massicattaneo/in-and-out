import type { AdminApiClient } from "@in-and-out/api-client";
import { roundCurrency } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { createSuppliersPageState } from "./suppliers/createSuppliersPageState";
import { InvoiceRequestModal } from "./suppliers/InvoiceRequestModal";
import { RecoverableVatBanner } from "./suppliers/RecoverableVatBanner";
import { SupplierEditDrawer } from "./suppliers/SupplierEditDrawer";
import {
  DuplicateSuppliersBanner,
  SelectedSuppliersMergeBar,
} from "./suppliers/SupplierMergeControls";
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

function computePendingVatSummary(items: readonly { pendingBbvaCount: number; pendingMissingEur: number }[]) {
  let pendingSuppliersCount = 0;
  let pendingPaymentsCount = 0;
  let totalMissingEur = 0;
  for (const item of items) {
    if (item.pendingBbvaCount <= 0 && item.pendingMissingEur <= 0) continue;
    pendingSuppliersCount += 1;
    pendingPaymentsCount += item.pendingBbvaCount;
    totalMissingEur += item.pendingMissingEur;
  }
  return {
    pendingSuppliersCount,
    pendingPaymentsCount,
    totalMissingEur: roundCurrency(totalMissingEur),
  };
}

function SuppliersStatusBanners(props: { error: string | null; notice: string | null }) {
  return (
    <>
      <Show when={props.error}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>
      <Show when={props.notice}>
        {(msg) => (
          <p
            role="status"
            class="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800"
          >
            {msg()}
          </p>
        )}
      </Show>
    </>
  );
}

export function FinanceSuppliersPage(props: FinanceSuppliersPageProps) {
  const periodState = useFinancePeriod();
  const [requestAllOpen, setRequestAllOpen] = createSignal(false);
  const state = createSuppliersPageState({
    getAdminClient: () => props.adminClient,
    periodState,
  });

  const pendingVatSummary = createMemo(() => computePendingVatSummary(state.items()));

  const filterPills = () => [
    { id: "period" as const, label: "En este periodo", count: state.periodItems().length },
    {
      id: "pending" as const,
      label: "Con facturas pendientes",
      count: state.items().filter((s) => s.pendingBbvaCount > 0).length,
    },
    {
      id: "missing_contact" as const,
      label: "Sin contacto",
      count: state.periodItems().filter((s) => !supplierHasAnyContact(s)).length,
    },
    { id: "all" as const, label: "Todo el directorio", count: state.items().length },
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
        <SuppliersStatusBanners error={state.error()} notice={state.notice()} />

        <RecoverableVatBanner
          pendingSuppliersCount={pendingVatSummary().pendingSuppliersCount}
          pendingPaymentsCount={pendingVatSummary().pendingPaymentsCount}
          totalMissingEur={pendingVatSummary().totalMissingEur}
          onRequestAllPending={() => {
            state.setRequestSupplierKey(null);
            setRequestAllOpen(true);
          }}
        />

        <DuplicateSuppliersBanner
          clusters={state.duplicateClusters()}
          merging={state.merging()}
          onMergeCluster={(targetId, sourceIds) => void state.mergeSuppliers(targetId, sourceIds)}
          onDeduplicateAll={() => void state.deduplicateSuppliers()}
        />

        <SelectedSuppliersMergeBar
          selectedSuppliers={state.selectedSuppliers()}
          merging={state.merging()}
          onMerge={(targetId, sourceIds) => void state.mergeSuppliers(targetId, sourceIds)}
          onClear={() => state.clearSelection()}
        />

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
          selectedIds={state.selectedIds()}
          onToggleSelect={state.toggleSelectSupplier}
          onEdit={(sup) => state.setEditingSupplier(sup)}
          onEnrichFromInvoices={(sup) => void state.enrichSingleFromInvoices(sup)}
          onRequestInvoices={(sup) => state.setRequestSupplierKey(sup.supplierKey)}
        />
      </FinanceShell>

      <SupplierEditDrawer
        supplier={state.editingSupplier()}
        allSuppliers={state.items()}
        adminClient={props.adminClient}
        saving={state.saving()}
        merging={state.merging()}
        aiAvailable={state.aiAvailable()}
        enriching={Boolean(
          state.editingSupplier() &&
            state.editingSupplier() !== "new" &&
            state.enrichingId() === (state.editingSupplier() as { id: string }).id,
        )}
        onClose={() => state.setEditingSupplier(null)}
        onSave={(input) => state.saveSupplier(input)}
        onDelete={(id) => void state.deleteSupplier(id)}
        onMergeIntoSupplier={(targetId, sourceIds) => state.mergeSuppliers(targetId, sourceIds)}
        onEnrichFromInvoices={(sup) => void state.enrichSingleFromInvoices(sup)}
      />

      <InvoiceRequestModal
        open={requestAllOpen() || Boolean(state.requestSupplierKey())}
        adminClient={props.adminClient}
        period={periodState.period()}
        target={state.requestSupplierKey() ? { supplierKey: state.requestSupplierKey()! } : null}
        onClose={() => {
          setRequestAllOpen(false);
          state.setRequestSupplierKey(null);
        }}
        onChanged={() => state.triggerRefresh()}
      />
    </>
  );
}
