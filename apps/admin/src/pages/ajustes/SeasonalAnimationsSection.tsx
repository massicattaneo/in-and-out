import {
  getSeasonalAnimationSchedule,
  SEASONAL_ANIMATION_IDS,
  type SeasonalAnimationId,
  type SeasonalAnimationsSettings,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface SeasonalAnimationsSectionProps {
  seasonalAnimations: SeasonalAnimationsSettings;
  activeCount: number;
  onToggle: (id: SeasonalAnimationId, enabled: boolean) => void;
}

export function SeasonalAnimationsSection(props: SeasonalAnimationsSectionProps) {
  const seasonalSchedule = getSeasonalAnimationSchedule();

  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Animaciones de portada</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Activa o desactiva cada efecto estacional de la homepage. Las fechas móviles se calculan
            automáticamente.
          </p>
        </div>
        <span class="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
          {props.activeCount}/{SEASONAL_ANIMATION_IDS.length} activas
        </span>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <For each={seasonalSchedule}>
          {(entry) => {
            const isEnabled = () => props.seasonalAnimations[entry.id];
            return (
              <label
                for={`settings-seasonal-${entry.id}`}
                class={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                  isEnabled()
                    ? "border-stone-200 bg-stone-50/50 hover:bg-stone-50"
                    : "border-stone-100 bg-stone-50/30 opacity-65 hover:opacity-85"
                }`}
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span aria-hidden="true" class="text-sm leading-none">
                      {entry.emoji}
                    </span>
                    <span class="truncate text-xs font-semibold text-stone-900">{entry.label}</span>
                    <Show when={entry.isActiveNow && isEnabled()}>
                      <span class="rounded-full bg-[#56ab29]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#36671b]">
                        Activa hoy
                      </span>
                    </Show>
                  </div>
                  <div class="mt-0.5 text-[11px] text-stone-500">{entry.windowLabel}</div>
                </div>
                <input
                  id={`settings-seasonal-${entry.id}`}
                  type="checkbox"
                  checked={isEnabled()}
                  onChange={(e) => props.onToggle(entry.id, e.currentTarget.checked)}
                  class="h-4 w-4 shrink-0 rounded border-stone-300 accent-[#56ab29]"
                />
              </label>
            );
          }}
        </For>
      </div>
    </section>
  );
}
