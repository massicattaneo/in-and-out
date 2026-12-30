import { A, useLocation, useSearchParams } from "@solidjs/router";
import { createMemo, For, Show, type JSX } from "solid-js";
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
  { href: "/finanzas/conciliacion", label: "Conciliación" },
  { href: "/finanzas/proveedores", label: "Proveedores" },
  { href: "/finanzas/iva", label: "IVA y Facturas" },
  { href: "/finanzas/resumen", label: "Resumen" },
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
  subtitle?: string;
  periodState: FinancePeriodState;
  showQuarterSelector?: boolean;
  fitViewport?: boolean;
  headerActions?: JSX.Element;
  children: JSX.Element;
}

export function FinanceShell(props: FinanceShellProps) {
  const location = useLocation();

  return (
    <div
      class={
        props.fitViewport
          ? "flex h-full flex-col overflow-y-auto bg-[#f5f5f4] lg:overflow-hidden"
          : "h-full overflow-y-auto bg-[#f5f5f4]"
      }
    >
      <div class="shrink-0 border-b border-stone-200/90 bg-white px-5 py-3 shadow-2xs">
        <div class="mx-auto max-w-7xl space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <div>
                <h1 class="text-lg font-bold tracking-tight text-stone-950">{props.title}</h1>
                <Show when={props.subtitle}>
                  {(text) => <p class="text-xs text-stone-500">{text()}</p>}
                </Show>
              </div>
              <nav
                class="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100/70 p-0.5"
                aria-label="Secciones de finanzas"
              >
                <For each={FINANCE_SUB_NAV_LINKS}>
                  {(link) => {
                    const active = () =>
                      location.pathname === link.href || location.pathname.endsWith(link.href);
                    return (
                      <A
                        href={props.periodState.buildFinanceHref(link.href)}
                        aria-current={active() ? "page" : undefined}
                        class={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                          active()
                            ? "bg-[#56ab29] text-white shadow-2xs"
                            : "text-stone-600 hover:bg-white/80 hover:text-stone-900"
                        }`}
                      >
                        {link.label}
                      </A>
                    );
                  }}
                </For>
              </nav>
            </div>

            <div class="flex flex-wrap items-center gap-2">{props.headerActions}</div>
          </div>

          <Show when={props.showQuarterSelector !== false}>
            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2">
              <QuarterSelectorBar
                options={props.periodState.quarterOptions}
                selectedIds={props.periodState.selectedIds()}
                onToggleQuarter={props.periodState.handleToggleQuarter}
                onSelectSingle={props.periodState.handleSelectSingle}
              />
              <span class="text-xs font-medium text-stone-500">
                <Show when={props.periodState.selectedIds().length > 1}>
                  <span class="mr-1.5 rounded-md bg-stone-100 px-1.5 py-0.5 font-semibold text-stone-700">
                    {props.periodState.selectedIds().length} trimestres
                  </span>
                </Show>
                {props.periodState.period().periodLabel}
              </span>
            </div>
          </Show>
        </div>
      </div>

      <div
        class={
          props.fitViewport
            ? "flex min-h-0 flex-1 flex-col p-4 lg:overflow-hidden"
            : "p-5"
        }
      >
        <div
          class={
            props.fitViewport
              ? "mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-3"
              : "mx-auto max-w-7xl space-y-4"
          }
        >
          {props.children}
        </div>
      </div>
    </div>
  );
}
