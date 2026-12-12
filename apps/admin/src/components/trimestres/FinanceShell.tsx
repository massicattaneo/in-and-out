import { A, useLocation, useSearchParams } from "@solidjs/router";
import { createMemo, createSignal, For, Show, type JSX } from "solid-js";
import {
  buildQuarterOptions,
  computePeriodBounds,
  getDefaultQuarterOption,
  type QuarterOption,
} from "./quarterUtils";
import { QuarterSelectorBar } from "./QuarterSelectorBar";

export interface FinanceNavLink {
  href: string;
  label: string;
}

export const FINANCE_SUB_NAV_LINKS: readonly FinanceNavLink[] = [
  { href: "/finanzas/bbva", label: "Gastos BBVA" },
  { href: "/finanzas/iva", label: "Facturas e IVA" },
  { href: "/finanzas/recibidas", label: "Facturas recibidas" },
  { href: "/finanzas/gastos", label: "Dónde va el dinero" },
  { href: "/finanzas/beneficios", label: "Beneficios" },
];

export function readSearchParam(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export interface FinancePeriodState {
  quarterOptions: QuarterOption[];
  defaultQuarter: QuarterOption;
  selectedIds: () => string[];
  selectedQuarters: () => QuarterOption[];
  activeQuarterKey: () => string | undefined;
  period: () => { fromMs: number; toMs: number; periodLabel: string };
  handleToggleQuarter: (quarterId: string) => void;
  handleSelectSingle: (quarterId: string) => void;
  buildFinanceHref: (pathname: string, extraParams?: Record<string, string | undefined>) => string;
}

export function useFinancePeriod(): FinancePeriodState {
  const quarterOptions = buildQuarterOptions(12);
  const validQuarterIds = new Set(quarterOptions.map((q) => q.id));
  const defaultQuarter = getDefaultQuarterOption(quarterOptions);

  const [searchParams, setSearchParams] = useSearchParams<{ q?: string }>();

  const selectedIds = createMemo<string[]>(() => {
    const raw = readSearchParam(searchParams.q);
    if (!raw) return [defaultQuarter.id];
    const parsed = raw
      .split(",")
      .map((s) => s.trim())
      .filter((id) => validQuarterIds.has(id));
    return parsed.length > 0 ? Array.from(new Set(parsed)) : [defaultQuarter.id];
  });

  const selectedQuarters = createMemo(() =>
    quarterOptions.filter((q) => selectedIds().includes(q.id)),
  );

  const activeQuarterKey = createMemo(() =>
    selectedIds().length === 1 ? selectedIds()[0] : undefined,
  );

  const period = createMemo(
    () =>
      computePeriodBounds(selectedQuarters()) ?? {
        fromMs: defaultQuarter.fromMs,
        toMs: defaultQuarter.toMs,
        periodLabel: defaultQuarter.label,
      },
  );

  const handleToggleQuarter = (quarterId: string) => {
    const prev = selectedIds();
    let next: string[];
    if (prev.includes(quarterId)) {
      if (prev.length === 1) return;
      next = prev.filter((id) => id !== quarterId);
    } else {
      next = [...prev, quarterId];
    }
    setSearchParams({ q: next.join(",") }, { replace: true });
  };

  const handleSelectSingle = (quarterId: string) => {
    setSearchParams({ q: quarterId }, { replace: true });
  };

  const buildFinanceHref = (
    pathname: string,
    extraParams?: Record<string, string | undefined>,
  ): string => {
    const params = new URLSearchParams();
    const rawQ = readSearchParam(searchParams.q);
    if (rawQ) params.set("q", rawQ);
    if (extraParams) {
      for (const [k, v] of Object.entries(extraParams)) {
        if (v) params.set(k, v);
      }
    }
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  return {
    quarterOptions,
    defaultQuarter,
    selectedIds,
    selectedQuarters,
    activeQuarterKey,
    period,
    handleToggleQuarter,
    handleSelectSingle,
    buildFinanceHref,
  };
}

export interface FinanceShellProps {
  title: string;
  subtitle: string;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
  periodState: FinancePeriodState;
  showQuarterSelector?: boolean;
  headerActions?: JSX.Element;
  children: JSX.Element;
}

export function FinanceShell(props: FinanceShellProps) {
  const location = useLocation();
  const [reportYear, setReportYear] = createSignal(new Date().getFullYear());
  const [downloadingReport, setDownloadingReport] = createSignal(false);
  const [reportError, setReportError] = createSignal<string | null>(null);

  const reportYearOptions = createMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => currentYear - i);
  });

  const handleDownloadAnnualReport = async () => {
    if (downloadingReport()) return;
    setDownloadingReport(true);
    setReportError(null);
    try {
      const year = reportYear();
      const token = props.getBearerToken();
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/annual-report-pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ year }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo generar el informe anual PDF.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Informe-Anual-InAndOut-${year}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : "Error al descargar el informe anual PDF.",
      );
    } finally {
      setDownloadingReport(false);
    }
  };

  return (
    <div class="h-full overflow-y-auto bg-[#eeeeee]">
      <div class="border-b border-stone-200/90 bg-white px-5 py-4 shadow-2xs">
        <div class="mx-auto max-w-7xl space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-lg font-bold tracking-tight text-stone-950">{props.title}</h1>
              <p class="text-xs text-stone-500">{props.subtitle}</p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Show when={props.showQuarterSelector !== false && props.periodState.period().periodLabel}>
                <span class="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700">
                  {props.periodState.period().periodLabel}
                </span>
              </Show>
              <Show when={props.showQuarterSelector !== false}>
                <span
                  class={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    props.periodState.selectedIds().length === 1
                      ? "bg-[#56ab29]/15 text-[#3d7c1c]"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {props.periodState.selectedIds().length === 1
                    ? "1 trimestre · Emisión habilitada"
                    : `${props.periodState.selectedIds().length} trimestres · Modo consulta`}
                </span>
              </Show>
              {props.headerActions}
              <div class="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1">
                <select
                  aria-label="Año del informe anual"
                  value={reportYear()}
                  onChange={(e) => setReportYear(Number(e.currentTarget.value))}
                  class="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-stone-800 focus:outline-none"
                >
                  <For each={reportYearOptions()}>
                    {(yr) => <option value={yr}>{yr}</option>}
                  </For>
                </select>
                <button
                  type="button"
                  disabled={downloadingReport()}
                  onClick={() => void handleDownloadAnnualReport()}
                  class="cursor-pointer rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {downloadingReport() ? "Generando PDF..." : "Informe anual (PDF)"}
                </button>
              </div>
            </div>
          </div>

          <Show when={reportError()}>
            {(msg) => (
              <p
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {msg()}
              </p>
            )}
          </Show>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
            <Show when={props.showQuarterSelector !== false} fallback={<div />}>
              <QuarterSelectorBar
                options={props.periodState.quarterOptions}
                selectedIds={props.periodState.selectedIds()}
                onToggleQuarter={props.periodState.handleToggleQuarter}
                onSelectSingle={props.periodState.handleSelectSingle}
              />
            </Show>

            <nav class="flex flex-wrap gap-1" aria-label="Secciones de finanzas">
              <For each={FINANCE_SUB_NAV_LINKS}>
                {(link) => {
                  const active = () => location.pathname === link.href;
                  return (
                    <A
                      href={props.periodState.buildFinanceHref(link.href)}
                      aria-current={active() ? "page" : undefined}
                      class={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active()
                          ? "bg-[#56ab29] text-white shadow-2xs"
                          : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                      }`}
                    >
                      {link.label}
                    </A>
                  );
                }}
              </For>
            </nav>
          </div>
        </div>
      </div>

      <div class="p-5">
        <div class="mx-auto max-w-7xl space-y-5">{props.children}</div>
      </div>
    </div>
  );
}
