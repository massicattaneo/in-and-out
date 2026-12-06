import type { PublicBonus } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useBonuses } from "./bonusesStore";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getBonusesBasePath,
  getGiftBasePath,
  getLocaleBasePath,
  getLocalizedBonusDescription,
  getLocalizedBonusTitle,
  getLocalizedBonusTreatmentTitle,
  getLocalizedBonusTreatmentType,
  resolveBonusImage,
} from "./treatmentHelpers";

export interface DesktopBonusesPageProps {
  bonuses?: PublicBonus[];
}

interface BonusCategoryTab {
  key: string;
  label: string;
  count: number;
}

function getBonusCategoryKey(bonus: PublicBonus): string {
  return bonus.treatments.find((tr) => tr.type)?.type ?? "Otros";
}

function getBonusCategoryLabel(bonus: PublicBonus, locale: "es" | "en"): string {
  const firstWithType = bonus.treatments.find((tr) => tr.type);
  if (!firstWithType) return locale === "en" ? "Other" : "Otros";
  return getLocalizedBonusTreatmentType(firstWithType, locale) || firstWithType.type || "Otros";
}

function BonusCard(props: { bonus: PublicBonus }) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const [expanded, setExpanded] = createSignal(false);

  const localizedTitle = () => getLocalizedBonusTitle(props.bonus, locale());
  const cleanDescription = () =>
    formatTreatmentDescription(getLocalizedBonusDescription(props.bonus, locale()));
  const needsExpand = () => cleanDescription().length > 155;
  const image = () => resolveBonusImage(props.bonus);
  const categoryLabel = () => getBonusCategoryLabel(props.bonus, locale());
  const inCart = () => items().some((item) => item.id === props.bonus.id);

  const savingsAmount = () => {
    const reg = props.bonus.regularPrice;
    if (reg === undefined || reg <= props.bonus.price) return 0;
    return Math.round((reg - props.bonus.price) * 100) / 100;
  };

  const discountPct = () => {
    const reg = props.bonus.regularPrice;
    if (reg === undefined || reg <= props.bonus.price || reg <= 0) return 0;
    return Math.round(((reg - props.bonus.price) / reg) * 100);
  };

  const perSessionPrice = () => {
    if (props.bonus.totalSessions <= 1) return undefined;
    return Math.round((props.bonus.price / props.bonus.totalSessions) * 100) / 100;
  };

  const sessionsLabel = () => {
    const total = props.bonus.totalSessions;
    return `${total} ${total === 1 ? t(COPY.bonusesPage.sessionSingle) : t(COPY.bonusesPage.sessionPlural)}`;
  };

  const handleAddToCart = () => {
    const b = props.bonus;
    const esType = getBonusCategoryLabel(b, "es");
    const enType = getBonusCategoryLabel(b, "en");
    const total = b.totalSessions;
    addItem({
      id: b.id,
      kind: "bonus",
      title: { es: b.title, en: getLocalizedBonusTitle(b, "en") },
      subtitle: {
        es: `${esType} · ${total} ${total === 1 ? COPY.bonusesPage.sessionSingle.es : COPY.bonusesPage.sessionPlural.es}`,
        en: `${enType} · ${total} ${total === 1 ? COPY.bonusesPage.sessionSingle.en : COPY.bonusesPage.sessionPlural.en}`,
      },
      price: b.price,
      image: image(),
    });
  };

  return (
    <article
      id={props.bonus.id}
      class="group flex flex-col justify-between overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#56ab29]/40 hover:shadow-md"
    >
      <div>
        <div class="relative aspect-[16/10] overflow-hidden bg-[#111111]">
          <img
            src={image()}
            alt={localizedTitle()}
            class="card-photo-zoom h-full w-full object-cover"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

          <div class="absolute top-3.5 left-3.5 flex flex-wrap gap-1.5">
            <span class="rounded-full bg-white/92 px-3 py-1 text-[11px] font-semibold text-[#111111] backdrop-blur-xs">
              {categoryLabel()}
            </span>
            <Show when={discountPct() > 0}>
              <span class="rounded-full bg-[#d3ff00] px-2.5 py-1 text-[11px] font-bold text-[#111111] tabular-nums">
                -{discountPct()}%
              </span>
            </Show>
          </div>

          <div class="absolute right-3.5 bottom-3.5 left-3.5 flex items-end justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" aria-hidden="true" />
              <span class="tabular-nums">{sessionsLabel()}</span>
            </span>
            <Show when={savingsAmount() > 0}>
              <span class="rounded-full bg-[#56ab29] px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums">
                {t(COPY.bonusesPage.saveLabel)} {formatEuroPrice(savingsAmount())}
              </span>
            </Show>
          </div>
        </div>

        <div class="p-5">
          <h3 class="font-display text-xl leading-tight font-bold tracking-tight text-[#111111] uppercase">
            {localizedTitle()}
          </h3>

          <Show when={cleanDescription().length > 0}>
            <p
              class={`mt-2.5 text-xs leading-relaxed text-[#555555] ${
                expanded() ? "" : "line-clamp-3"
              }`}
            >
              {cleanDescription()}
            </p>
            <Show when={needsExpand()}>
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                class="mt-1.5 cursor-pointer text-[11px] font-semibold text-[#36671b] hover:underline"
              >
                {expanded() ? t(COPY.bonusesPage.readLess) : t(COPY.bonusesPage.readMore)}
              </button>
            </Show>
          </Show>

          <div class="mt-4 rounded-2xl border border-black/6 bg-[#f7f7f6] p-3">
            <div class="text-[10px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
              {t(COPY.bonusesPage.includesLabel)}
            </div>
            <ul class="mt-1.5 space-y-1">
              <For each={props.bonus.treatments}>
                {(tr) => (
                  <li class="flex items-center justify-between gap-2 text-xs text-[#111111]">
                    <span class="min-w-0 truncate font-medium">
                      <span class="font-bold text-[#36671b] tabular-nums">{tr.quantity}×</span>{" "}
                      {getLocalizedBonusTreatmentTitle(tr, locale())}
                    </span>
                    <Show when={tr.averageDuration}>
                      {(dur) => (
                        <span class="shrink-0 text-[11px] text-[#7d7d7d] tabular-nums">
                          {dur()} {t(COPY.categories.durationMin)}
                        </span>
                      )}
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 border-t border-stone-100 px-5 py-4">
        <div>
          <div class="flex items-baseline gap-2">
            <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(props.bonus.price)}
            </span>
            <Show when={props.bonus.regularPrice}>
              {(reg) => (
                <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                  {formatEuroPrice(reg())}
                </span>
              )}
            </Show>
          </div>
          <Show when={perSessionPrice()}>
            {(perSession) => (
              <div class="text-[11px] text-[#7d7d7d] tabular-nums">
                {formatEuroPrice(perSession())} / {t(COPY.bonusesPage.perSession)}
              </div>
            )}
          </Show>
        </div>

        <button
          type="button"
          onClick={handleAddToCart}
          class={`cursor-pointer rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
            inCart() ? "bg-[#d3edc4] text-[#36671b]" : "bg-[#111111] text-white hover:bg-[#56ab29]"
          }`}
        >
          {inCart() ? t(COPY.bonusesPage.added) : t(COPY.bonusesPage.addToCart)}
        </button>
      </div>
    </article>
  );
}

