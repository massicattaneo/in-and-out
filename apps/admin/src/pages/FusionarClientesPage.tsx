import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminClientMergeExecuteOutput,
  AdminClientMergePreviewOutput,
  AdminDuplicateClientGroup,
  AdminDuplicateScanMode,
  AdminMergeClientCandidate,
} from "@in-and-out/domain";
import { createMemo, createSignal, Show } from "solid-js";
import { ClientMergePreviewCard } from "./fusionarClientes/ClientMergePreviewCard";
import {
  DuplicateClientsPickerPanel,
  PrimaryClientPickerPanel,
} from "./fusionarClientes/ClientPickerPanel";
import { DuplicateClientsPanel } from "./fusionarClientes/DuplicateClientsPanel";

export interface FusionarClientesPageProps {
  adminClient: AdminApiClient;
}

function MergeResultBanner(props: { result: AdminClientMergeExecuteOutput }) {
  const fullName = () =>
    [props.result.resultingProfile.name, props.result.resultingProfile.surname]
      .filter(Boolean)
      .join(" ") || props.result.maintainedId;

  return (
    <div class="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
      <div class="font-semibold">
        Fusión completada: {props.result.mergedIds.length}{" "}
        {props.result.mergedIds.length === 1 ? "ficha absorbida" : "fichas absorbidas"} ·{" "}
        {props.result.transferred.totalRecords} registros transferidos
      </div>
      <div class="mt-1">
        Cliente mantenido: <strong>{fullName()}</strong> (
        <code class="font-mono text-[11px]">{props.result.maintainedId}</code>) · Citas:{" "}
        {props.result.transferred.bookings} · Caja: {props.result.transferred.cash} · Bonos:{" "}
        {props.result.transferred.bonus} · Pedidos: {props.result.transferred.orders} ·
        Comunicaciones: {props.result.transferred.communications} · Reseñas:{" "}
        {props.result.transferred.reviews} · Cuentas web: {props.result.transferred.authUsers}
        <Show
          when={
            props.result.transferred.activeSessionsKept > 0 ||
            props.result.transferred.activeSessionsRevoked > 0
          }
        >
          {" "}
          · Sesiones online: {props.result.transferred.activeSessionsKept} activa,{" "}
          {props.result.transferred.activeSessionsRevoked} cerrada(s)
        </Show>
      </div>
    </div>
  );
}

