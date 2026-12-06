import type {
  AuthMeResponse,
  HomeHighlights,
  PublicBeautyParty,
  PublicBonus,
  PublicCenter,
  PublicProduct,
  PublicTreatment,
} from "@in-and-out/domain";
import { RouterContext } from "@solidjs/router";
import { createEffect, useContext, type ParentProps } from "solid-js";
import { AuthProvider } from "./authStore";
import { BeautyPartiesProvider } from "./beautyPartiesStore";
import { BonusesProvider } from "./bonusesStore";
import { CartDrawer } from "./CartDrawer";
import { CartProvider } from "./cartStore";
import { CentersProvider } from "./centersStore";
import { DesktopFooter } from "./DesktopFooter";
import { DesktopHeader } from "./DesktopHeader";
import { HomeHighlightsProvider } from "./homeHighlightsStore";
import { LocaleProvider, useLocale, type Locale } from "./i18n";
import { MobileBottomBar } from "./MobileBottomBar";
import { ProductsProvider } from "./productsStore";
import { SeoProvider, type SeoCollector } from "./seo";
import { TreatmentsProvider } from "./treatmentsStore";

export interface DesktopShellProps extends ParentProps {
  initialLocale?: Locale;
  initialAuth?: AuthMeResponse;
  fetchAuth?: () => Promise<AuthMeResponse>;
  initialCenters?: PublicCenter[];
  fetchCenters?: () => Promise<PublicCenter[]>;
  initialSelectedCenterId?: string | null;
  initialTreatments?: PublicTreatment[];
  fetchTreatments?: () => Promise<PublicTreatment[]>;
  initialMostRequested?: PublicTreatment[];
  fetchMostRequested?: () => Promise<PublicTreatment[]>;
  initialProducts?: PublicProduct[];
  fetchProducts?: () => Promise<PublicProduct[]>;
  initialBestSellers?: PublicProduct[];
  fetchBestSellers?: () => Promise<PublicProduct[]>;
  initialBonuses?: PublicBonus[];
  fetchBonuses?: () => Promise<PublicBonus[]>;
  initialBeautyParties?: PublicBeautyParty[];
  fetchBeautyParties?: () => Promise<PublicBeautyParty[]>;
  initialHighlights?: HomeHighlights;
  fetchHighlights?: () => Promise<HomeHighlights>;
  seoCollector?: SeoCollector;
  onBookClick?: () => void;
  onAccountClick?: () => void;
  onCheckoutClick?: () => void;
}

function RouterLocaleSync() {
  const router = useContext(RouterContext);
  const { locale, setLocale } = useLocale();

  createEffect(() => {
    if (!router) return;
    const pathname = router.location.pathname;
    if (pathname === "/en" || pathname.startsWith("/en/")) {
      if (locale() !== "en") setLocale("en");
    } else if (pathname === "/es" || pathname.startsWith("/es/")) {
      if (locale() !== "es") setLocale("es");
    }
  });

  return null;
}

/** Root desktop web layout combining locale context, SEO metadata context, cart state, centers store, treatments store, sticky header, main viewport, footer, mobile bottom bar, and slide-over bag. */
export function DesktopShell(props: DesktopShellProps) {
  return (
    <SeoProvider collector={props.seoCollector}>
      <LocaleProvider initialLocale={props.initialLocale}>
        <RouterLocaleSync />
        <AuthProvider initialAuth={props.initialAuth} fetchAuth={props.fetchAuth}>
          <CentersProvider
            initialCenters={props.initialCenters}
            fetchCenters={props.fetchCenters}
            initialSelectedCenterId={props.initialSelectedCenterId}
          >
            <TreatmentsProvider
              initialTreatments={props.initialTreatments}
              fetchTreatments={props.fetchTreatments}
              initialMostRequested={props.initialMostRequested}
              fetchMostRequested={props.fetchMostRequested}
            >
              <BonusesProvider
                initialBonuses={props.initialBonuses}
                fetchBonuses={props.fetchBonuses}
              >
                <BeautyPartiesProvider
                  initialBeautyParties={props.initialBeautyParties}
                  fetchBeautyParties={props.fetchBeautyParties}
                >
                  <ProductsProvider
                    initialProducts={props.initialProducts}
                    fetchProducts={props.fetchProducts}
                    initialBestSellers={props.initialBestSellers}
                    fetchBestSellers={props.fetchBestSellers}
                  >
                    <HomeHighlightsProvider
                      initialHighlights={props.initialHighlights}
                      fetchHighlights={props.fetchHighlights}
                    >
                      <CartProvider>
                        <div
                          id="top"
                          class="flex min-h-dvh flex-col bg-[#eeeeee] pb-[calc(4.25rem+env(safe-area-inset-bottom))] text-[#111111] lg:pb-0"
                        >
                          <DesktopHeader
                            onBookClick={props.onBookClick}
                            onAccountClick={props.onAccountClick}
                          />
                          <main class="flex-1">{props.children}</main>
                          <DesktopFooter />
                          <MobileBottomBar
                            onBookClick={props.onBookClick}
                            onAccountClick={props.onAccountClick}
                          />
                          <CartDrawer onCheckoutClick={props.onCheckoutClick} />
                        </div>
                      </CartProvider>
                    </HomeHighlightsProvider>
                  </ProductsProvider>
                </BeautyPartiesProvider>
              </BonusesProvider>
            </TreatmentsProvider>
          </CentersProvider>
        </AuthProvider>
      </LocaleProvider>
    </SeoProvider>
  );
}