function DesktopBonusesPageContent(props: DesktopBonusesPageProps) {
  const { locale, t } = useLocale();
  const bonusesStore = useBonuses();

  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedCategory, setSelectedCategory] = createSignal("all");

  const bonuses = () => props.bonuses ?? bonusesStore.bonuses();
  const isLoading = () => (props.bonuses ? false : bonusesStore.loading());
  const hasError = () => (props.bonuses ? false : Boolean(bonusesStore.error()));

  const categories = createMemo<BonusCategoryTab[]>(() => {
    const activeLocale = locale();
    const counts = new Map<string, { label: string; count: number }>();

    for (const bonus of bonuses()) {
      const key = getBonusCategoryKey(bonus);
      const label = getBonusCategoryLabel(bonus, activeLocale);
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { label, count: 1 });
      }
    }

    return Array.from(counts.entries())
      .map(([key, info]) => ({ key, label: info.label, count: info.count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  });

  const filteredBonuses = createMemo(() => {
    const query = searchQuery().trim().toLowerCase();
    const cat = selectedCategory();
    const activeLocale = locale();

    return bonuses().filter((bonus) => {
      if (cat !== "all" && getBonusCategoryKey(bonus) !== cat) return false;
      if (!query) return true;

      const titleMatch =
        getLocalizedBonusTitle(bonus, activeLocale).toLowerCase().includes(query) ||
        bonus.title.toLowerCase().includes(query);
      const descMatch =
        formatTreatmentDescription(getLocalizedBonusDescription(bonus, activeLocale))
          .toLowerCase()
          .includes(query) ||
        formatTreatmentDescription(bonus.description).toLowerCase().includes(query);
      const treatmentMatch = bonus.treatments.some((tr) => {
        const localizedTitle = getLocalizedBonusTreatmentTitle(tr, activeLocale).toLowerCase();
        const localizedType = getLocalizedBonusTreatmentType(tr, activeLocale).toLowerCase();
        return (
          localizedTitle.includes(query) ||
          localizedType.includes(query) ||
          (tr.title?.toLowerCase().includes(query) ?? false) ||
          (tr.type?.toLowerCase().includes(query) ?? false)
        );
      });

      return titleMatch || descMatch || treatmentMatch;
    });
  });

  const jsonLd = createMemo(() => {
    const list = bonuses();
    const activeLocale = locale();
    if (list.length === 0) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": "OfferCatalog",
      name: t(COPY.bonusesPage.title),
      description: t(COPY.bonusesPage.seoDesc),
      itemListElement: list.slice(0, 20).map((bonus) => ({
        "@type": "Offer",
        name: getLocalizedBonusTitle(bonus, activeLocale),
        price: bonus.price,
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
      })),
    };
  });

  return (
    <>
      <SeoHead
        title={t(COPY.bonusesPage.seoTitle)}
        description={t(COPY.bonusesPage.seoDesc)}
        canonicalPath={getBonusesBasePath(locale())}
        alternates={{ es: "/es/bonos", en: "/en/packs" }}
        image="/assets/images/treatment-indiba.jpg"
        jsonLd={jsonLd()}
      />

      {/* Editorial Dark Hero */}
      <section class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#d3ff00]/10 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto max-w-7xl px-6 xl:px-8">
          <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-[#d3ff00]">{t(COPY.nav.bonuses)}</span>
          </nav>

          <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
                {t(COPY.bonusesPage.eyebrow)}
              </p>
              <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
                {t(COPY.bonusesPage.title)}
              </h1>
              <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
                {t(COPY.bonusesPage.subtitle)}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
              <Show when={bonuses().length > 0}>
                <div class="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white">
                  <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                  <span class="tabular-nums">
                    {bonuses().length} {t(COPY.bonusesPage.availableBadge)}
                  </span>
                </div>
              </Show>
              <div class="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-stone-300">
                {t(COPY.bonusesPage.validBadge)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Filter + Cards */}
      <section class="mx-auto max-w-7xl px-6 py-12 xl:px-8">
        <Show
          when={!hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.bonusesPage.error)}</p>
              <button
                type="button"
                onClick={() => bonusesStore.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.bonusesPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isLoading() || bonuses().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.bonusesPage.loading)}
              </div>
            }
          >
            {/* Search & Category Pills */}
            <div class="flex flex-col gap-4 rounded-3xl border border-black/8 bg-white p-5 shadow-2xs">
              <div class="flex items-center gap-3 rounded-2xl border border-black/10 bg-[#f7f7f6] px-4 py-2.5 focus-within:border-[#56ab29] focus-within:bg-white">
                <svg
                  class="h-4 w-4 shrink-0 text-[#56ab29]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  value={searchQuery()}
                  onInput={(e) => setSearchQuery(e.currentTarget.value)}
                  placeholder={t(COPY.bonusesPage.searchPlaceholder)}
                  aria-label={t(COPY.bonusesPage.searchPlaceholder)}
                  class="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:outline-none"
                />
                <Show when={searchQuery().trim().length > 0}>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label={t(COPY.nav.searchClose)}
                    class="cursor-pointer rounded-lg px-2 py-0.5 text-xs font-semibold text-[#7d7d7d] hover:bg-black/5 hover:text-[#111111]"
                  >
                    ×
                  </button>
                </Show>
              </div>

              <Show when={categories().length > 1}>
                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("all")}
                    aria-pressed={selectedCategory() === "all"}
                    class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      selectedCategory() === "all"
                        ? "bg-[#111111] text-white"
                        : "bg-[#f2f2f0] text-[#555555] hover:bg-[#e5e5e2] hover:text-[#111111]"
                    }`}
                  >
                    {t(COPY.bonusesPage.allFilter)} ({bonuses().length})
                  </button>
                  <For each={categories()}>
                    {(cat) => {
                      const active = () => selectedCategory() === cat.key;
                      return (
                        <button
                          type="button"
                          onClick={() => setSelectedCategory(cat.key)}
                          aria-pressed={active()}
                          class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            active()
                              ? "bg-[#111111] text-white"
                              : "bg-[#f2f2f0] text-[#555555] hover:bg-[#e5e5e2] hover:text-[#111111]"
                          }`}
                        >
                          {cat.label} ({cat.count})
                        </button>
                      );
                    }}
                  </For>
                </div>
              </Show>
            </div>

            <Show
              when={filteredBonuses().length > 0}
              fallback={
                <div class="mt-8 rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <p class="text-sm text-[#7d7d7d]">{t(COPY.bonusesPage.empty)}</p>
                  <Show when={searchQuery().trim().length > 0 || selectedCategory() !== "all"}>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("all");
                      }}
                      class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
                    >
                      {t(COPY.bonusesPage.resetFilters)}
                    </button>
                  </Show>
                </div>
              }
            >
              <div class="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                <For each={filteredBonuses()}>{(bonus) => <BonusCard bonus={bonus} />}</For>
              </div>
            </Show>
          </Show>
        </Show>

        {/* Cross-sell Gift Card Banner */}
        <div class="mt-14 flex flex-col justify-between gap-6 rounded-3xl bg-[#111111] p-8 text-white md:flex-row md:items-center md:p-10">
          <div class="max-w-xl">
            <span class="inline-block rounded-full border border-[#feaeff]/30 bg-[#feaeff]/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#feaeff] uppercase">
              {t(COPY.bonusesPage.giftCtaEyebrow)}
            </span>
            <h2 class="font-display mt-3 text-2xl font-bold tracking-tight uppercase md:text-3xl">
              {t(COPY.bonusesPage.giftCtaTitle)}
            </h2>
            <p class="mt-2 text-sm text-stone-300">{t(COPY.bonusesPage.giftCtaSubtitle)}</p>
          </div>
          <a
            href={getGiftBasePath(locale())}
            class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
          >
            {t(COPY.bonusesPage.giftCtaButton)} →
          </a>
        </div>
      </section>
    </>
  );
}

/** Dedicated page displaying multi-session beauty bonus packs loaded from MongoDB `bonusCards`. */
export function DesktopBonusesPage(props: DesktopBonusesPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-6 py-16 text-center text-sm text-[#7d7d7d] xl:px-8">
            {t(COPY.bonusesPage.loading)}
          </div>
        }
      >
        <DesktopBonusesPageContent {...props} />
      </Suspense>
    </div>
  );
}
