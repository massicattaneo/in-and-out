import {
  calculateDesktopTreatmentsTotal,
  formatEur,
  type DesktopBookingsDayResponse,
} from "@in-and-out/domain";
import { For } from "solid-js";

export interface AppointmentTreatmentsFinderProps {
  query: string;
  treatments: DesktopBookingsDayResponse["treatments"];
  daySchedule: DesktopBookingsDayResponse;
  onQueryChange: (value: string) => void;
  onAddTreatment: (treatmentId: string) => void;
}

export function AppointmentTreatmentsFinder(props: AppointmentTreatmentsFinderProps) {
  return (
    <section
      aria-label="Buscador de tratamientos"
      class="flex min-h-0 w-full shrink-0 flex-col rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs lg:w-[300px]"
    >
      <input
        type="text"
        aria-label="Tratamientos"
        placeholder="Tratamientos ..."
        value={props.query}
        onFocus={(event) => event.currentTarget.select()}
        onInput={(event) => props.onQueryChange(event.currentTarget.value)}
        class="mb-2 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm focus:border-[#56ab29] focus:outline-none"
      />
      <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        <For each={props.treatments}>
          {(treatment) => {
            const priceEur = calculateDesktopTreatmentsTotal({
              treatmentIds: [treatment.id],
              treatments: props.daySchedule.treatments,
              promotions: props.daySchedule.promotions,
              bonusCards: props.daySchedule.bonusCards,
            }).real;

            return (
              <button
                type="button"
                onClick={() => props.onAddTreatment(treatment.id)}
                class="flex w-full cursor-pointer items-center gap-2.5 rounded-lg bg-stone-100 px-2.5 py-2 text-left transition hover:bg-stone-200/80"
              >
                <span class="flex h-7 w-9 shrink-0 items-center justify-center rounded-md bg-[#56ab29] text-sm font-bold text-white">
                  +
                </span>
                <div class="min-w-0 flex-1">
                  <div class="truncate text-xs font-medium text-stone-900">
                    {treatment.type ? `${treatment.type}: ${treatment.title}` : treatment.title}
                  </div>
                  <div class="text-xs text-stone-500 tabular-nums">{formatEur(priceEur)}</div>
                </div>
              </button>
            );
          }}
        </For>
      </div>
    </section>
  );
}
