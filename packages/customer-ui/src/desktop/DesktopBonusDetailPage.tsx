import type { PublicBonus } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { createMemo, For, Show, Suspense } from "solid-js";
import { useBonuses } from "./bonusesStore";
import { bonusToCartItem, getBonusCategoryLabel } from "./cartHelpers";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  findBonusBySlug,
  formatEuroPrice,
  formatTreatmentDescription,
  getBonusesBasePath,
  getBonusHref,
  getGiftBasePath,
  getLocaleBasePath,
  getLocalizedBonusDescription,
  getLocalizedBonusTitle,
  getLocalizedBonusTreatmentTitle,
  getTreatmentHref,
  resolveBonusImage,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopBonusDetailPageProps {
  bonusSlug?: string;
  bonuses?: PublicBonus[];
}

function DesktopBonusDetailPageContent(props: DesktopBonusDetailPageProps) {
  const { locale, t } = useLocale();
  const bonusesStore = useBonuses();
  const treatmentsStore = useTreatments();
  const { addItem, items, openDrawer } = useCart();

  const allBonuses = () => props.bonuses ?? bonusesStore.bonuses();
  const isLoading = () => (props.bonuses ? false : bonusesStore.loading());
  const bonusSlug = () => props.bonusSlug ?? "";

  const bonus = createMemo(() => findBonusBySlug(allBonuses(), bonusSlug(), locale()));

  const displayTitle = () => {
    const current = bonus();
    return current ? getLocalizedBonusTitle(current, locale()) : "";
  };

  const cleanDescription = () => {
    const current = bonus();
    return current
      ? formatTreatmentDescription(getLocalizedBonusDescription(current, locale()))
      : "";
  };

  const categoryLabel = () => {
    const current = bonus();
    return current ? getBonusCategoryLabel(current, locale()) : "";
  };

  const imageSrc = () => {
    const current = bonus();
    return current ? resolveBonusImage(current) : "/assets/images/treatment-facial.jpg";
  };

  const savingsAmount = () => {
    const current = bonus();
    if (!current || current.regularPrice === undefined || current.regularPrice <= current.price) {
      return 0;
    }
    return Math.round((current.regularPrice - current.price) * 100) / 100;
  };

  const discountPct = () => {
    const current = bonus();
    if (
      !current ||
      current.regularPrice === undefined ||
      current.regularPrice <= current.price ||
      current.regularPrice <= 0
    ) {
      return 0;
    }
    return Math.round(((current.regularPrice - current.price) / current.regularPrice) * 100);
  };

  const perSessionPrice = () => {
    const current = bonus();
    if (!current || current.totalSessions <= 1) return undefined;
    return Math.round((current.price / current.totalSessions) * 100) / 100;
  };

  const sessionsLabel = () => {
    const current = bonus();
    if (!current) return "";
    const total = current.totalSessions;
    return `${total} ${total === 1 ? t(COPY.bonusesPage.sessionSingle) : t(COPY.bonusesPage.sessionPlural)}`;
  };

  const inCart = () => {
    const current = bonus();
    if (!current) return false;
    return items().some((item) => item.id === current.id);
  };

  const handleAddToCart = () => {
    const current = bonus();
    if (!current) return;
    addItem(bonusToCartItem(current));
    openDrawer();
  };

  const relatedBonuses = createMemo(() => {
    const current = bonus();
    if (!current) return [];
    const sameType = current.treatments[0]?.type;
    const others = allBonuses().filter((b) => b.id !== current.id);
    const matching = sameType
      ? others.filter((b) => b.treatments.some((tr) => tr.type === sameType))
      : [];
    const rest = others.filter((b) => !matching.includes(b));
    return [...matching, ...rest].slice(0, 3);
  });

  const seoDescription = () => {
    const current = bonus();
    if (!current) return t(COPY.bonusesPage.seoDesc);
    const desc = cleanDescription();
    if (desc) return desc.length > 160 ? `${desc.slice(0, 157).trimEnd()}...` : desc;
    return `${displayTitle()} · ${sessionsLabel()} · ${formatEuroPrice(current.price)}`;
  };

  const jsonLd = createMemo(() => {
    const current = bonus();
    if (!current) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name: displayTitle(),
      description: seoDescription(),
      image: imageSrc(),
      brand: {
        "@type": "Brand",
        name: "In&Out Belleza",
      },
      offers: {
        "@type": "Offer",
        price: current.price,
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
      },
    };
  });

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Show when={bonus()}>
        {(current) => (
          <SeoHead
            title={`${displayTitle()} · ${t(COPY.nav.bonuses)} | In&Out Belleza Málaga`}
            description={seoDescription()}
            canonicalPath={getBonusHref(current(), allBonuses(), locale())}
            alternates={{
              es: getBonusHref(current(), allBonuses(), "es"),
              en: getBonusHref(current(), allBonuses(), "en"),
            }}
            image={imageSrc()}
            ogType="product"
            jsonLd={jsonLd()}
          />
        )}
      </Show>

      {/* Dark editorial breadcrumb header */}
      <section
        data-seasonal-host="banner"
        class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12"
      >
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
          <nav
            aria-label="Breadcrumb"
            class="flex flex-wrap items-center gap-2 text-xs text-stone-400"
          >
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <a href={getBonusesBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.nav.bonuses)}
            </a>
            <Show when={bonus()}>
              <>
                <span aria-hidden="true">/</span>
                <span class="text-[#d3ff00]">{displayTitle()}</span>
              </>
            </Show>
          </nav>

          <Show when={bonus()}>
            <div class="mt-5 flex flex-wrap items-center gap-2.5">
              <span class="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-stone-200 uppercase">
                {categoryLabel()}
              </span>
              <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wider text-[#111111] uppercase">
                {sessionsLabel()}
              </span>
              <Show when={discountPct() > 0}>
                <span class="rounded-full bg-[#56ab29] px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase">
                  -{discountPct()}%
                </span>
              </Show>
            </div>

            <h1 class="font-display mt-4 max-w-4xl text-3xl leading-none font-bold tracking-tight uppercase sm:text-5xl">
              {displayTitle()}
            </h1>
          </Show>
        </div>
      </section>

      {/* Body */}
      <section class="mx-auto max-w-7xl px-2 sm:px-6 py-12 xl:px-8">
        <Show
          when={!isLoading()}
          fallback={
            <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12">
              <div class="h-96 animate-pulse rounded-3xl bg-black/8 lg:col-span-6" />
              <div class="h-96 animate-pulse rounded-3xl bg-black/8 lg:col-span-6" />
            </div>
          }
        >
          <Show
            when={bonus()}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-12 text-center">
                <h2 class="font-display text-2xl font-bold uppercase">
                  {locale() === "en" ? "Pack not found" : "Bono no encontrado"}
                </h2>
                <p class="mt-2 text-sm text-[#666666]">
                  {locale() === "en"
                    ? "This pack may no longer be available. Explore all our active savings packs."
                    : "Es posible que este bono ya no esté disponible. Explora todos nuestros bonos activos."}
                </p>
                <a
                  href={getBonusesBasePath(locale())}
                  class="mt-6 inline-flex items-center justify-center rounded-xl bg-[#111111] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
                >
                  {locale() === "en" ? "View all packs" : "Ver todos los bonos"} →
                </a>
              </div>
            }
          >
            {(current) => (
              <>
                <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12">
                  {/* Left: image & description */}
                  <div class="space-y-3 sm:space-y-6 lg:col-span-6">
                    <div class="overflow-hidden rounded-3xl border border-black/8 bg-[#111111] shadow-sm">
                      <img
                        src={imageSrc()}
                        alt={displayTitle()}
                        class="aspect-[16/11] w-full object-cover"
                      />
                    </div>

                    <Show when={cleanDescription()}>
                      <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-2xs">
                        <h2 class="text-xs font-bold tracking-widest text-[#36671b] uppercase">
                          {locale() === "en" ? "About this pack" : "Descripción del bono"}
                        </h2>
                        <p class="mt-3 text-sm leading-relaxed whitespace-pre-line text-[#333333]">
                          {cleanDescription()}
                        </p>
                      </div>
                    </Show>
                  </div>

                  {/* Right: included sessions & purchase card */}
                  <div class="space-y-3 sm:space-y-6 lg:col-span-6">
                    <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-sm sm:p-8">
                      <div class="flex flex-wrap items-baseline justify-between gap-4 border-b border-black/8 pb-6">
                        <div>
                          <div class="text-xs font-semibold tracking-wider text-[#666666] uppercase">
                            {sessionsLabel()}
                          </div>
                          <div class="mt-1 flex items-baseline gap-3">
                            <span class="font-display text-4xl font-bold text-[#111111] tabular-nums">
                              {formatEuroPrice(current().price)}
                            </span>
                            <Show when={savingsAmount() > 0 && current().regularPrice}>
                              {(reg) => (
                                <span class="text-base text-[#888888] tabular-nums line-through">
                                  {formatEuroPrice(reg())}
                                </span>
                              )}
                            </Show>
                          </div>
                          <Show when={perSessionPrice()}>
                            {(unit) => (
                              <div class="mt-1 text-xs font-medium text-[#36671b] tabular-nums">
                                {formatEuroPrice(unit())} /{" "}
                                {t(COPY.bonusesPage.sessionSingle)}
                              </div>
                            )}
                          </Show>
                        </div>

                        <Show when={savingsAmount() > 0}>
                          <div class="rounded-2xl bg-[#e6f4dd] px-4 py-2 text-right">
                            <div class="text-[10px] font-bold tracking-wider text-[#36671b] uppercase">
                              {t(COPY.priceList.saveLabel)}
                            </div>
                            <div class="font-display text-xl font-bold text-[#2b5414] tabular-nums">
                              {formatEuroPrice(savingsAmount())}
                            </div>
                          </div>
                        </Show>
                      </div>

                      {/* Included treatments */}
                      <div class="mt-6">
                        <h2 class="text-xs font-bold tracking-widest text-[#555555] uppercase">
                          {locale() === "en" ? "Included sessions" : "Sesiones incluidas"}
                        </h2>
                        <ul class="mt-3 divide-y divide-black/6 rounded-2xl border border-black/8 bg-[#fafaf9] px-4">
                          <For each={current().treatments}>
                            {(item) => {
                              const matchedTreatment = () =>
                                treatmentsStore.treatments().find((tr) => tr.id === item.id);
                              const itemTitle = () =>
                                getLocalizedBonusTreatmentTitle(item, locale());
                              return (
                                <li class="flex items-center justify-between gap-3 py-3.5 text-sm">
                                  <Show
                                    when={matchedTreatment()}
                                    fallback={
                                      <span class="font-medium text-[#111111]">{itemTitle()}</span>
                                    }
                                  >
                                    {(tr) => (
                                      <a
                                        href={getTreatmentHref(
                                          tr(),
                                          treatmentsStore.treatments(),
                                          locale(),
                                        )}
                                        class="font-medium text-[#111111] underline decoration-[#56ab29]/50 underline-offset-4 transition-colors hover:text-[#36671b]"
                                      >
                                        {itemTitle()}
                                      </a>
                                    )}
                                  </Show>
                                  <span class="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#36671b] ring-1 ring-black/8 tabular-nums">
                                    ×{item.quantity}
                                  </span>
                                </li>
                              );
                            }}
                          </For>
                        </ul>
                      </div>

                      {/* CTAs */}
                      <div class="mt-7 flex flex-col gap-3 sm:flex-row">
                        <button
                          type="button"
                          onClick={handleAddToCart}
                          class={`flex-1 cursor-pointer rounded-xl px-6 py-3.5 text-sm font-semibold transition-colors ${
                            inCart()
                              ? "bg-[#d3edc4] text-[#36671b] hover:bg-[#c2e6ad]"
                              : "bg-[#56ab29] text-white hover:bg-[#36671b]"
                          }`}
                        >
                          {inCart() ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
                        </button>
                        <a
                          href={getGiftBasePath(locale())}
                          class="inline-flex items-center justify-center rounded-xl border border-black/15 px-5 py-3.5 text-sm font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-black/5"
                        >
                          {t(COPY.nav.gift)}
                        </a>
                      </div>

                      <p class="mt-4 text-xs text-[#777777]">
                        {locale() === "en"
                          ? "Valid across all 3 In&Out Belleza studios in Málaga. Book each session whenever it suits you."
                          : "Válido en nuestros 3 centros de Málaga. Reserva cada sesión cuando mejor te venga."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Related bonuses */}
                <Show when={relatedBonuses().length > 0}>
                  <div class="mt-14">
                    <div class="flex items-end justify-between gap-4">
                      <h2 class="font-display text-2xl font-bold tracking-tight uppercase">
                        {locale() === "en"
                          ? "More savings packs"
                          : "Otros bonos que te pueden interesar"}
                      </h2>
                      <a
                        href={getBonusesBasePath(locale())}
                        class="text-xs font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
                      >
                        {locale() === "en" ? "View all" : "Ver todos"} →
                      </a>
                    </div>

                    <div class="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                      <For each={relatedBonuses()}>
                        {(rel) => (
                          <a
                            href={getBonusHref(rel, allBonuses(), locale())}
                            class="group flex flex-col justify-between rounded-3xl border border-black/8 bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#56ab29]/45 hover:shadow-md"
                          >
                            <div>
                              <div class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
                                {getBonusCategoryLabel(rel, locale())} · {rel.totalSessions}{" "}
                                {rel.totalSessions === 1
                                  ? t(COPY.bonusesPage.sessionSingle)
                                  : t(COPY.bonusesPage.sessionPlural)}
                              </div>
                              <h3 class="mt-1.5 text-base font-bold text-[#111111] group-hover:text-[#36671b]">
                                {getLocalizedBonusTitle(rel, locale())}
                              </h3>
                            </div>
                            <div class="mt-4 flex items-baseline justify-between border-t border-black/6 pt-3">
                              <span class="font-display text-xl font-bold text-[#111111] tabular-nums">
                                {formatEuroPrice(rel.price)}
                              </span>
                              <span class="text-xs font-semibold text-[#36671b]">
                                {t(COPY.priceList.viewButton)} →
                              </span>
                            </div>
                          </a>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>
              </>
            )}
          </Show>
        </Show>
      </section>
    </div>
  );
}

/** Route entry point for `/es/bonos/:bonusSlug` and `/en/packs/:bonusSlug`. */
export function DesktopBonusDetailPage(props: DesktopBonusDetailPageProps = {}) {
  const params = useParams<{ bonusSlug?: string }>();
  const resolvedSlug = () => props.bonusSlug ?? params.bonusSlug ?? "";

  return (
    <Suspense>
      <DesktopBonusDetailPageContent bonusSlug={resolvedSlug()} bonuses={props.bonuses} />
    </Suspense>
  );
}
