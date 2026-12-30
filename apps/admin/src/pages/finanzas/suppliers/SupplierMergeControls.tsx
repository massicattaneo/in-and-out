import type {
  AdminSupplierListItem,
  DuplicateSupplierCluster,
  SupplierDuplicateReason,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";

const REASON_LABELS: Record<SupplierDuplicateReason, string> = {
  nif: "mismo NIF",
  email: "mismo email",
  phone: "mismo teléfono",
  name: "mismo nombre",
};

function formatReasons(reasons: readonly SupplierDuplicateReason[]): string {
  return reasons.map((r) => REASON_LABELS[r]).join(" · ");
}

export function DuplicateSuppliersBanner(props: {
  clusters: readonly DuplicateSupplierCluster<AdminSupplierListItem>[];
  merging: boolean;
  onMergeCluster: (targetId: string, sourceIds: string[]) => void;
  onDeduplicateAll: () => void;
}) {
  const totalDuplicates = () =>
    props.clusters.reduce((sum, cluster) => sum + cluster.duplicates.length, 0);

  return (
    <Show when={props.clusters.length > 0}>
      <div class="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-950">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="font-bold">
              Posibles proveedores duplicados detectados ({props.clusters.length}{" "}
              {props.clusters.length === 1 ? "grupo" : "grupos"} · {totalDuplicates()}{" "}
              {totalDuplicates() === 1 ? "duplicado" : "duplicados"})
            </p>
            <p class="mt-0.5 text-[11px] text-amber-800">
              Coinciden por NIF, email, teléfono o nombre fiscal (ej. S.L. / S.L.U.). Al fusionar se
              conservan todos los alias, contactos e historial.
            </p>
          </div>
          <button
            type="button"
            disabled={props.merging}
            onClick={() => props.onDeduplicateAll()}
            class="cursor-pointer rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-amber-700 disabled:opacity-50"
          >
            {props.merging ? "Fusionando..." : `Fusionar todos (${totalDuplicates()})`}
          </button>
        </div>

        <ul class="mt-2.5 space-y-1.5">
          <For each={props.clusters.slice(0, 6)}>
            {(cluster) => (
              <li class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/85 px-3 py-1.5 ring-1 ring-amber-200/80">
                <div class="min-w-0">
                  <span class="font-bold text-stone-900">{cluster.primary.name}</span>
                  <span class="mx-1.5 text-amber-700">←</span>
                  <span class="text-stone-700">
                    {cluster.duplicates
                      .slice(0, 3)
                      .map((d) => d.name)
                      .join(", ")}
                    {cluster.duplicates.length > 3
                      ? ` y ${cluster.duplicates.length - 3} más`
                      : ""}
                  </span>
                  <span class="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                    {formatReasons(cluster.reasons)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={props.merging}
                  onClick={() =>
                    props.onMergeCluster(
                      cluster.primary.id,
                      cluster.duplicates.map((d) => d.id),
                    )
                  }
                  class="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                >
                  Fusionar
                </button>
              </li>
            )}
          </For>
        </ul>
      </div>
    </Show>
  );
}

export function SelectedSuppliersMergeBar(props: {
  selectedSuppliers: readonly AdminSupplierListItem[];
  merging: boolean;
  onMerge: (targetId: string, sourceIds: string[]) => void;
  onClear: () => void;
}) {
  const [targetId, setTargetId] = createSignal("");

  createEffect(() => {
    const list = props.selectedSuppliers;
    if (list.length === 0) {
      setTargetId("");
      return;
    }
    if (!list.some((s) => s.id === targetId())) {
      setTargetId(list[0]!.id);
    }
  });

  const handleConfirm = () => {
    const primaryId = targetId() || props.selectedSuppliers[0]?.id;
    if (!primaryId) return;
    const sourceIds = props.selectedSuppliers
      .map((s) => s.id)
      .filter((id) => id !== primaryId);
    if (sourceIds.length > 0) props.onMerge(primaryId, sourceIds);
  };

  return (
    <Show when={props.selectedSuppliers.length >= 2}>
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-bold text-emerald-950">
            {props.selectedSuppliers.length} proveedores seleccionados
          </span>
          <label class="flex items-center gap-1.5 text-[11px] font-medium text-emerald-900">
            <span>Conservar como principal:</span>
            <select
              aria-label="Proveedor principal"
              value={targetId()}
              onChange={(e) => setTargetId(e.currentTarget.value)}
              class="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-semibold text-stone-900 focus:border-[#56ab29] focus:outline-none"
            >
              <For each={props.selectedSuppliers}>
                {(sup) => (
                  <option value={sup.id}>
                    {sup.name}
                    {sup.nif ? ` (${sup.nif})` : ""}
                  </option>
                )}
              </For>
            </select>
          </label>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            disabled={props.merging}
            onClick={() => props.onClear()}
            class="cursor-pointer rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={props.merging}
            onClick={handleConfirm}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1 text-xs font-bold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {props.merging ? "Fusionando..." : "Fusionar seleccionados"}
          </button>
        </div>
      </div>
    </Show>
  );
}

export function DrawerMergeSupplierSection(props: {
  currentSupplier: AdminSupplierListItem;
  allSuppliers: readonly AdminSupplierListItem[];
  merging: boolean;
  onMergeIntoCurrent: (sourceId: string) => void;
}) {
  const [sourceId, setSourceId] = createSignal("");
  const otherSuppliers = createMemo(() =>
    props.allSuppliers
      .filter((s) => s.id !== props.currentSupplier.id)
      .sort((a, b) => a.name.localeCompare(b.name, "es")),
  );

  return (
    <Show when={otherSuppliers().length > 0}>
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
        <p class="text-xs font-bold text-stone-800">Fusionar duplicado en este proveedor</p>
        <p class="mt-0.5 text-[11px] text-stone-500">
          Absorbe los alias, datos de contacto faltantes e historial de solicitudes de otro
          proveedor duplicado y lo elimina.
        </p>
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <select
            aria-label="Proveedor duplicado a fusionar"
            value={sourceId()}
            onChange={(e) => setSourceId(e.currentTarget.value)}
            class="min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          >
            <option value="">Selecciona otro proveedor...</option>
            <For each={otherSuppliers()}>
              {(sup) => (
                <option value={sup.id}>
                  {sup.name}
                  {sup.billingEmail ? ` · ${sup.billingEmail}` : ""}
                  {sup.nif ? ` · ${sup.nif}` : ""}
                </option>
              )}
            </For>
          </select>
          <button
            type="button"
            disabled={props.merging || !sourceId()}
            onClick={() => {
              const chosen = sourceId();
              if (!chosen) return;
              props.onMergeIntoCurrent(chosen);
              setSourceId("");
            }}
            class="cursor-pointer rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.merging ? "Fusionando..." : "Fusionar aquí"}
          </button>
        </div>
      </div>
    </Show>
  );
}
