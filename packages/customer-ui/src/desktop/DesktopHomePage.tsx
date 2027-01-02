import { RouterContext } from "@solidjs/router";
import { useContext } from "solid-js";
import { useCenters } from "./centersStore";
import { DesktopCentersSection } from "./DesktopCentersSection";
import { DesktopGallerySection } from "./DesktopGallerySection";
import { DesktopHighlightsSection } from "./DesktopHighlightsSection";
import { DesktopTreatmentsSection } from "./DesktopTreatmentsSection";
import { DesktopHomeBeautyPartiesSection } from "./home/DesktopHomeBeautyPartiesSection";
import { DesktopHomeGiftSection } from "./home/DesktopHomeGiftSection";
import { DesktopHomeHeroSection } from "./home/DesktopHomeHeroSection";
import { DesktopHomeShopSection } from "./home/DesktopHomeShopSection";
import { COPY, useLocale } from "./i18n";
import { buildHomeLocalSeoJsonLd } from "./localSeoJsonLd";
import { SeoHead } from "./seo";
import { getBookingHref, getLocaleBasePath, navigateInternalUrl } from "./treatmentHelpers";

export interface DesktopHomePageProps {
  onBookClick?: (context?: string) => void;
  onGiftClick?: () => void;
}

/** Editorial desktop web home page tailored for widescreen viewports (distinct from mobile UI). */
export function DesktopHomePage(props: DesktopHomePageProps) {
  const { locale, t } = useLocale();
  const { centers, selectedCenterId } = useCenters();
  const router = useContext(RouterContext);

  const handleBookClick = (context?: string) => {
    if (props.onBookClick) {
      props.onBookClick(context);
      return;
    }
    const isTreatment = Boolean(context?.startsWith("TRT-"));
    const isCenter = Boolean(context && centers().some((c) => c.id === context));
    navigateInternalUrl(
      router,
      getBookingHref(locale(), {
        treatmentIds: isTreatment && context ? [context] : undefined,
        centerId: isCenter ? context : selectedCenterId(),
      }),
    );
  };

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.categories.seoHomeTitle)}
        description={t(COPY.categories.seoHomeDesc)}
        canonicalPath={getLocaleBasePath(locale())}
        alternates={{ es: "/es", en: "/en" }}
        image="/assets/images/hero-beauty.jpg"
        jsonLd={buildHomeLocalSeoJsonLd(centers(), locale())}
      />

      {/* 1. HERO FULL-SCREEN EDITORIAL WITH OVERLAY & MANZANA */}
      <DesktopHomeHeroSection onBookClick={() => handleBookClick()} />

      {/* 2. BENTO PROMOTIONS & NEW ARRIVALS */}
      <DesktopHighlightsSection onBookClick={handleBookClick} />

      {/* 3. TREATMENT CATEGORIES & LIVE CATALOG */}
      <DesktopTreatmentsSection onBookTreatment={(id) => handleBookClick(id)} />

      {/* 4. REGALA BELLEZA SHOWCASE */}
      <DesktopHomeGiftSection onGiftClick={props.onGiftClick} />

      {/* 5. SHOP & BRANDS MARQUEE */}
      <DesktopHomeShopSection />

      {/* 6. BEAUTY PARTIES & STUDIOS MOSAIC */}
      <DesktopHomeBeautyPartiesSection />

      {/* 7. EDITORIAL PHOTO GALLERY SHOWCASE */}
      <DesktopGallerySection />

      {/* 8. 3 MÁLAGA CENTERS SWITCHER */}
      <DesktopCentersSection onBookCenter={(slug) => handleBookClick(slug)} />
    </div>
  );
}
