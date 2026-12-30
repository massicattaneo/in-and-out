import type {
  AdminSupplierAnnualAuditResponse,
  SupplierAuditItem,
  SupplierAuditStatus,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import { formatShortDate } from "./reconciliationPresentation";

const STATUS_META: Record<SupplierAuditStatus, { label: string; badgeClass: string }> = {
  missing_invoices: {
    label: "Faltan facturas",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
  },
  possible_overpayment: {
    label: "Posible sobrepago",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
  },
  invoices_without_payment: {
    label: "Facturas sin pago",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
  },
  balanced: {
    label: "Cuadrado ✓",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
};

export function AuditSummaryStrip(props: { data: AdminSupplierAnnualAuditResponse }) {
  const s = () => props.data.summary;
  return (
    <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
      <div class="rounded-xl border border-rose-200 bg-rose-50/60 px-3.5 py-2.5">
        <p class="text-[11px] font-semibold text-rose-700">Faltan facturas</p>
        <p class="mt-0.5 text-sm font-bold text-rose-900 tabular-nums">
          {s().missingInvoicesSuppliers} prov. · {formatEuro(s().missingInvoicesEur)}
        </p>
      </div>
      <div class="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
        <p class="text-[11px] font-semibold text-amber-800">Posible sobrepago</p>
        <p class="mt-0.5 text-sm font-bold text-amber-950 tabular-nums">
          {s().possibleOverpaymentSuppliers} prov. · {formatEuro(s().possibleOverpaymentEur)}
        </p>
      </div>
      <div class="rounded-xl border border-sky-200 bg-sky-50/60 px-3.5 py-2.5">
        <p class="text-[11px] font-semibold text-sky-800">Facturas sin salida BBVA</p>
        <p class="mt-0.5 text-sm font-bold text-sky-950 tabular-nums">
          {s().invoicesWithoutPaymentSuppliers} prov. · {formatEuro(s().invoicesWithoutPaymentEur)}
        </p>
      </div>
    </div>
  );
}

export function AuditAiSummaryCard(props: { data: AdminSupplierAnnualAuditResponse }) {
  return (
    <Show when={props.data.aiSummary || props.data.aiPriorityActions.length > 0 || props.data.aiError}>
      <div class="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 text-xs">
        <p class="font-bold text-indigo-950">Resumen IA ({props.data.year})</p>
        <Show when={props.data.aiSummary}>
          {(text) => <p class="mt-1 leading-relaxed text-indigo-900">{text()}</p>}
        </Show>
        <Show when={props.data.aiPriorityActions.length > 0}>
          <ul class="mt-2 space-y-1 text-indigo-950">
            <For each={props.data.aiPriorityActions}>
              {(action) => (
                <li class="flex items-start gap-1.5">
                  <span class="font-bold text-indigo-600">•</span>
                  <span>{action}</span>
                </li>
              )}
            </For>
          </ul>
        </Show>
        <Show when={props.data.aiError}>
          {(err) => <p class="mt-1 text-[11px] text-amber-800">{err()}</p>}
        </Show>
      </div>
    </Show>
  );
}

export function SupplierAuditRow(props: {
  item: SupplierAuditItem;
  expanded: boolean;
  onToggle: () => void;
  onRequestInvoices?: () => void;
}) {
  const meta = () => STATUS_META[props.item.status];
  const deltaPrefix = () => (props.item.deltaEur > 0 ? "+" : "");
  const deltaColor = () =>
    props.item.deltaEur > 1
      ? "text-rose-700"
      : props.item.deltaEur < -1
        ? "text-sky-700"
        : "text-emerald-700";

  return (
    <div class="rounded-xl border border-stone-200 bg-white">
      <button
        type="button"
        onClick={() => props.onToggle()}
        class="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-stone-50"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="truncate text-xs font-bold text-stone-900">{props.item.supplierName}</span>
            <Show when={props.item.supplierNif}>
              {(nif) => <span class="text-[10px] text-stone-400">{nif()}</span>}
            </Show>
            <span
              class={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta().badgeClass}`}
            >
              {meta().label}
            </span>
          </div>
          <Show when={props.item.aiInsight}>
            {(insight) => <p class="mt-0.5 text-[11px] text-indigo-700">{insight()}</p>}
          </Show>
        </div>

        <div class="flex shrink-0 items-center gap-4 text-right text-xs tabular-nums">
          <div>
            <p class="text-[10px] text-stone-400">BBVA ({props.item.bbvaCount})</p>
            <p class="font-semibold text-stone-800">{formatEuro(props.item.bbvaTotalEur)}</p>
          </div>
          <div>
            <p class="text-[10px] text-stone-400">Facturas ({props.item.invoicesCount})</p>
            <p class="font-semibold text-stone-800">{formatEuro(props.item.invoicesTotalEur)}</p>
          </div>
          <div class="min-w-[78px]">
            <p class="text-[10px] text-stone-400">Diferencia</p>
            <p class={`font-bold ${deltaColor()}`}>
              {deltaPrefix()}
              {formatEuro(props.item.deltaEur)}
            </p>
          </div>
          <span class="text-xs text-stone-400">{props.expanded ? "▲" : "▼"}</span>
        </div>
      </button>

      <Show when={props.expanded}>
        <div class="grid grid-cols-1 gap-3 border-t border-stone-100 bg-stone-50/70 px-3.5 py-3 text-xs sm:grid-cols-2">
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="font-semibold text-rose-800">
                Pagos BBVA sin factura completa ({props.item.unmatchedBbva.length})
              </p>
              <Show when={props.item.unmatchedBbva.length > 0 && props.onRequestInvoices}>
                <button
                  type="button"
                  onClick={() => props.onRequestInvoices?.()}
                  class="cursor-pointer rounded-lg bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#499322]"
                >
                  Pedir facturas ({props.item.unmatchedBbva.length})
                </button>
              </Show>
            </div>
            <Show
              when={props.item.unmatchedBbva.length > 0}
              fallback={<p class="mt-1 text-[11px] text-stone-400">Ninguno.</p>}
            >
              <ul class="mt-1.5 space-y-1">
                <For each={props.item.unmatchedBbva}>
                  {(b) => (
                    <li class="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] ring-1 ring-stone-200/70">
                      <span class="truncate text-stone-700">
                        {formatShortDate(b.date)} · {b.description}
                      </span>
                      <span class="shrink-0 font-bold text-stone-900 tabular-nums">
                        {formatEuro(b.amountEur)}
                        <Show when={b.partialMissingEur !== null}>
                          <span class="ml-1 font-normal text-amber-700">
                            (falta {formatEuro(b.partialMissingEur!)})
                          </span>
                        </Show>
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>

          <div>
            <p class="font-semibold text-sky-800">
              Facturas sin salida BBVA ({props.item.unlinkedInvoices.length})
            </p>
            <Show
              when={props.item.unlinkedInvoices.length > 0}
              fallback={<p class="mt-1 text-[11px] text-stone-400">Ninguna.</p>}
            >
              <ul class="mt-1.5 space-y-1">
                <For each={props.item.unlinkedInvoices}>
                  {(inv) => (
                    <li class="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] ring-1 ring-stone-200/70">
                      <span class="truncate text-stone-700">
                        {formatShortDate(inv.date)}
                        {inv.invoiceNumber ? ` · Nº ${inv.invoiceNumber}` : ""}
                      </span>
                      <span class="shrink-0 font-bold text-stone-900 tabular-nums">
                        {formatEuro(inv.totalEur)}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
}
