import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminDashboardOverviewResponse, DesktopUser } from "@in-and-out/domain";
import { createSignal, For, onMount, Show } from "solid-js";
import { ActionCenterSection, type HolidayDecisionRequest } from "./home/ActionCenterSection";
import { BusinessMomentumSection } from "./home/BusinessMomentumSection";
import { HomeHeaderBar } from "./home/HomeHeaderBar";
import { TodayPulseSection } from "./home/TodayPulseSection";
import { TreasuryLiabilitiesSection } from "./home/TreasuryLiabilitiesSection";

export interface HomePageProps {
  user: DesktopUser | null;
  adminClient: AdminApiClient;
}

export function HomePage(props: HomePageProps) {
  const [overview, setOverview] = createSignal<AdminDashboardOverviewResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [busyHolidayId, setBusyHolidayId] = createSignal<string | null>(null);
  const [actionNotice, setActionNotice] = createSignal<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await props.adminClient.dashboard.overview.query();
      setOverview(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el resumen ejecutivo.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadOverview();
  });

  const handleHolidayDecision = async ({ id, workerName, status }: HolidayDecisionRequest) => {
    setBusyHolidayId(id);
    setActionNotice(null);
    try {
      await props.adminClient.closures.updateStatus.mutate({ id, status });
      setActionNotice(
        status === "accepted"
          ? `Vacaciones de ${workerName} aprobadas.`
          : `Vacaciones de ${workerName} rechazadas.`,
      );
      await loadOverview();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar la solicitud de vacaciones.",
      );
    } finally {
      setBusyHolidayId(null);
    }
  };

  return (
    <section aria-label="Inicio" class="h-full w-full overflow-y-auto bg-stone-50/60 p-6">
      <div class="mx-auto max-w-7xl space-y-6">
        <HomeHeaderBar
          user={props.user}
          todayDate={overview()?.todayDate ?? null}
          loading={loading()}
          onRefresh={() => void loadOverview()}
        />

        <Show when={error()}>
          {(message) => (
            <div
              role="alert"
              class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {message()}
            </div>
          )}
        </Show>

        <Show when={actionNotice()}>
          {(message) => (
            <div
              role="status"
              class="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {message()}
            </div>
          )}
        </Show>

        <Show when={loading() && !overview()}>
          <div class="grid gap-4 md:grid-cols-3">
            <For each={[1, 2, 3, 4, 5, 6]}>
              {() => (
                <div class="h-44 animate-pulse rounded-2xl border border-stone-200 bg-white p-5" />
              )}
            </For>
          </div>
        </Show>

        <Show when={overview()}>
          {(dashboard) => (
            <div class="space-y-6">
              <ActionCenterSection
                alerts={dashboard().alerts}
                pendingHolidays={dashboard().pendingHolidays}
                busyHolidayId={busyHolidayId()}
                onHolidayDecision={(request) => void handleHolidayDecision(request)}
              />
              <TodayPulseSection
                today={dashboard().today}
                upcomingAbsences={dashboard().upcomingAbsences}
              />
              <TreasuryLiabilitiesSection
                cashDrawers={dashboard().cashDrawers}
                quarterlyVat={dashboard().quarterlyVat}
                liabilities={dashboard().liabilities}
              />
              <BusinessMomentumSection comparisons={dashboard().comparisons} />
            </div>
          )}
        </Show>
      </div>
    </section>
  );
}
