import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBbvaEntry } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { BenefitsTab } from "../../components/trimestres/BenefitsTab";
import { ExpensesBreakdownTab } from "../../components/trimestres/ExpensesBreakdownTab";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";

export interface FinanceSummaryPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function FinanceSummaryPage(props: FinanceSummaryPageProps) {
  const periodState = useFinancePeriod();
  const [entries, setEntries] = createSignal<AdminBbvaEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = createSignal(true);
  const [entriesError, setEntriesError] = createSignal<string | null>(null);
  const [reportYear, setReportYear] = createSignal(new Date().getFullYear());
  const [downloadingReport, setDownloadingReport] = createSignal(false);
  const [reportError, setReportError] = createSignal<string | null>(null);

  const reportYearOptions = createMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 6 }, (_, i) => currentYear - i);
  });

  createEffect(() => {
    const { fromMs, toMs } = periodState.period();
    let cancelled = false;
    setLoadingEntries(true);
    setEntriesError(null);

    void props.adminClient.finance.bbvaList
      .query({ fromMs, toMs })
      .then((res) => {
        if (!cancelled) setEntries(res.items);
      })
      .catch((err) => {
        if (!cancelled) {
          setEntriesError(
            err instanceof Error ? err.message : "No se pudieron cargar los gastos del periodo.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingEntries(false);
      });

    return () => {
      cancelled = true;
    };
  });

  const handleDownloadAnnualReport = async () => {
    if (downloadingReport()) return;
    setDownloadingReport(true);
    setReportError(null);
    try {
      const year = reportYear();
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/annual-report-pdf`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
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
    <FinanceShell
      title="Resumen"
      subtitle="Beneficios por centro y distribución de gastos"
      periodState={periodState}
      headerActions={
        <div class="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1">
          <select
            aria-label="Año del informe anual"
            value={reportYear()}
            onChange={(e) => setReportYear(Number(e.currentTarget.value))}
            class="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-stone-800 focus:outline-none"
          >
            <For each={reportYearOptions()}>{(yr) => <option value={yr}>{yr}</option>}</For>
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
      }
    >
      <Show when={reportError() || entriesError()}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-6">
          <h2 class="mb-3 text-sm font-bold text-stone-900">Beneficios por centro</h2>
          <BenefitsTab
            adminClient={props.adminClient}
            fromMs={periodState.period().fromMs}
            toMs={periodState.period().toMs}
            refreshNonce={0}
          />
        </section>

        <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs lg:col-span-6">
          <ExpensesBreakdownTab entries={entries()} loading={loadingEntries()} />
        </section>
      </div>
    </FinanceShell>
  );
}
