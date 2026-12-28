import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopUser } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { Show } from "solid-js";
import { formatLongSpanishDate } from "./cashDateUtils";
import { AtRiskClientsCard } from "./home/AtRiskClientsCard";
import { CentersDirectoryCard } from "./home/CentersDirectoryCard";
import { createHomeDashboardState } from "./home/createHomeDashboardState";

export interface HomePageProps {
  desktopClient: DesktopApiClient;
  user: DesktopUser | null;
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function HomeGreetingBar(props: {
  userName?: string;
  todayDateStr: string;
  isWorker: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/80 bg-white px-4 py-3 shadow-xs">
      <div>
        <h1 class="text-base font-semibold tracking-tight text-stone-900">
          Hola{props.userName ? `, ${props.userName}` : ""}
        </h1>
        <p class="text-xs text-stone-500">
          {capitalizeFirst(formatLongSpanishDate(props.todayDateStr))}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Show when={props.isWorker}>
          <A
            href="/citas"
            class="rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322]"
          >
            Ver citas
          </A>
          <A
            href="/clientes"
            class="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
          >
            Clientes
          </A>
        </Show>
        <button
          type="button"
          disabled={props.isRefreshing}
          onClick={() => props.onRefresh()}
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.isRefreshing ? "Actualizando..." : "Actualizar"}
        </button>
      </div>
    </div>
  );
}

export function HomePage(props: HomePageProps) {
  const state = createHomeDashboardState(props);

  return (
    <section aria-label="Inicio" class="h-full w-full overflow-y-auto p-4 md:p-5">
      <div class="mx-auto flex max-w-7xl flex-col gap-4">
        <HomeGreetingBar
          userName={props.user?.name}
          todayDateStr={state.todayDateStr()}
          isWorker={state.isWorker()}
          isRefreshing={state.isRefreshing()}
          onRefresh={() => void state.loadDashboard()}
        />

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
