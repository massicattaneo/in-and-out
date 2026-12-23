import { CAREERS_ROLE_IDS } from "@in-and-out/domain/careers";
import { For } from "solid-js";
import { COPY, useLocale } from "../i18n";

const CAREERS_PERKS = [
  { title: COPY.careers.perk1Title, body: COPY.careers.perk1Body },
  { title: COPY.careers.perk2Title, body: COPY.careers.perk2Body },
  { title: COPY.careers.perk3Title, body: COPY.careers.perk3Body },
] as const;

const DISPLAYED_CAREER_PROFILES = CAREERS_ROLE_IDS.filter((id) => id !== "other");

export function CareersCultureAside() {
  const { t } = useLocale();

  return (
    <div class="space-y-3 sm:space-y-6 lg:col-span-5">
      <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-7">
        <h2 class="font-display text-lg font-bold tracking-tight text-[#111111] uppercase">
          {t(COPY.careers.whyHeading)}
        </h2>
        <div class="mt-4 space-y-4">
          <For each={CAREERS_PERKS}>
            {(perk, idx) => (
              <div class="flex gap-3.5">
                <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#d3edc4] text-xs font-bold text-[#36671b] tabular-nums">
                  {idx() + 1}
                </span>
                <div>
                  <h3 class="text-sm font-semibold text-[#111111]">{t(perk.title)}</h3>
                  <p class="mt-0.5 text-xs leading-relaxed text-[#7d7d7d]">{t(perk.body)}</p>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>

      <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-7">
        <h2 class="font-display text-lg font-bold tracking-tight text-[#111111] uppercase">
          {t(COPY.careers.profilesHeading)}
        </h2>
        <ul class="mt-4 space-y-2.5 text-sm text-[#111111]">
          <For each={DISPLAYED_CAREER_PROFILES}>
            {(id) => (
              <li class="flex items-center gap-2.5">
                <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-[#56ab29]" />
                <span class="text-xs font-medium text-stone-700 md:text-sm">
                  {t(COPY.careers.roles[id])}
                </span>
              </li>
            )}
          </For>
        </ul>
      </div>
    </div>
  );
}
