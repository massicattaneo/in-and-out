import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminSupplierAnnualAuditResponse,
  SupplierAuditItem,
  SupplierAuditStatus,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
  AuditAiSummaryCard,
  AuditSummaryStrip,
  SupplierAuditRow,
} from "./SupplierAuditSections";
import { InvoiceRequestModal } from "../suppliers/InvoiceRequestModal";

export interface SupplierAuditModalProps {
  open: boolean;
  initialYear: number;
  apiBaseUrl: string;
  adminClient: AdminApiClient;
  onClose: () => void;
  onRequestChanged?: () => void;
}

type AuditFilter = "issues" | SupplierAuditStatus | "all";

function filterAuditSuppliers(
  list: readonly SupplierAuditItem[],
  currentFilter: AuditFilter,
  query: string,
): SupplierAuditItem[] {
  const q = query.trim().toLowerCase();
  return list.filter((item) => {
    if (currentFilter === "issues" && item.status === "balanced") return false;
    if (currentFilter !== "issues" && currentFilter !== "all" && item.status !== currentFilter) {
      return false;
    }
    if (!q) return true;
    return (
      item.supplierName.toLowerCase().includes(q) || (item.supplierNif ?? "").toLowerCase().includes(q)
    );
  });
}

function buildAuditFilterPills(summary: AdminSupplierAnnualAuditResponse["summary"] | undefined) {
  return [
    { id: "issues" as const, label: "Con incidencias", count: summary?.suppliersWithIssues ?? 0 },
    {
      id: "missing_invoices" as const,
      label: "Faltan facturas",
      count: summary?.missingInvoicesSuppliers ?? 0,
    },
    {
      id: "possible_overpayment" as const,
      label: "Posible sobrepago",
      count: summary?.possibleOverpaymentSuppliers ?? 0,
    },
    {
      id: "invoices_without_payment" as const,
      label: "Sin pago BBVA",
      count: summary?.invoicesWithoutPaymentSuppliers ?? 0,
    },
    { id: "all" as const, label: "Todos", count: summary?.totalSuppliers ?? 0 },
  ];
}

