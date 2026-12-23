import type { PublicBonus } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { createMemo, Show, Suspense } from "solid-js";
import { BonusDetailHeroBanner } from "./bonuses/BonusDetailHeroBanner";
import {
  buildBonusProductJsonLd,
  computeBonusDiscountPercent,
  computeBonusPerSessionPrice,
  computeBonusSavingsAmount,
  formatBonusSeoDescription,
  selectRelatedBonuses,
} from "./bonuses/bonusDetailMetrics";
import { BonusDetailPurchaseCard } from "./bonuses/BonusDetailPurchaseCard";
import { RelatedBonusesSection } from "./bonuses/RelatedBonusesSection";
import { useBonuses } from "./bonusesStore";
import { bonusToCartItem, getBonusCategoryLabel } from "./cartHelpers";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  findBonusBySlug,
  formatTreatmentDescription,
  getBonusesBasePath,
  getBonusHref,
  getLocalizedBonusDescription,
  getLocalizedBonusTitle,
  resolveBonusImage,
} from "./treatmentHelpers";

export interface DesktopBonusDetailPageProps {
  bonusSlug?: string;
  bonuses?: PublicBonus[];
}

function BonusDetailLoadingSkeleton() {
  return (
    <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12">
      <div class="h-96 animate-pulse rounded-3xl bg-black/8 lg:col-span-6" />
      <div class="h-96 animate-pulse rounded-3xl bg-black/8 lg:col-span-6" />
    </div>
  );
}

function BonusNotFoundCard() {
  const { locale } = useLocale();
  return (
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
  );
}

interface BonusDetailMediaColumnProps {
  imageSrc: string;
  displayTitle: string;
  cleanDescription: string;
}

function BonusDetailMediaColumn(props: BonusDetailMediaColumnProps) {
  const { locale } = useLocale();
  return (
    <div class="space-y-3 sm:space-y-6 lg:col-span-6">
      <div class="overflow-hidden rounded-3xl border border-black/8 bg-[#111111] shadow-sm">
        <img
          src={props.imageSrc}
          alt={props.displayTitle}
          class="aspect-[16/11] w-full object-cover"
        />
      </div>

      <Show when={props.cleanDescription}>
        <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-2xs">
          <h2 class="text-xs font-bold tracking-widest text-[#36671b] uppercase">
            {locale() === "en" ? "About this pack" : "Descripción del bono"}
          </h2>
          <p class="mt-3 text-sm leading-relaxed whitespace-pre-line text-[#333333]">
            {props.cleanDescription}
          </p>
        </div>
      </Show>
    </div>
  );
}

function DesktopBonusDetailPageContent(props: DesktopBonusDetailPageProps) {
  const { locale, t } = useLocale();
  const bonusesStore = useBonuses();
  const { addItem, items, openDrawer } = useCart();

  const allBonuses = () => props.bonuses ?? bonusesStore.bonuses();
  const isLoading = () => (props.bonuses ? false : bonusesStore.loading());
  const bonus = createMemo(() => findBonusBySlug(allBonuses(), props.bonusSlug ?? "", locale()));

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

  const savingsAmount = () => computeBonusSavingsAmount(bonus());
  const discountPct = () => computeBonusDiscountPercent(bonus());
  const perSessionPrice = () => computeBonusPerSessionPrice(bonus());
  const sessionsLabel = () => {
    const current = bonus();
    if (!current) return "";
    const unit =
      current.totalSessions === 1
        ? t(COPY.bonusesPage.sessionSingle)
        : t(COPY.bonusesPage.sessionPlural);
    return `${current.totalSessions} ${unit}`;
  };

  const inCart = () => {
    const current = bonus();
    return current ? items().some((item) => item.id === current.id) : false;
  };
  const handleAddToCart = () => {
    const current = bonus();
    if (!current) return;
    addItem(bonusToCartItem(current));
    openDrawer();
  };

  const relatedBonuses = createMemo(() => selectRelatedBonuses(bonus(), allBonuses()));
  const seoDescription = () =>
    formatBonusSeoDescription({
      bonus: bonus(),
      cleanDescription: cleanDescription(),
      displayTitle: displayTitle(),
      sessionsLabel: sessionsLabel(),
      fallbackDescription: t(COPY.bonusesPage.seoDesc),
    });
  const jsonLd = createMemo(() =>
    buildBonusProductJsonLd({
      bonus: bonus(),
      displayTitle: displayTitle(),
      description: seoDescription(),
      imageSrc: imageSrc(),
    }),
  );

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

      <BonusDetailHeroBanner
        bonus={bonus()}
        displayTitle={displayTitle()}
        categoryLabel={categoryLabel()}
        sessionsLabel={sessionsLabel()}
        discountPct={discountPct()}
      />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <Show when={!isLoading()} fallback={<BonusDetailLoadingSkeleton />}>
          <Show when={bonus()} fallback={<BonusNotFoundCard />}>
            {(current) => (
              <>
                <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12">
                  <BonusDetailMediaColumn
                    imageSrc={imageSrc()}
                    displayTitle={displayTitle()}
                    cleanDescription={cleanDescription()}
                  />
                  <BonusDetailPurchaseCard
                    bonus={current()}
                    sessionsLabel={sessionsLabel()}
                    savingsAmount={savingsAmount()}
                    perSessionPrice={perSessionPrice()}
                    inCart={inCart()}
                    onAddToCart={handleAddToCart}
                  />
                </div>

                <RelatedBonusesSection
                  relatedBonuses={relatedBonuses()}
                  allBonuses={allBonuses()}
                />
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
