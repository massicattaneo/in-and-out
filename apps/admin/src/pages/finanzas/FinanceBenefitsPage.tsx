import type { AdminApiClient } from "@in-and-out/api-client";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { BenefitsTab } from "../../components/trimestres/BenefitsTab";

export interface FinanceBenefitsPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function FinanceBenefitsPage(props: FinanceBenefitsPageProps) {
  const periodState = useFinancePeriod();

  return (
    <FinanceShell
      title="Beneficios por centro"
      subtitle="Reparto de ingresos online y gastos BBVA por peso de facturación de cada centro"
      apiBaseUrl={props.apiBaseUrl}
      getBearerToken={props.getBearerToken}
      periodState={periodState}
    >
      <section class="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <BenefitsTab
          adminClient={props.adminClient}
          fromMs={periodState.period().fromMs}
          toMs={periodState.period().toMs}
          refreshNonce={0}
        />
      </section>
    </FinanceShell>
  );
}