function createFusionarClientesState(getAdminClient: () => AdminApiClient) {
  const [maintain, setMaintain] = createSignal<AdminMergeClientCandidate | null>(null);
  const [merges, setMerges] = createSignal<AdminMergeClientCandidate[]>([]);
  const [preview, setPreview] = createSignal<AdminClientMergePreviewOutput | null>(null);
  const [loadingPreview, setLoadingPreview] = createSignal(false);
  const [executing, setExecuting] = createSignal(false);
  const [confirmOpen, setConfirmOpen] = createSignal(false);
  const [result, setResult] = createSignal<AdminClientMergeExecuteOutput | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [scanningMode, setScanningMode] = createSignal<AdminDuplicateScanMode | null>(null);
  const [activeScanMode, setActiveScanMode] = createSignal<AdminDuplicateScanMode | null>(null);
  const [duplicateGroups, setDuplicateGroups] = createSignal<AdminDuplicateClientGroup[] | null>(
    null,
  );

  const selectedIds = createMemo(() => {
    const ids = new Set<string>();
    const main = maintain();
    if (main) ids.add(main.id);
    for (const dup of merges()) ids.add(dup.id);
    return ids;
  });

  const loadPreview = async (
    nextMaintain: AdminMergeClientCandidate | null,
    nextMerges: readonly AdminMergeClientCandidate[],
  ) => {
    setConfirmOpen(false);
    setError(null);
    if (!nextMaintain || nextMerges.length === 0) {
      setPreview(null);
      return;
    }
    setLoadingPreview(true);
    try {
      const next = await getAdminClient().settings.previewClientMerge.query({
        maintainId: nextMaintain.id,
        mergeIds: nextMerges.map((m) => m.id),
      });
      setPreview(next);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : "No se pudo cargar la vista previa.");
    } finally {
      setLoadingPreview(false);
    }
  };

  const applySelection = (
    nextMaintain: AdminMergeClientCandidate | null,
    nextMerges: AdminMergeClientCandidate[],
  ) => {
    setResult(null);
    setMaintain(nextMaintain);
    setMerges(nextMerges);
    void loadPreview(nextMaintain, nextMerges);
  };

  const promoteDuplicateToPrimary = (candidate: AdminMergeClientCandidate) => {
    const prevMain = maintain();
    const remaining = merges().filter((m) => m.id !== candidate.id);
    const nextMerges = prevMain ? [prevMain, ...remaining] : remaining;
    applySelection(candidate, nextMerges);
  };

  const scanDuplicates = async (mode: AdminDuplicateScanMode) => {
    if (scanningMode() !== null) return;
    setScanningMode(mode);
    setError(null);
    try {
      const data = await getAdminClient().settings.findDuplicateClients.mutate({ mode });
      setActiveScanMode(data.mode);
      setDuplicateGroups(data.groups);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron buscar duplicados.");
    } finally {
      setScanningMode(null);
    }
  };

  const executeMerge = async () => {
    const current = preview();
    if (!current || executing()) return;
    setExecuting(true);
    setError(null);
    try {
      const res = await getAdminClient().settings.executeClientMerge.mutate({
        maintainId: current.maintain.id,
        mergeIds: current.merges.map((m) => m.id),
      });
      setResult(res);
      setConfirmOpen(false);
      setMaintain(null);
      setMerges([]);
      setPreview(null);
      const removed = new Set(res.mergedIds);
      const currentDupes = duplicateGroups();
      if (currentDupes) {
        setDuplicateGroups(
          currentDupes
            .map((g) => ({ ...g, clients: g.clients.filter((c) => !removed.has(c.id)) }))
            .filter((g) => g.clients.length >= 2),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al ejecutar la fusión de clientes.");
    } finally {
      setExecuting(false);
    }
  };

  return {
    maintain,
    merges,
    selectedIds,
    preview,
    loadingPreview,
    executing,
    confirmOpen,
    setConfirmOpen,
    result,
    error,
    scanningMode,
    activeScanMode,
    duplicateGroups,
    applySelection,
    promoteDuplicateToPrimary,
    scanDuplicates,
    executeMerge,
  };
}

export function FusionarClientesPage(props: FusionarClientesPageProps) {
  const state = createFusionarClientesState(() => props.adminClient);

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div class="mx-auto max-w-5xl space-y-5">
          <div>
            <h1 class="text-xl font-bold tracking-tight text-stone-900">Fusionar Clientes</h1>
            <p class="mt-0.5 text-xs text-stone-500">
              Unifica dos o más fichas duplicadas (N→1) transfiriendo citas, caja, bonos, pedidos,
              comunicaciones y reseñas, y conservando la última sesión online activa.
            </p>
          </div>

          <DuplicateClientsPanel
            groups={state.duplicateGroups()}
            activeMode={state.activeScanMode()}
            scanningMode={state.scanningMode()}
            onScan={(mode) => void state.scanDuplicates(mode)}
            onPickGroup={(first, rest) => state.applySelection(first, rest)}
          />

          <Show when={state.error()}>
            {(msg) => (
              <div
                role="alert"
                class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                {msg()}
              </div>
            )}
          </Show>

          <Show when={state.result()}>{(res) => <MergeResultBanner result={res()} />}</Show>

          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PrimaryClientPickerPanel
              adminClient={props.adminClient}
              selected={state.maintain()}
              excludedIds={state.selectedIds()}
              onSelect={(client) => state.applySelection(client, state.merges())}
              onClear={() => state.applySelection(null, state.merges())}
            />

            <DuplicateClientsPickerPanel
              adminClient={props.adminClient}
              selected={state.merges()}
              excludedIds={state.selectedIds()}
              onAdd={(client) => state.applySelection(state.maintain(), [...state.merges(), client])}
              onRemove={(id) =>
                state.applySelection(
                  state.maintain(),
                  state.merges().filter((m) => m.id !== id),
                )
              }
              onPromoteToPrimary={state.promoteDuplicateToPrimary}
              onClearAll={() => state.applySelection(state.maintain(), [])}
            />
          </div>

          <Show when={state.loadingPreview()}>
            <div class="rounded-2xl border border-stone-200 bg-white p-5 text-xs text-stone-500">
              Calculando vista previa de fusión...
            </div>
          </Show>

          <Show when={!state.loadingPreview() && state.preview()}>
            {(current) => (
              <ClientMergePreviewCard
                preview={current()}
                confirmOpen={state.confirmOpen()}
                executing={state.executing()}
                onRequestConfirm={() => state.setConfirmOpen(true)}
                onCancelConfirm={() => state.setConfirmOpen(false)}
                onConfirmMerge={() => void state.executeMerge()}
              />
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
