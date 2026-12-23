import type {
  AdminCalendarWorkerOption,
  AdminSettingsCenterSummary,
  LegacyCenterId,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { CalendarCoverageView } from "../../components/calendario/CalendarCoverageView";
import { CalendarMatrixView } from "../../components/calendario/CalendarMatrixView";
import type { CalendarWeek } from "../../components/calendario/calendarUtils";
import type { ShiftEditorTarget } from "../../components/calendario/ShiftEditorModal";

export interface CalendarWeekWorkspaceProps {
  currentWeek: CalendarWeek | null;
  baseWeek: CalendarWeek | undefined;
  activeWeekIndex: number;
  viewMode: "table" | "coverage";
  highlightDiff: boolean;
  centers: AdminSettingsCenterSummary[];
  visibleCenters: AdminSettingsCenterSummary[];
  selectedCenterTab: string;
  workers: AdminCalendarWorkerOption[];
  workerFilter: string;
  reorderingCenterId: string | null;
  workerCountForCenter: (centerIndex: number) => number;
  onSelectCenterTab: (centerId: string) => void;
  onEditCell: (target: ShiftEditorTarget) => void;
  onOpenAddWorker: (center: AdminSettingsCenterSummary, existingWorkerIndexes: Set<number>) => void;
  onRemoveWorkerFromCenter: (centerIndex: number, workerIndex: number) => void;
  onReorderWorkers: (centerId: LegacyCenterId, workerOrder: string[]) => void;
}

function CalendarCenterTabs(props: {
  centers: AdminSettingsCenterSummary[];
  selectedCenterTab: string;
  workerCountForCenter: (centerIndex: number) => number;
  onSelectCenterTab: (centerId: string) => void;
}) {
  return (
    <Show when={props.centers.length > 1}>
      <div
        role="tablist"
        aria-label="Filtrar por centro"
        class="flex flex-wrap items-center gap-1.5"
      >
        <For each={props.centers}>
          {(center) => {
            const isSelected = () => props.selectedCenterTab === center.id;
            const count = () => props.workerCountForCenter(center.index);
            return (
              <button
                type="button"
                role="tab"
                aria-selected={isSelected()}
                onClick={() => props.onSelectCenterTab(center.id)}
                class={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  isSelected()
                    ? "border-[#56ab29] bg-white text-stone-950 shadow-2xs ring-1 ring-[#56ab29]/30"
                    : "border-stone-200 bg-white/70 text-stone-600 hover:bg-white hover:text-stone-900"
                }`}
              >
                <span
                  class="h-2.5 w-2.5 rounded-full border border-black/10"
                  style={{ "background-color": center.color || "#56ab29" }}
                />
                <span>{center.label}</span>
                <span
                  class={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    isSelected() ? "bg-[#f2f9ee] text-[#36671b]" : "bg-stone-100 text-stone-500"
                  }`}
                >
                  {count()}
                </span>
              </button>
            );
          }}
        </For>

        <button
          type="button"
          role="tab"
          aria-selected={props.selectedCenterTab === "all"}
          onClick={() => props.onSelectCenterTab("all")}
          class={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
            props.selectedCenterTab === "all"
              ? "border-[#111111] bg-[#111111] text-white shadow-2xs"
              : "border-stone-200 bg-white/70 text-stone-600 hover:bg-white hover:text-stone-900"
          }`}
        >
          Todos
        </button>
      </div>
    </Show>
  );
}

export function CalendarWeekWorkspace(props: CalendarWeekWorkspaceProps) {
  return (
    <Show
      when={props.currentWeek}
      fallback={
        <div class="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-xs text-stone-500">
          Este horario no tiene semanas todavía. Pulsa <strong>+ Semana</strong> para añadir la
          primera.
        </div>
      }
    >
      {(week) => (
        <div class="space-y-3">
          <CalendarCenterTabs
            centers={props.centers}
            selectedCenterTab={props.selectedCenterTab}
            workerCountForCenter={props.workerCountForCenter}
            onSelectCenterTab={props.onSelectCenterTab}
          />

          <Show
            when={props.viewMode === "table"}
            fallback={
              <CalendarCoverageView
                week={week()}
                centers={props.visibleCenters}
                workers={props.workers}
                onEditCell={props.onEditCell}
              />
            }
          >
            <CalendarMatrixView
              week={week()}
              baseWeek={props.activeWeekIndex > 0 ? props.baseWeek : undefined}
              highlightDiff={props.highlightDiff && props.activeWeekIndex > 0}
              centers={props.visibleCenters}
              allCenters={props.centers}
              workers={props.workers}
              workerFilter={props.workerFilter}
              onEditCell={props.onEditCell}
              onOpenAddWorker={props.onOpenAddWorker}
              onRemoveWorkerFromCenter={props.onRemoveWorkerFromCenter}
              onReorderWorkers={props.onReorderWorkers}
              reorderingCenterId={props.reorderingCenterId}
            />
          </Show>
        </div>
      )}
    </Show>
  );
}