async function downloadSupplierAuditPdf(
  apiBaseUrl: string,
  audit: AdminSupplierAnnualAuditResponse,
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/admin/finance/supplier-audit-pdf`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(audit),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "No se pudo generar el PDF del informe.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Informe-Proveedores-IA-${audit.year}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

function AuditModalHeader(props: {
  year: number;
  yearOptions: readonly number[];
  loading: boolean;
  downloadingPdf: boolean;
  canDownloadPdf: boolean;
  onChangeYear: (year: number) => void;
  onRefresh: () => void;
  onDownloadPdf: () => void;
  onClose: () => void;
}) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-white px-5 py-3.5">
      <div>
        <h2 class="text-sm font-bold text-stone-950">Informe anual por proveedor (IA)</h2>
        <p class="text-[11px] text-stone-500">
          Facturas faltantes, posibles sobrepagos y facturas sin salida BBVA en todo el año.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <select
          aria-label="Año del informe de proveedores"
          value={props.year}
          onChange={(e) => props.onChangeYear(Number(e.currentTarget.value))}
          class="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-stone-800 focus:outline-none"
        >
          <For each={props.yearOptions}>{(yr) => <option value={yr}>{yr}</option>}</For>
        </select>
        <button
          type="button"
          disabled={props.loading}
          onClick={() => props.onRefresh()}
          class="cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {props.loading ? "Analizando..." : "Re-analizar IA"}
        </button>
        <button
          type="button"
          disabled={!props.canDownloadPdf || props.downloadingPdf}
          onClick={() => props.onDownloadPdf()}
          class="cursor-pointer rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.downloadingPdf ? "Generando PDF..." : "Descargar PDF"}
        </button>
        <button
          type="button"
          onClick={() => props.onClose()}
          class="cursor-pointer rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

function buildAuditYearOptions(): number[] {
  const current = new Date().getFullYear();
  return Array.from({ length: 5 }, (_, i) => current - i);
}

function AuditResultsToolbar(props: {
  filter: AuditFilter;
  search: string;
  filterPills: ReadonlyArray<{ id: AuditFilter; label: string; count: number }>;
  onFilterChange: (filter: AuditFilter) => void;
  onSearchChange: (value: string) => void;
}) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap gap-1">
        <For each={props.filterPills}>
          {(pill) => (
            <button
              type="button"
              onClick={() => props.onFilterChange(pill.id)}
              class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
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
        aria-label="Buscar proveedor en informe"
        placeholder="Filtrar proveedor o NIF..."
        value={props.search}
        onInput={(e) => props.onSearchChange(e.currentTarget.value)}
        class="w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none sm:w-64"
      />
    </div>
  );
}

export function SupplierAuditModal(props: SupplierAuditModalProps) {
  const [year, setYear] = createSignal(props.initialYear);
  const [data, setData] = createSignal<AdminSupplierAnnualAuditResponse | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [downloadingPdf, setDownloadingPdf] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [filter, setFilter] = createSignal<AuditFilter>("issues");
  const [search, setSearch] = createSignal("");
  const [expandedKey, setExpandedKey] = createSignal<string | null>(null);
  const [requestSupplierKey, setRequestSupplierKey] = createSignal<string | null>(null);
  const yearOptions = buildAuditYearOptions();
  const auditYearPeriod = () => ({
    fromMs: Date.UTC(year(), 0, 1, 0, 0, 0),
    toMs: Date.UTC(year(), 11, 31, 23, 59, 59, 999),
  });

  const runAudit = async (targetYear: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await props.adminClient.finance.supplierAnnualAudit.mutate({ year: targetYear });
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo generar el informe de proveedores.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    const audit = data();
    if (!audit || downloadingPdf()) return;
    setDownloadingPdf(true);
    setError(null);
    try {
      await downloadSupplierAuditPdf(props.apiBaseUrl, audit);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al descargar el PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  createEffect(() => {
    if (!props.open) return;
    void runAudit(year());
  });

  const filteredSuppliers = createMemo(() =>
    filterAuditSuppliers(data()?.suppliers ?? [], filter(), search()),
  );
  const filterPills = createMemo(() => buildAuditFilterPills(data()?.summary));

  return (
    <Show when={props.open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Informe anual de proveedores"
        class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[1px]"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div class="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[#f5f5f4] shadow-2xl">
          <AuditModalHeader
            year={year()}
            yearOptions={yearOptions}
            loading={loading()}
            downloadingPdf={downloadingPdf()}
            canDownloadPdf={Boolean(!loading() && data())}
            onChangeYear={setYear}
            onRefresh={() => void runAudit(year())}
            onDownloadPdf={() => void handleDownloadPdf()}
            onClose={() => props.onClose()}
          />

          <div class="flex-1 space-y-3 overflow-y-auto p-5">
            <Show when={error()}>
              {(msg) => (
                <p
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  {msg()}
                </p>
              )}
            </Show>

            <Show
              when={!loading() && data()}
              fallback={
                <div class="rounded-2xl border border-stone-200 bg-white py-14 text-center text-xs text-stone-500">
                  Analizando movimientos BBVA, facturas del año {year()} y resumen con IA...
                </div>
              }
            >
              {(audit) => (
                <>
                  <AuditSummaryStrip data={audit()} />
                  <AuditAiSummaryCard data={audit()} />

                  <AuditResultsToolbar
                    filter={filter()}
                    search={search()}
                    filterPills={filterPills()}
                    onFilterChange={setFilter}
                    onSearchChange={setSearch}
                  />

                  <div class="space-y-2">
                    <Show
                      when={filteredSuppliers().length > 0}
                      fallback={
                        <p class="rounded-xl border border-dashed border-stone-300 bg-white py-8 text-center text-xs text-stone-400">
                          No hay proveedores en esta categoría.
                        </p>
                      }
                    >
                      <For each={filteredSuppliers()}>
                        {(item) => (
                          <SupplierAuditRow
                            item={item}
                            expanded={expandedKey() === item.supplierKey}
                            onToggle={() =>
                              setExpandedKey((prev) =>
                                prev === item.supplierKey ? null : item.supplierKey,
                              )
                            }
                            onRequestInvoices={() => setRequestSupplierKey(item.supplierKey)}
                          />
                        )}
                      </For>
                    </Show>
                  </div>
                </>
              )}
            </Show>
          </div>
        </div>
      </div>

      <InvoiceRequestModal
        open={Boolean(requestSupplierKey())}
        adminClient={props.adminClient}
        period={auditYearPeriod()}
        target={requestSupplierKey() ? { supplierKey: requestSupplierKey()! } : null}
        onClose={() => setRequestSupplierKey(null)}
        onChanged={() => props.onRequestChanged?.()}
      />
    </Show>
  );
}
