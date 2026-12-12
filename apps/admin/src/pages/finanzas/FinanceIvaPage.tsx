import type { AdminApiClient } from "@in-and-out/api-client";
import { createSignal } from "solid-js";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { QuarterBillsTab } from "../../components/trimestres/QuarterBillsTab";

export interface FinanceIvaPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function FinanceIvaPage(props: FinanceIvaPageProps) {
  const periodState = useFinancePeriod();
  const [refreshNonce, setRefreshNonce] = createSignal(0);

  return (
    <FinanceShell
      title="Facturas e IVA (Modelo 303)"
      subtitle="Liquidación trimestral de IVA repercutido y soportado, retenciones IRPF y emisión de facturas"
      apiBaseUrl={props.apiBaseUrl}
      getBearerToken={props.getBearerToken}
      periodState={periodState}
    >
      <section class="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <QuarterBillsTab
          adminClient={props.adminClient}
          apiBaseUrl={props.apiBaseUrl}
          getBearerToken={props.getBearerToken}
          fromMs={periodState.period().fromMs}
          toMs={periodState.period().toMs}
          quarterKey={periodState.activeQuarterKey()}
          periodLabel={periodState.period().periodLabel}
          canEmit={periodState.selectedIds().length === 1}
          refreshNonce={refreshNonce()}
          onBillsUpdated={() => setRefreshNonce((n) => n + 1)}
        />
      </section>
    </FinanceShell>
  );
}
