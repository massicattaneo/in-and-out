import { For, Show, Suspense } from "solid-js";
import { getBeautyPartiesBasePath } from "../beautyPartyHelpers";
import {
  getCenterDisplayName,
  getCenterSectionHref,
  getCenterTodayHours,
  isCenterOpenToday,
} from "../centerHelpers";
import { useCenters } from "../centersStore";
import { COPY, useLocale } from "../i18n";
import {
  getBonusesBasePath,
  getCommentsBasePath,
  getGiftBasePath,
  getLocaleBasePath,
} from "../treatmentHelpers";

export interface MobileMoreSheetProps {
  onClose: () => void;
}

export function MobileMoreSheet(props: MobileMoreSheetProps) {
  const { locale, t } = useLocale();
  const { centers, selectCenter } = useCenters();

  return (
    <div class="animate-fade-up mx-3 mb-2 rounded-2xl border border-white/15 bg-[#111111]/96 p-3 text-[#eeeeee] shadow-2xl backdrop-blur-md">
      <div class="grid grid-cols-2 gap-2">
        <a
          href={`${getLocaleBasePath(locale())}#promotions`}
          onClick={() => props.onClose()}
          class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <span>{t(COPY.nav.promos)}</span>
          <span class="rounded-full bg-[#d3ff00] px-1.5 py-0.5 text-[10px] font-bold text-[#111111]">
            %
          </span>
        </a>
        <a
          href={getGiftBasePath(locale())}
          onClick={() => props.onClose()}
          class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <span>{t(COPY.nav.gift)}</span>
          <span class="text-[#feaeff]">→</span>
        </a>
        <a
          href={getBonusesBasePath(locale())}
          onClick={() => props.onClose()}
          class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <span>{t(COPY.nav.bonuses)}</span>
          <span class="text-[#d3ff00]">→</span>
        </a>
        <a
          href={getBeautyPartiesBasePath(locale())}
          onClick={() => props.onClose()}
          class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <span>Beauty Parties</span>
          <span class="text-stone-400">→</span>
        </a>
        <a
          href={getCommentsBasePath(locale())}
          onClick={() => props.onClose()}
          class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <span>{t(COPY.nav.comments)}</span>
          <span class="text-[#d3ff00]">★</span>
        </a>
        <a
          href={`${getLocaleBasePath(locale())}#centers`}
          onClick={() => props.onClose()}
          class="flex items-center justify-between rounded-xl bg-white/8 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <span class="flex items-center gap-1.5">
            <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
            <span>{t(COPY.nav.centers)}</span>
          </span>
          <Suspense>
            <span class="text-stone-400">{centers().length}</span>
          </Suspense>
        </a>
      </div>

      <Suspense>
        <Show when={centers().length > 0}>
          <div class="mt-2.5 space-y-1 border-t border-white/10 pt-2.5">
            <For each={centers()}>
              {(center) => (
                <a
                  href={getCenterSectionHref(center.id, locale())}
                  onClick={() => {
                    selectCenter(center.id, { syncUrl: true });
                    props.onClose();
                  }}
                  class="flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px] text-stone-300 hover:bg-white/8"
                >
                  <span class="font-medium text-white">{getCenterDisplayName(center)}</span>
                  <span
                    class={`tabular-nums ${
                      isCenterOpenToday(center) === false ? "text-stone-400" : "text-[#d3edc4]"
                    }`}
                  >
                    {getCenterTodayHours(center, locale()) ?? center.phone}
                  </span>
                </a>
              )}
            </For>
          </div>
        </Show>
      </Suspense>
    </div>
  );
}
