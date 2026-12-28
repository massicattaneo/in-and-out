import {
  centsToEur,
  eurToCents,
  sumCurrency,
  type AdminBbvaEntry,
  type BbvaExpenseCategory,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { EXPENSE_CATEGORY_META, formatEuro } from "./quarterUtils";

export interface ExpensesBreakdownTabProps {
  entries: readonly AdminBbvaEntry[];
  loading: boolean;
  onSelectCategory?: (category: BbvaExpenseCategory) => void;
}

interface CategorySummaryRow {
  category: BbvaExpenseCategory;
  totalEur: number;
  pct: number;
  count: number;
}

interface SupplierSummaryRow {
  key: string;
  name: string;
  category: BbvaExpenseCategory;
  totalEur: number;
  pct: number;
  count: number;
}

function computeClassifiedStats(entries: readonly AdminBbvaEntry[]) {
  const total = entries.length;
  const unclassified = entries.filter(
    (i) => i.expenseCategory === "otros" && i.expenseCategorySource === "default",
  ).length;
  const classified = total - unclassified;
  const pct = total > 0 ? Math.round((classified / total) * 100) : 100;
  return { total, classified, unclassified, pct };
}

function aggregateCategoryRows(
  entries: readonly AdminBbvaEntry[],
  totalOutflowEur: number,
): CategorySummaryRow[] {
  const map = new Map<BbvaExpenseCategory, { totalCents: number; count: number }>();
  for (const item of entries) {
    const existing = map.get(item.expenseCategory) ?? { totalCents: 0, count: 0 };
    existing.totalCents += eurToCents(Math.abs(item.amount));
    existing.count += 1;
    map.set(item.expenseCategory, existing);
  }

  return Array.from(map.entries())
    .map(([category, bucket]) => {
      const totalEur = centsToEur(bucket.totalCents);
      return {
        category,
        totalEur,
        pct: totalOutflowEur > 0 ? Math.round((totalEur / totalOutflowEur) * 1000) / 10 : 0,
        count: bucket.count,
      };
    })
    .sort((a, b) => b.totalEur - a.totalEur);
}

function aggregateTopSuppliers(
  entries: readonly AdminBbvaEntry[],
  totalOutflowEur: number,
): SupplierSummaryRow[] {
  const map = new Map<
    string,
    { name: string; category: BbvaExpenseCategory; totalCents: number; count: number }
  >();
  for (const item of entries) {
    const displayName = item.supplierName.trim() || item.description.slice(0, 40);
    const key = displayName.toLowerCase();
    const existing = map.get(key) ?? {
      name: displayName,
      category: item.expenseCategory,
      totalCents: 0,
      count: 0,
    };
    existing.totalCents += eurToCents(Math.abs(item.amount));
    existing.count += 1;
    map.set(key, existing);
  }

  return Array.from(map.entries())
    .map(([key, bucket]) => {
      const totalEur = centsToEur(bucket.totalCents);
      return {
        key,
        name: bucket.name,
        category: bucket.category,
        totalEur,
        pct: totalOutflowEur > 0 ? Math.round((totalEur / totalOutflowEur) * 1000) / 10 : 0,
        count: bucket.count,
      };
    })
    .sort((a, b) => b.totalEur - a.totalEur)
    .slice(0, 12);
}

function ExpensesCategoryList(props: {
  rows: readonly CategorySummaryRow[];
  onSelectCategory?: (category: BbvaExpenseCategory) => void;
}) {
  return (
    <div class="space-y-2 rounded-xl border border-stone-200 bg-white p-3.5">
      <h3 class="text-xs font-semibold text-stone-900">Por tipo de gasto</h3>
      <div class="space-y-2">
        <For each={props.rows}>
          {(row) => {
            const meta = () => EXPENSE_CATEGORY_META[row.category];
            return (
              <button
                type="button"
                disabled={!props.onSelectCategory}
                onClick={() => props.onSelectCategory?.(row.category)}
                class={`group block w-full rounded-lg p-1.5 text-left transition ${
                  props.onSelectCategory ? "cursor-pointer hover:bg-stone-50" : "cursor-default"
                }`}
              >
                <div class="flex items-center justify-between gap-2 text-xs">
                  <div class="flex min-w-0 items-center gap-1.5">
                    <span
                      class={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta().badgeClass}`}
                    >
                      {meta().shortLabel}
                    </span>
                    <span class="truncate text-[11px] text-stone-500">
                      {row.count} {row.count === 1 ? "mov." : "movs."}
                    </span>
                  </div>
                  <div class="shrink-0 text-right tabular-nums">
                    <span class="font-semibold text-stone-900">{formatEuro(row.totalEur)}</span>
                    <span class="ml-1.5 text-[11px] text-stone-500">{row.pct}%</span>
                  </div>
                </div>
                <div class="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                  <div
                    class={`h-full rounded-full transition-all ${meta().barClass}`}
                    style={{ width: `${Math.max(2, Math.min(100, row.pct))}%` }}
                  />
                </div>
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

function ExpensesTopSuppliersList(props: {
  suppliers: readonly SupplierSummaryRow[];
  onSelectCategory?: (category: BbvaExpenseCategory) => void;
}) {
  return (
    <div class="space-y-2 rounded-xl border border-stone-200 bg-white p-3.5">
      <h3 class="text-xs font-semibold text-stone-900">Principales proveedores / destinos</h3>
      <div class="divide-y divide-stone-100">
        <For each={props.suppliers}>
          {(sup) => {
            const meta = () => EXPENSE_CATEGORY_META[sup.category];
            return (
              <button
                type="button"
                disabled={!props.onSelectCategory}
                onClick={() => props.onSelectCategory?.(sup.category)}
                class={`flex w-full items-center justify-between gap-2 py-2 text-left text-xs transition ${
                  props.onSelectCategory ? "cursor-pointer hover:bg-stone-50" : "cursor-default"
                }`}
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate font-medium text-stone-800">{sup.name}</p>
                  <div class="mt-0.5 flex items-center gap-1.5">
                    <span
                      class={`rounded border px-1 py-0.5 text-[9px] font-medium ${meta().badgeClass}`}
                    >
                      {meta().shortLabel}
                    </span>
                    <span class="text-[10px] text-stone-400">
                      {sup.count} {sup.count === 1 ? "pago" : "pagos"}
                    </span>
                  </div>
                </div>
                <div class="shrink-0 text-right tabular-nums">
                  <p class="font-semibold text-stone-900">{formatEuro(sup.totalEur)}</p>
                  <p class="text-[10px] text-stone-400">{sup.pct}%</p>
                </div>
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

export function ExpensesBreakdownTab(props: ExpensesBreakdownTabProps) {
  const [includePayrollAndTaxes, setIncludePayrollAndTaxes] = createSignal(true);

  const negativeEntries = createMemo(() =>
    props.entries.filter((item) => {
      if (item.amount >= 0) return false;
      if (
        !includePayrollAndTaxes() &&
        (item.expenseCategory === "personal" || item.expenseCategory === "impuestos")
      ) {
        return false;
      }
      return true;
    }),
  );

  const totalOutflowEur = createMemo(() =>
    sumCurrency(negativeEntries().map((item) => Math.abs(item.amount))),
  );

  const classifiedStats = createMemo(() => computeClassifiedStats(negativeEntries()));
  const categoryRows = createMemo(() =>
    aggregateCategoryRows(negativeEntries(), totalOutflowEur()),
  );
  const topSuppliers = createMemo(() =>
    aggregateTopSuppliers(negativeEntries(), totalOutflowEur()),
  );

  return (
    <div class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-stone-900">Dónde va el dinero</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Distribución de gastos BBVA por categoría y principales proveedores.
          </p>
        </div>
      </div>

      <label class="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs font-medium text-stone-700">
        <input
          type="checkbox"
          checked={includePayrollAndTaxes()}
          onChange={(e) => setIncludePayrollAndTaxes(e.currentTarget.checked)}
          class="h-4 w-4 rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
        <span>Incluir personal, Seguridad Social e impuestos</span>
      </label>

      <Show
        when={!props.loading}
        fallback={
          <div class="py-10 text-center text-xs text-stone-400">Calculando distribución...</div>
        }
      >
        <Show
          when={negativeEntries().length > 0}
          fallback={
            <div class="py-10 text-center text-xs text-stone-400">
              No hay salidas BBVA en este periodo.
            </div>
          }
        >
          {/* KPI Summary */}
          <div class="grid grid-cols-2 gap-2">
            <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
              <p class="text-[11px] font-medium text-stone-500">Total salidas</p>
              <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
                {formatEuro(totalOutflowEur())}
              </p>
            </div>
            <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
              <p class="text-[11px] font-medium text-stone-500">Clasificados</p>
              <p class="mt-0.5 text-base font-bold text-[#3d7c1c] tabular-nums">
                {classifiedStats().pct}%
                <span class="ml-1.5 text-[11px] font-normal text-stone-500">
                  ({classifiedStats().unclassified} sin clasificar)
                </span>
              </p>
            </div>
          </div>

          <ExpensesCategoryList
            rows={categoryRows()}
            onSelectCategory={props.onSelectCategory}
          />

          <ExpensesTopSuppliersList
            suppliers={topSuppliers()}
            onSelectCategory={props.onSelectCategory}
          />
        </Show>
      </Show>
    </div>
  );
}
