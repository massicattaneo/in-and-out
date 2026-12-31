import {
  buildWhatsappSendUrl,
  estimateRecoverableVatFromGross,
  type AdminSupplierListItem,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import {
  CONTACT_SOURCE_META,
  formatRequestBadgeLabel,
} from "./supplierPresentation";

export interface SuppliersTableProps {
  items: readonly AdminSupplierListItem[];
  loading: boolean;
  aiAvailable: boolean;
  enrichingId: string | null;
  selectedIds: readonly string[];
  onToggleSelect: (id: string) => void;
  onEdit: (supplier: AdminSupplierListItem) => void;
  onEnrichFromInvoices: (supplier: AdminSupplierListItem) => void;
  onRequestInvoices: (supplier: AdminSupplierListItem) => void;
}

function SupplierRow(props: {
  supplier: AdminSupplierListItem;
  selected: boolean;
  enriching: boolean;
  busyEnriching: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onEnrichFromInvoices: () => void;
  onRequestInvoices: () => void;
}) {
  const sourceMeta = () => CONTACT_SOURCE_META[props.supplier.contactSource];
  const reqBadge = () =>
    formatRequestBadgeLabel({
      requestCount: props.supplier.requestCount,
      lastRequestedAt: props.supplier.lastRequestedAt,
    });
  const waHref = () =>
    props.supplier.whatsapp ? buildWhatsappSendUrl(props.supplier.whatsapp, "") : null;

  return (
    <tr class={props.selected ? "bg-emerald-50/50 hover:bg-emerald-50/80" : "hover:bg-stone-50/70"}>
      <td class="w-8 py-2.5 pl-3.5 pr-1 align-middle">
        <input
          type="checkbox"
          aria-label={`Seleccionar ${props.supplier.name}`}
          checked={props.selected}
          onChange={() => props.onToggleSelect()}
          class="h-3.5 w-3.5 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
      </td>
      <td class="px-3.5 py-2.5">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => props.onEdit()}
            class="cursor-pointer text-left text-xs font-bold text-stone-900 hover:text-[#3d7c1c] hover:underline"
          >
            {props.supplier.name}
          </button>
          <span
            class={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${sourceMeta().badgeClass}`}
          >
            {sourceMeta().label}
          </span>
        </div>
        <p class="mt-0.5 text-[11px] text-stone-500">
          {props.supplier.nif || "Sin NIF"}
          {props.supplier.totalInvoicesCount > 0
            ? ` · ${props.supplier.totalInvoicesCount} facturas`
            : ""}
        </p>
      </td>

      <td class="px-3 py-2.5 text-xs">
        <Show
          when={props.supplier.billingEmail}
          fallback={<span class="text-stone-400">Sin email</span>}
        >
          {(email) => <span class="font-medium text-stone-800">{email()}</span>}
        </Show>
        <Show when={props.supplier.website}>
          {(url) => (
            <div class="mt-0.5">
              <a
                href={url()}
                target="_blank"
                rel="noopener noreferrer"
                class="text-[11px] font-medium text-stone-500 hover:text-stone-800 hover:underline"
              >
                {url().replace(/^https?:\/\//i, "").replace(/\/$/, "")} ↗
              </a>
            </div>
          )}
        </Show>
      </td>

      <td class="px-3 py-2.5 text-xs">
        <Show
          when={props.supplier.phone || props.supplier.whatsapp}
          fallback={<span class="text-stone-400">—</span>}
        >
          <div class="space-y-0.5">
            <Show when={props.supplier.phone}>
              {(phone) => <p class="text-stone-700 tabular-nums">{phone()}</p>}
            </Show>
            <Show when={props.supplier.whatsapp}>
              {(wa) => (
                <a
                  href={waHref() ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  WhatsApp: {wa()} ↗
                </a>
              )}
            </Show>
          </div>
        </Show>
      </td>

      <td class="whitespace-nowrap px-3 py-2.5 text-right text-xs tabular-nums">
        <Show
          when={props.supplier.pendingBbvaCount > 0}
          fallback={<span class="text-[11px] text-emerald-700">Al día ✓</span>}
        >
          <p class="font-bold text-rose-700">{formatEuro(props.supplier.pendingMissingEur)}</p>
          <p class="text-[10px] font-semibold text-emerald-700">
            ~{formatEuro(estimateRecoverableVatFromGross(props.supplier.pendingMissingEur))} IVA
          </p>
          <p class="text-[10px] text-stone-500">
            {props.supplier.pendingBbvaCount}{" "}
            {props.supplier.pendingBbvaCount === 1 ? "pago pendiente" : "pagos pendientes"}
          </p>
          <Show when={reqBadge()}>
            {(label) => (
              <span class="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                {label()}
              </span>
            )}
          </Show>
        </Show>
      </td>

      <td class="w-px whitespace-nowrap px-3.5 py-2.5 text-right">
        <div class="flex flex-nowrap items-center justify-end gap-1.5">
          <button
            type="button"
            disabled={props.busyEnriching}
            onClick={() => props.onEnrichFromInvoices()}
            class="cursor-pointer whitespace-nowrap rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            {props.enriching ? "Buscando..." : "De facturas"}
          </button>
          <Show when={props.supplier.pendingBbvaCount > 0}>
            <button
              type="button"
              onClick={() => props.onRequestInvoices()}
              class="cursor-pointer whitespace-nowrap rounded-lg bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#499322]"
            >
              {props.supplier.requestCount > 0 ? "Recordatorio" : "Pedir"}
            </button>
          </Show>
          <button
            type="button"
            onClick={() => props.onEdit()}
            class="cursor-pointer whitespace-nowrap rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
          >
            Editar
          </button>
        </div>
      </td>
    </tr>
  );
}

export function SuppliersTable(props: SuppliersTableProps) {
  return (
    <div class="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-xs">
      <Show
        when={!props.loading}
        fallback={<p class="py-12 text-center text-xs text-stone-400">Cargando proveedores...</p>}
      >
        <Show
          when={props.items.length > 0}
          fallback={
            <p class="py-12 text-center text-xs text-stone-400">
              No hay proveedores todavía. Pulsa «Sincronizar historial» para importar los de tus
              facturas y extractos BBVA.
            </p>
          }
        >
          <table class="w-full text-left">
            <thead class="border-b border-stone-200 bg-stone-50 text-[11px] font-semibold text-stone-500">
              <tr>
                <th class="w-8 py-2.5 pl-3.5 pr-1">
                  <span class="sr-only">Seleccionar</span>
                </th>
                <th class="px-3.5 py-2.5">Proveedor</th>
                <th class="px-3 py-2.5">Email / Web</th>
                <th class="px-3 py-2.5">Teléfono / WhatsApp</th>
                <th class="whitespace-nowrap px-3 py-2.5 text-right">Pendientes</th>
                <th class="w-px whitespace-nowrap px-3.5 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.items}>
                {(supplier) => (
                  <SupplierRow
                    supplier={supplier}
                    selected={props.selectedIds.includes(supplier.id)}
                    enriching={props.enrichingId === supplier.id}
                    busyEnriching={Boolean(props.enrichingId)}
                    onToggleSelect={() => props.onToggleSelect(supplier.id)}
                    onEdit={() => props.onEdit(supplier)}
                    onEnrichFromInvoices={() => props.onEnrichFromInvoices(supplier)}
                    onRequestInvoices={() => props.onRequestInvoices(supplier)}
                  />
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </Show>
    </div>
  );
}
