import type { PublicCenter } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { For, Show } from "solid-js";
import {
  getCenterClosureOnDate,
  getCenterDisplayName,
  getCenterImage,
  getCenterMapsUrl,
  getCenterScheduleRows,
  getCenterTodayHours,
  isCenterOpenToday,
} from "../centerHelpers";
import { COPY, useLocale } from "../i18n";
import type { SeoFaqItem } from "../localSeoJsonLd";
import { PageHeroBanner } from "../PageHeroBanner";
import {
  getCategoryHref,
  getCenterDetailHref,
  getLocaleBasePath,
  getTreatmentsBasePath,
  type TreatmentTypeTab,
} from "../treatmentHelpers";
import type { CenterSeoProfile } from "./centerSeoContent";

export function CenterDetailHero(props: { center: PublicCenter; profile: CenterSeoProfile }) {
  const { locale, t } = useLocale();
  const displayName = () => getCenterDisplayName(props.center);
  const todayHours = () => getCenterTodayHours(props.center, locale());
  const openToday = () => isCenterOpenToday(props.center);
  const todayClosure = () => getCenterClosureOnDate(props.center);

  const statusLabel = (hours: string) => {
    if (openToday() === false) {
      const desc = todayClosure()?.description;
      return desc ? `${t(COPY.centers.closedToday)} · ${desc}` : t(COPY.centers.closedToday);
    }
    return `${t(COPY.nav.openNow)} · ${hours}`;
  };

  return (
    <PageHeroBanner seasonalHost class="py-12 md:py-14">
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex flex-wrap items-center gap-2 text-xs text-[#3b5233]"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <a
            href={`${getLocaleBasePath(locale())}#centers`}
            class="transition-colors hover:text-[#142010]"
          >
            {t(COPY.footer.centersTitle)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">In&amp;Out {displayName()}</span>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
              {props.profile.zoneLabel[locale()]}
            </p>
            <h1 class="font-display mt-2 text-3xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
              {locale() === "en"
                ? `In&Out ${displayName()} · Beauty Salon in Málaga`
                : `In&Out ${displayName()} · Centro de Belleza en Málaga`}
            </h1>
            <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#283823] md:text-base">
              {props.center.address}
            </p>
          </div>

          <Show when={todayHours()}>
            {(hours) => (
              <span
                class={`inline-flex shrink-0 items-center gap-2 self-start rounded-full px-4 py-2 text-xs font-semibold uppercase md:self-auto ${
                  openToday() === false
                    ? "bg-stone-800/90 text-stone-200"
                    : "bg-[#56ab29] text-white"
                }`}
              >
                <span
                  class={`h-2 w-2 rounded-full ${
                    openToday() === false ? "bg-stone-400" : "bg-[#d3ff00]"
                  }`}
                />
                {statusLabel(hours())}
              </span>
            )}
          </Show>
        </div>
      </div>
    </PageHeroBanner>
  );
}

export function CenterInfoAndHoursCard(props: {
  center: PublicCenter;
  profile: CenterSeoProfile;
  onBook: () => void;
}) {
  const { locale, t } = useLocale();
  const displayName = () => getCenterDisplayName(props.center);
  const scheduleRows = () => getCenterScheduleRows(props.center);

  return (
    <article class="grid grid-cols-1 overflow-hidden rounded-3xl border border-black/8 bg-white shadow-xs lg:grid-cols-12">
      <div class="relative aspect-video overflow-hidden lg:col-span-5 lg:aspect-auto lg:min-h-80">
        <picture class="block h-full w-full">
          <source
            srcset={getCenterImage(props.center.id).replace(/\.jpg$/i, ".webp")}
            type="image/webp"
          />
          <img
            src={getCenterImage(props.center.id)}
            alt={`In&Out Belleza ${displayName()} Málaga`}
            width="1344"
            height="756"
            class="h-full w-full object-cover"
          />
        </picture>
      </div>

      <div class="flex flex-col justify-between p-6 md:p-10 lg:col-span-7">
        <div>
          <p class="text-sm leading-relaxed text-[#555555] md:text-base">
            {props.profile.introParagraph[locale()]}
          </p>
          <p class="mt-3 text-xs leading-relaxed text-[#666666] md:text-sm">
            {props.profile.accessNote[locale()]}
          </p>

          <div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <h2 class="text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                {t(COPY.centers.phone)}
              </h2>
              <p class="mt-2 text-base font-semibold text-[#111111] tabular-nums">
                <a
                  href={`tel:+34${props.center.phone.replace(/\s+/g, "")}`}
                  class="hover:text-[#36671b]"
                >
                  (+34) {props.center.phone}
                </a>
              </p>
              <Show when={props.center.mobile}>
                <p class="mt-1 text-xs text-[#7d7d7d]">
                  {t(COPY.centers.mobile)}: (+34) {props.center.mobile}
                </p>
              </Show>

              <Show when={props.center.rooms.length > 0}>
                <h2 class="mt-5 text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                  {t(COPY.centers.roomsTitle)}
                </h2>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  <For each={props.center.rooms}>
                    {(room) => (
                      <span class="rounded-full bg-[#eeeeee] px-2.5 py-1 text-xs font-medium text-[#111111]">
                        {room}
                      </span>
                    )}
                  </For>
                </div>
              </Show>
            </div>

            <Show when={scheduleRows().length > 0}>
              <div>
                <h2 class="text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                  {t(COPY.centers.scheduleTitle)}
                </h2>
                <ul class="mt-2 space-y-1.5 text-xs">
                  <For each={scheduleRows()}>
                    {(row) => (
                      <li class="flex items-center justify-between gap-4 border-b border-stone-100 pb-1">
                        <span class="text-[#7d7d7d]">{t(row.day)}</span>
                        <span class="font-semibold text-[#111111] tabular-nums">
                          {t(row.hours)}
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
              </div>
            </Show>
          </div>
        </div>

        <div class="mt-8 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-6">
          <Button variant="brand" onClick={() => props.onBook()}>
            {t(COPY.centers.bookHere)}
          </Button>
          <a
            href={getCenterMapsUrl(props.center)}
            target="_blank"
            rel="noreferrer"
            class="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#111111]/20 px-5 py-2.5 text-sm font-medium text-[#111111] transition-colors hover:bg-[#eeeeee]"
          >
            {t(COPY.centers.directions)} ↗
          </a>
        </div>
      </div>
    </article>
  );
}

export function CenterTreatmentsShowcase(props: {
  centerName: string;
  categories: TreatmentTypeTab[];
}) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.categories.length > 0}>
      <section class="mt-12 rounded-3xl border border-black/8 bg-white p-6 shadow-2xs md:p-10">
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {locale() === "en" ? "Treatment Menu" : "Carta de tratamientos"}
            </p>
            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
              {locale() === "en"
                ? `Popular treatments at In&Out ${props.centerName} Málaga`
                : `Tratamientos destacados en In&Out ${props.centerName} Málaga`}
            </h2>
          </div>
          <a
            href={getTreatmentsBasePath(locale())}
            class="text-xs font-semibold text-[#36671b] hover:text-[#111111]"
          >
            {t(COPY.categories.backToMenu)} →
          </a>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <For each={props.categories}>
            {(cat) => (
              <a
                href={getCategoryHref(cat, locale())}
                class="flex items-center justify-between gap-3 rounded-2xl border border-black/8 bg-[#f7f7f6] px-4 py-3.5 transition-colors hover:border-[#56ab29] hover:bg-[#edf7e6]"
              >
                <div>
                  <div class="text-sm font-bold text-[#111111]">{cat.displayType}</div>
                  <div class="text-xs text-[#666666]">
                    {cat.count} {t(COPY.categories.treatmentsCount)} · Málaga
                  </div>
                </div>
                <span aria-hidden="true" class="text-sm font-semibold text-[#36671b]">
                  →
                </span>
              </a>
            )}
          </For>
        </div>
      </section>
    </Show>
  );
}

export function CenterFaqAndSiblingsSection(props: {
  faqs: SeoFaqItem[];
  otherCenters: PublicCenter[];
}) {
  const { locale } = useLocale();

  return (
    <div class="mt-12 space-y-8">
      <Show when={props.faqs.length > 0}>
        <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-2xs md:p-10">
          <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
            {locale() === "en" ? "Frequently asked questions" : "Preguntas frecuentes"}
          </h2>
          <div class="mt-5 divide-y divide-stone-200">
            <For each={props.faqs}>
              {(faq) => (
                <details class="group py-4 first:pt-0 last:pb-0">
                  <summary class="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] md:text-base">
                    <span>{faq.question}</span>
                    <span
                      aria-hidden="true"
                      class="shrink-0 text-lg leading-none text-[#56ab29] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p class="mt-3 pr-6 text-sm leading-relaxed text-[#555555]">{faq.answer}</p>
                </details>
              )}
            </For>
          </div>
        </section>
      </Show>

      <Show when={props.otherCenters.length > 0}>
        <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-2xs md:p-10">
          <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
            {locale() === "en" ? "Our other studios in Málaga" : "Nuestros otros centros en Málaga"}
          </h2>
          <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <For each={props.otherCenters}>
              {(studio) => (
                <a
                  href={getCenterDetailHref(studio.id, locale())}
                  class="flex items-center justify-between gap-4 rounded-2xl border border-black/8 bg-[#f7f7f6] p-4 transition-colors hover:border-[#56ab29] hover:bg-[#edf7e6]"
                >
                  <div>
                    <div class="font-display text-base font-bold text-[#111111] uppercase">
                      In&amp;Out {getCenterDisplayName(studio)}
                    </div>
                    <div class="mt-1 text-xs text-[#666666]">{studio.address}</div>
                  </div>
                  <span aria-hidden="true" class="text-sm font-semibold text-[#36671b]">
                    →
                  </span>
                </a>
              )}
            </For>
          </div>
        </section>
      </Show>
    </div>
  );
}
