import type { PublicGift, PublicTreatment } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { RouterContext, useParams } from "@solidjs/router";
import { createMemo, createResource, For, Show, Suspense, useContext } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useCart } from "./cartStore";
import { getCenterDisplayName, getCenterSectionHref, getCenterTodayHours } from "./centerHelpers";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getBookingHref,
  getGiftBasePath,
  getGiftCardHref,
  getLocaleBasePath,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentHref,
  navigateInternalUrl,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopGiftCardPageProps {
  giftId?: string;
  initialGift?: PublicGift | null;
  fetchGift?: (orderId: string, index: number) => Promise<PublicGift | null>;
  treatments?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

interface ParsedGiftParam {
  orderId: string;
  index: number;
  valid: boolean;
}

function parseGiftParam(rawParam: string): ParsedGiftParam {
  const trimmed = rawParam.trim();
  const dashIndex = trimmed.lastIndexOf("-");
  if (!trimmed || dashIndex <= 0 || dashIndex >= trimmed.length - 1) {
    return { orderId: "", index: -1, valid: false };
  }
  const orderId = trimmed.slice(0, dashIndex);
  const index = Number(trimmed.slice(dashIndex + 1));
  if (!orderId || !Number.isInteger(index) || index < 0) {
    return { orderId: "", index: -1, valid: false };
  }
  return { orderId, index, valid: true };
}

function DesktopGiftCardPageContent(props: DesktopGiftCardPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const treatmentsStore = useTreatments();
  const { centers, selectedCenterId, selectCenter } = useCenters();
  const { openDrawer } = useCart();
  const router = useContext(RouterContext);

  const rawId = () => props.giftId ?? "";
  const parsed = createMemo(() => parseGiftParam(rawId()));

  const [fetchedGift] = createResource(
    () => {
      if (props.initialGift !== undefined) return null;
      const p = parsed();
      return p.valid ? p : null;
    },
    async (p) => {
      if (props.fetchGift) {
        return props.fetchGift(p.orderId, p.index);
      }
      const client = platform().apiClient;
      if (!client) return null;
      try {
        return await client.gifts.byId.query({ orderId: p.orderId, index: p.index });
      } catch {
        return null;
      }
    },
  );

  const gift = () => (props.initialGift !== undefined ? props.initialGift : fetchedGift());
  const isLoading = () => (props.initialGift !== undefined ? false : fetchedGift.loading);

  const treatments = () => props.treatments ?? treatmentsStore.treatments();

  const groupedTreatments = createMemo(() => {
    const currentGift = gift();
    if (!currentGift) return [];

    const byId = new Map<string, PublicTreatment>();
    for (const tr of treatments()) {
      byId.set(tr.id, tr);
    }

    const buckets = new Map<
      string,
      { id: string; quantity: number; usedCount: number; treatment?: PublicTreatment }
    >();

    for (const item of currentGift.cart) {
      const existing = buckets.get(item.id) ?? {
        id: item.id,
        quantity: 0,
        usedCount: 0,
        treatment: byId.get(item.id),
      };
      existing.quantity += 1;
      if (item.used) {
        existing.usedCount += 1;
      }
      buckets.set(item.id, existing);
    }

    return Array.from(buckets.values());
  });

  const canonicalPath = () =>
    rawId() ? getGiftCardHref(rawId(), locale()) : getGiftBasePath(locale());

  return (
    <>
      <SeoHead
        title={
          gift()
            ? `${gift()!.name} · ${t(COPY.giftCardPage.seoTitle)}`
            : t(COPY.giftCardPage.seoTitle)
        }
        description={t(COPY.giftCardPage.receivedSubtitle)}
        canonicalPath={canonicalPath()}
        alternates={
          rawId()
            ? {
                es: getGiftCardHref(rawId(), "es"),
                en: getGiftCardHref(rawId(), "en"),
              }
            : { es: "/es/regala-belleza", en: "/en/gift-beauty" }
        }
        image="/assets/images/promo-editorial.jpg"
      />

      <section class="mx-auto max-w-4xl px-2 sm:px-6 py-12 xl:px-8">
        <Show
          when={!isLoading()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#7d7d7d] shadow-xs">
              {t(COPY.giftCardPage.loading)}
            </div>
          }
        >
          <Show
            when={parsed().valid && gift()}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-8 text-center shadow-xs md:p-12">
                <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eeeeee] text-[#56ab29]">
                  <svg
                    class="h-8 w-8"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    aria-hidden="true"
                  >
                    <rect x="3" y="8" width="18" height="13" rx="2" />
                    <path d="M12 8v13" />
                    <path d="M3 12h18" />
                    <path d="M12 8H7.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8Z" />
                    <path d="M12 8h4.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8Z" />
                  </svg>
                </div>
                <h1 class="font-display mt-5 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                  {t(COPY.giftCardPage.notReadyTitle)}
                </h1>
                <p class="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#7d7d7d]">
                  {t(COPY.giftCardPage.notReadyDesc)}
                </p>
                <div class="mt-7 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={openDrawer}
                    class="cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                  >
                    {t(COPY.giftCardPage.goToCart)}
                  </button>
                  <a
                    href={getGiftBasePath(locale())}
                    class="rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                  >
                    {t(COPY.giftCardPage.createNewGift)}
                  </a>
                </div>
              </div>
            }
          >
            {(currentGift) => (
              <div class="space-y-3 sm:space-y-8">
                {/* Celebratory Gift Card Header */}
                <div class="relative overflow-hidden rounded-3xl bg-[#111111] p-8 text-white shadow-xl md:p-10">
                  <div
                    class="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#56ab29]/22 blur-3xl"
                    aria-hidden="true"
                  />
                  <div
                    class="pointer-events-none absolute -bottom-24 left-12 h-60 w-60 rounded-full bg-[#feaeff]/12 blur-3xl"
                    aria-hidden="true"
                  />

                  <div class="relative flex flex-wrap items-center justify-between gap-4">
                    <InOutLogo tone="light" size="sm" />
                    <span class="rounded-full bg-[#d3ff00] px-3.5 py-1 text-xs font-bold tracking-wider text-[#111111] uppercase">
                      {t(COPY.gift.previewLabel)}
                    </span>
                  </div>

                  <div class="relative mt-8">
                    <p class="text-xs font-semibold tracking-[0.2em] text-[#56ab29] uppercase">
                      {t(COPY.gift.eyebrow)}
                    </p>
                    <h1 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-5xl">
                      {t(COPY.giftCardPage.congratsPrefix)} {currentGift().name}!
                    </h1>
                    <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
                      {t(COPY.giftCardPage.receivedSubtitle)}
                    </p>
                    <Show when={currentGift().message}>
                      {(msg) => (
                        <blockquote class="mt-5 border-l-2 border-[#56ab29] pl-4 text-sm text-stone-200 italic">
                          “{msg()}”
                        </blockquote>
                      )}
                    </Show>
                  </div>
                </div>

                {/* Included Treatments */}
                <Show when={groupedTreatments().length > 0}>
                  <div class="space-y-4">
                    <h2 class="font-display text-2xl font-bold tracking-tight text-[#111111] uppercase">
                      {t(COPY.giftCardPage.includedTreatmentsTitle)}
                    </h2>
                    <div class="space-y-4">
                      <For each={groupedTreatments()}>
                        {(entry) => {
                          const allUsed = () => entry.usedCount >= entry.quantity;
                          const tr = () => entry.treatment;
                          const title = () =>
                            tr() ? getLocalizedTreatmentTitle(tr()!, locale()) : entry.id;
                          const type = () =>
                            tr() ? getLocalizedTreatmentType(tr()!, locale()) : "";
                          const desc = () =>
                            tr()
                              ? formatTreatmentDescription(
                                  getLocalizedTreatmentDescription(tr()!, locale()),
                                )
                              : "";
                          const detailHref = () =>
                            tr()
                              ? `${getTreatmentHref(tr()!, treatments(), locale())}?booking=true`
                              : undefined;

                          return (
                            <article class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
                              <div class="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <Show when={type()}>
                                    <span class="text-xs font-semibold tracking-wider text-[#36671b] uppercase">
                                      {type()}
                                    </span>
                                  </Show>
                                  <h3 class="font-display mt-1 text-xl font-bold text-[#111111] uppercase">
                                    {entry.quantity} × {title()}
                                  </h3>
                                </div>

                                <span
                                  class={`rounded-full px-3 py-1 text-xs font-semibold ${
                                    allUsed()
                                      ? "bg-stone-200 text-stone-600"
                                      : "bg-[#d3edc4] text-[#36671b]"
                                  }`}
                                >
                                  {allUsed()
                                    ? t(COPY.giftCardPage.alreadyUsedBadge)
                                    : t(COPY.giftCardPage.availableBadge)}
                                </span>
                              </div>

                              <Show when={desc()}>
                                <p class="mt-3 line-clamp-2 text-sm text-[#555555]">{desc()}</p>
                              </Show>

                              <Show when={!allUsed()}>
                                <div class="mt-5 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-4">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (props.onBookTreatment) {
                                        props.onBookTreatment(entry.id);
                                        return;
                                      }
                                      navigateInternalUrl(
                                        router,
                                        getBookingHref(locale(), {
                                          treatmentIds: [entry.id],
                                          centerId: selectedCenterId(),
                                        }),
                                      );
                                    }}
                                    class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                                  >
                                    {t(COPY.giftCardPage.bookAppointment)}
                                  </button>
                                  <Show when={detailHref()}>
                                    {(href) => (
                                      <a
                                        href={href()}
                                        class="rounded-xl border border-black/15 px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                                      >
                                        {t(COPY.giftCardPage.viewDetails)} →
                                      </a>
                                    )}
                                  </Show>
                                </div>
                              </Show>
                            </article>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </Show>

                {/* Gift Credit */}
                <Show when={currentGift().credit.amount > 0}>
                  <article class="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
                    <div>
                      <p class="text-xs font-semibold tracking-wider text-[#36671b] uppercase">
                        {t(COPY.giftCardPage.creditCardTitle)}
                      </p>
                      <p class="font-display mt-1 text-3xl font-bold text-[#111111] tabular-nums">
                        {formatEuroPrice(currentGift().credit.amount)}
                      </p>
                    </div>
                    <span
                      class={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                        currentGift().credit.used
                          ? "bg-stone-200 text-stone-600"
                          : "bg-[#d3edc4] text-[#36671b]"
                      }`}
                    >
                      {currentGift().credit.used
                        ? t(COPY.giftCardPage.creditUsedBadge)
                        : t(COPY.giftCardPage.creditAvailableBadge)}
                    </span>
                  </article>
                </Show>

                {/* Málaga Studios */}
                <Suspense>
                  <Show when={centers().length > 0}>
                    <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-8">
                      <h2 class="font-display text-2xl font-bold tracking-tight text-[#111111] uppercase">
                        {t(COPY.giftCardPage.ourCentersTitle)}
                      </h2>
                      <p class="mt-1 text-sm text-[#7d7d7d]">
                        {t(COPY.giftCardPage.ourCentersSubtitle)}
                      </p>
                      <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                        <For each={centers()}>
                          {(center) => {
                            const todayHours = () => getCenterTodayHours(center, locale());
                            return (
                              <a
                                href={getCenterSectionHref(center.id, locale())}
                                onClick={() => selectCenter(center.id, { syncUrl: true })}
                                class="rounded-2xl border border-stone-200 bg-[#f7f7f6] p-4 transition-colors hover:border-[#56ab29]"
                              >
                                <div class="font-display text-base font-bold text-[#111111] uppercase">
                                  {getCenterDisplayName(center)}
                                </div>
                                <div class="mt-1 text-xs text-[#555555]">{center.address}</div>
                                <div class="mt-2 text-xs font-medium text-[#36671b]">
                                  {center.phone} · {center.mobile}
                                </div>
                                <Show when={todayHours()}>
                                  {(hours) => (
                                    <div class="mt-1 text-[11px] text-[#7d7d7d]">{hours()}</div>
                                  )}
                                </Show>
                              </a>
                            );
                          }}
                        </For>
                      </div>
                    </div>
                  </Show>
                </Suspense>

                <div class="text-center">
                  <a
                    href={getLocaleBasePath(locale())}
                    class="text-xs font-semibold text-[#36671b] underline underline-offset-4 hover:text-[#111111]"
                  >
                    ← {t(COPY.categories.homeBreadcrumb)}
                  </a>
                </div>
              </div>
            )}
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedGiftCardPageContent(props: Omit<DesktopGiftCardPageProps, "giftId">) {
  const params = useParams<{ id: string }>();
  return <DesktopGiftCardPageContent giftId={params.id ?? ""} {...props} />;
}

/** Gift card redemption and detail viewer page resolved from `/es/mi-tarjeta-regalo/:id` or `/en/my-gift-card/:id`. */
export function DesktopGiftCardPage(props: DesktopGiftCardPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-4xl px-2 sm:px-6 py-16 text-center text-sm text-[#7d7d7d] xl:px-8">
            {t(COPY.giftCardPage.loading)}
          </div>
        }
      >
        <Show when={props.giftId !== undefined} fallback={<RoutedGiftCardPageContent {...props} />}>
          <DesktopGiftCardPageContent {...props} />
        </Show>
      </Suspense>
    </div>
  );
}
