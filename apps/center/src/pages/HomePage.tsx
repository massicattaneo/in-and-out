import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopUser } from "@in-and-out/domain";
import { Show } from "solid-js";
import { AtRiskClientsCard } from "./home/AtRiskClientsCard";
import { CentersDirectoryCard } from "./home/CentersDirectoryCard";
import { createHomeDashboardState } from "./home/createHomeDashboardState";

export interface HomePageProps {
  desktopClient: DesktopApiClient;
  user: DesktopUser | null;
}

export function HomePage(props: HomePageProps) {
  const state = createHomeDashboardState(props);

  return (
    <section aria-label="Inicio" class="h-full w-full overflow-y-auto p-4 md:p-5">
      <div class="mx-auto flex max-w-7xl flex-col gap-4">
        <CentersDirectoryCard
          centers={state.centers()}
          loading={state.loadingCenters()}
          error={state.centersError()}
          todayDateStr={state.todayDateStr()}
        />

        <Show when={!state.isWorker()}>
          <AtRiskClientsCard
            clients={state.atRiskClients()}
            counts={state.atRiskCounts()}
            selectedRange={state.atRiskRange()}
            onSelectRange={(range) => void state.selectAtRiskRange(range)}
            loading={state.loadingAtRisk()}
            error={state.atRiskError()}
            showCenterBadge={state.showCenterBadgeOnAtRisk()}
          />
        </Show>
      </div>
    </section>
  );
}
