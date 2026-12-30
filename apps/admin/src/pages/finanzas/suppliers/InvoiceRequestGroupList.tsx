import type { MissingInvoiceSupplierGroup } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import {
  formatRequestBadgeLabel,
  type RequestGroupFilter,
} from "./supplierPresentation";

export interface InvoiceRequestGroupListProps {
  groups: readonly MissingInvoiceSupplierGroup[];
  allGroups: readonly MissingInvoiceSupplierGroup[];
  readyForBatchCount: number;
  activeKey: string | null;
  filter: RequestGroupFilter;
  search: string;
  onFilterChange: (filter: RequestGroupFilter) => void;
  onSearchChange: (value: string) => void;
  onSelectGroup: (supplierKey: string) => void;
  onOpenBatchMode: () => void;
}

export function InvoiceRequestGroupList(props: InvoiceRequestGroupListProps) {
  const pills = () =>
    [
      { id: "all" as const, label: "Todos", count: props.allGroups.length },
      {
        id: "ready" as const,
        label: "Listos",
        count: props.allGroups.filter((g) => Boolean(g.billingEmail) && g.requestCount === 0).length,
      },
      {
        id: "missing_contact" as const,
        label: "Sin email",
        count: props.allGroups.filter((g) => !g.billingEmail).length,
      },
      {
        id: "requested" as const,
        label: "Solicitadas",
        count: props.allGroups.filter((g) => g.requestCount > 0).length,
      },
    ];

  return (
    <aside class="flex min-h-0 flex-col border-b border-stone-200 bg-stone-50/70 p-3.5 lg:w-80 lg:shrink-0 lg:border-r lg:border-b-0">
      <Show when={props.readyForBatchCount > 1}>
        <button
          type="button"
          onClick={() => props.onOpenBatchMode()}
          class="mb-2.5 w-full cursor-pointer rounded-xl bg-[#56ab29] px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#499322]"
        >
          Enviar en bloque ({props.readyForBatchCount} con email)
        </button>
      </Show>

      <div class="flex flex-wrap gap-1">
        <For each={pills()}>
          {(pill) => (
            <button
              type="button"
              onClick={() => props.onFilterChange(pill.id)}
              class={`cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                props.filter === pill.id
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
        aria-label="Buscar proveedor con facturas pendientes"
        placeholder="Buscar proveedor o email..."
        value={props.search}
        onInput={(e) => props.onSearchChange(e.currentTarget.value)}
        class="mt-2 w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
      />

      <div class="mt-2.5 max-h-56 flex-1 space-y-1.5 overflow-y-auto pr-0.5 lg:max-h-none">
        <Show
          when={props.groups.length > 0}
          fallback={
            <p class="rounded-xl border border-dashed border-stone-200 bg-white py-8 text-center text-xs text-stone-400">
              No hay proveedores en este filtro.
            </p>
          }
        >
          <For each={props.groups}>
            {(group) => {
              const reqBadge = () =>
                formatRequestBadgeLabel({
                  requestCount: group.requestCount,
                  lastRequestedAt: group.lastRequestedAt,
                });
              const active = () => props.activeKey === group.supplierKey;

              return (
                <button
                  type="button"
                  onClick={() => props.onSelectGroup(group.supplierKey)}
                  class={`w-full cursor-pointer rounded-xl border p-2.5 text-left transition ${
                    active()
                      ? "border-[#56ab29] bg-[#56ab29]/10 ring-1 ring-[#56ab29]"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <div class="flex items-start justify-between gap-2">
                    <p class="truncate text-xs font-bold text-stone-900">{group.supplierName}</p>
                    <span class="shrink-0 text-xs font-bold text-stone-900 tabular-nums">
                      {formatEuro(group.totalMissingEur)}
                    </span>
                  </div>
                  <p class="mt-0.5 truncate text-[11px] text-stone-500">
                    {group.bbvaItems.length}{" "}
                    {group.bbvaItems.length === 1 ? "pago" : "pagos"} ·{" "}
                    {group.billingEmail || "Sin email"}
                  </p>
                  <Show when={reqBadge()}>
                    {(label) => (
                      <span class="mt-1 inline-block rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        {label()}
                      </span>
                    )}
                  </Show>
                </button>
              );
            }}
          </For>
        </Show>
      </div>
    </aside>
  );
}
