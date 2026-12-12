import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBbvaEntry, BbvaEntryType, BbvaExpenseCategory } from "@in-and-out/domain";
import { useNavigate } from "@solidjs/router";
import { createEffect, createSignal } from "solid-js";
import { ExpensesBreakdownTab } from "../../components/trimestres/ExpensesBreakdownTab";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";

export interface FinanceExpensesBreakdownPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function FinanceExpensesBreakdownPage(props: FinanceExpensesBreakdownPageProps) {
  const periodState = useFinancePeriod();
  const navigate = useNavigate();

  const [entries, setEntries] = createSignal<AdminBbvaEntry[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(() => {
    const { fromMs, toMs } = periodState.period();
    let cancelled = false;
    setLoading(true);
    setError(null);

    void props.adminClient.finance.bbvaList
      .query({ fromMs, toMs })
      .then((res) => {
        if (!cancelled) setEntries(res.items);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "No se pudieron cargar los gastos del periodo.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  });

  const handleSelectCategory = (category: BbvaExpenseCategory) => {
    const extraTypes: BbvaEntryType[] = [
      "credit-card-payment",
      "direct-bank-payment",
      "wire-payment",
      "generic-payment",
    ];
    if (category === "personal") extraTypes.push("salary-payment", "social-security-payment");
    if (category === "impuestos") extraTypes.push("tax-payment");

    navigate(
      periodState.buildFinanceHref("/finanzas/bbva", {
        view: "gastos",
        cat: category,
        types: Array.from(new Set(extraTypes)).join(","),
      }),
    );
  };

  return (
    <FinanceShell
      title="Dónde va el dinero"
      subtitle="Distribución de gastos BBVA por categoría y principales proveedores"
      apiBaseUrl={props.apiBaseUrl}
      getBearerToken={props.getBearerToken}
      periodState={periodState}
    >
      {error() && (
        <p
          role="alert"
          class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error()}
        </p>
      )}
      <section class="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <ExpensesBreakdownTab
          entries={entries()}
          loading={loading()}
          onSelectCategory={handleSelectCategory}
        />
      </section>
    </FinanceShell>
  );
}
