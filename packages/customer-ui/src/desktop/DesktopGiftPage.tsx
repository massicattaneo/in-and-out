import type { PublicTreatment } from "@in-and-out/domain";
import { Suspense } from "solid-js";
import { createGiftBuilderState } from "./gift/createGiftBuilderState";
import { GiftHeroBanner } from "./gift/GiftHeroBanner";
import { GiftHowItWorksStrip, GiftLiveShowcaseAside } from "./gift/GiftLiveShowcaseAside";
import { GiftMobileActionBar } from "./gift/GiftMobileActionBar";
import { GiftPersonalizationStep } from "./gift/GiftPersonalizationStep";
import { GiftPreviewStep } from "./gift/GiftPreviewStep";
import { GiftSelectionStep } from "./gift/GiftSelectionStep";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getGiftBasePath } from "./treatmentHelpers";

export interface DesktopGiftPageProps {
  treatments?: PublicTreatment[];
}

function DesktopGiftPageContent(props: DesktopGiftPageProps) {
  const { locale, t } = useLocale();
  const state = createGiftBuilderState(props);

  return (
    <>
      <SeoHead
        title={t(COPY.giftPage.seoTitle)}
        description={t(COPY.giftPage.seoDesc)}
        canonicalPath={getGiftBasePath(locale())}
        alternates={{ es: "/es/regala-belleza", en: "/en/gift-beauty" }}
        image="/assets/images/promo-editorial.jpg"
      />

      <GiftHeroBanner state={state} />

      <section class="mx-auto max-w-7xl px-2 pt-4 pb-40 sm:px-6 lg:py-12 xl:px-8">
        <div class="grid grid-cols-1 items-start gap-3 sm:gap-8 lg:grid-cols-12">
          <div class="space-y-4 lg:col-span-7 lg:space-y-5">
            <GiftSelectionStep state={state} />
            <GiftPersonalizationStep state={state} />
            <GiftPreviewStep state={state} />
          </div>

          <GiftLiveShowcaseAside state={state} />
        </div>

        <GiftHowItWorksStrip />
      </section>

      <GiftMobileActionBar state={state} />
    </>
  );
}

/** Dedicated Gift Card Creator studio page allowing users to compose treatment & credit gifts with live PDF preview. */
export function DesktopGiftPage(props: DesktopGiftPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.categories.loading)}
          </div>
        }
      >
        <DesktopGiftPageContent {...props} />
      </Suspense>
    </div>
  );
}
