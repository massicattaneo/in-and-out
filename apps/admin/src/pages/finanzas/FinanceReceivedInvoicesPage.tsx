import type { AdminApiClient } from "@in-and-out/api-client";
import { createSignal } from "solid-js";
import { FinanceShell, useFinancePeriod } from "../../components/trimestres/FinanceShell";
import { SupplierInvoicesTab } from "../../components/trimestres/SupplierInvoicesTab";

export interface FinanceReceivedInvoicesPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function FinanceReceivedInvoicesPage(props: FinanceReceivedInvoicesPageProps) {
  const periodState = useFinancePeriod();
  const [refreshNonce, setRefreshNonce] = createSignal(0);

  return (
    <FinanceShell
      title="Facturas recibidas"
      subtitle="Sincronización IMAP (facturas@ y info@), revisión de PDFs, vinculación con BBVA y paquete ZIP gestoría"
      apiBaseUrl={props.apiBaseUrl}
      getBearerToken={props.getBearerToken}
      periodState={periodState}
    >
      <section class="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <SupplierInvoicesTab
          adminClient={props.adminClient}
          apiBaseUrl={props.apiBaseUrl}
          getBearerToken={props.getBearerToken}
          fromMs={periodState.period().fromMs}
          toMs={periodState.period().toMs}
          quarterKey={periodState.activeQuarterKey()}
          periodLabel={periodState.period().periodLabel}
          refreshNonce={refreshNonce()}
          fullWidth
          onInvoicesChanged={() => setRefreshNonce((n) => n + 1)}
        />
      </section>
    </FinanceShell>
  );
}
