import type { PublicGift, PublicTreatment } from "@in-and-out/domain";
import { RouterContext, useParams } from "@solidjs/router";
import { createMemo, createResource, Show, Suspense, useContext } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useCenters } from "./centersStore";
import { GiftCardCentersSection, GiftCardCreditCard } from "./gift/GiftCardCreditAndCenters";
import { GiftCardHeroHeader } from "./gift/GiftCardHeroHeader";
import { GiftCardNotReadyCard } from "./gift/GiftCardNotReadyCard";
import { GiftCardTreatmentsSection } from "./gift/GiftCardTreatmentsSection";
import { groupGiftTreatments, parseGiftParam } from "./gift/giftCardModel";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  getBookingHref,
  getGiftBasePath,
  getGiftCardHref,
  getLocaleBasePath,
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

function DesktopGiftCardPageContent(props: DesktopGiftCardPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const treatmentsStore = useTreatments();
  const { selectedCenterId } = useCenters();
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
  const groupedTreatments = createMemo(() => groupGiftTreatments(gift(), treatments()));
  const canonicalPath = () =>
    rawId() ? getGiftCardHref(rawId(), locale()) : getGiftBasePath(locale());

  const handleBookTreatment = (treatmentId: string) => {
    if (props.onBookTreatment) {
      props.onBookTreatment(treatmentId);
      return;
    }
    navigateInternalUrl(
      router,
      getBookingHref(locale(), {
        treatmentIds: [treatmentId],
        centerId: selectedCenterId(),
      }),
    );
  };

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

      <section class="mx-auto max-w-4xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!isLoading()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#7d7d7d] shadow-xs">
              {t(COPY.giftCardPage.loading)}
            </div>
          }
        >
          <Show when={parsed().valid && gift()} fallback={<GiftCardNotReadyCard />}>
            {(currentGift) => (
              <div class="space-y-3 sm:space-y-8">
                <GiftCardHeroHeader gift={currentGift()} />

                <GiftCardTreatmentsSection
                  entries={groupedTreatments()}
                  treatments={treatments()}
                  onBookTreatment={handleBookTreatment}
                />

                <GiftCardCreditCard credit={currentGift().credit} />

                <GiftCardCentersSection />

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
          <div class="mx-auto max-w-4xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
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
