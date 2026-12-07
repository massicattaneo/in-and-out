import { createApiClient, type ApiClient } from "@in-and-out/api-client";
import {
  CustomerPlatformProvider,
  DesktopAccountPage,
  DesktopAuthPage,
  DesktopBeautyPartiesPage,
  DesktopBeautyPartyDetailPage,
  DesktopBonusesPage,
  DesktopBookingPage,
  DesktopCareersPage,
  DesktopGiftCardPage,
  DesktopGiftPage,
  DesktopHomePage,
  DesktopNewsDetailPage,
  DesktopNewsPage,
  DesktopPrivacyPage,
  DesktopProductCategoryPage,
  DesktopProductDetailPage,
  DesktopProductsPage,
  DesktopShell,
  DesktopTermsPage,
  DesktopTreatmentCategoryPage,
  DesktopTreatmentDetailPage,
  DesktopTreatmentsPage,
  detectLocaleFromPath,
  type SeoCollector,
} from "@in-and-out/customer-ui";
import { Navigate, Route, Router } from "@solidjs/router";
import { isServer } from "solid-js/web";

export interface AppProps {
  apiBaseUrl?: string;
  apiClient?: ApiClient;
  url?: string;
  seoCollector?: SeoCollector;
}

function extractCenterFromUrl(url?: string): string | null {
  if (!url) return null;
  const parsed = new URL(url, "http://localhost");
  const center = parsed.searchParams.get("centro");
  return center?.trim() ? center.trim() : null;
}

export function App(props: AppProps = {}) {
  const resolvedApiBaseUrl =
    props.apiBaseUrl ?? import.meta.env.VITE_API_URL ?? "http://localhost:4000";

  const apiClient =
    props.apiClient ??
    createApiClient({
      baseUrl: resolvedApiBaseUrl,
    });

  const resolvedUrl =
    props.url ??
    (!isServer && typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : "/es");

  return (
    <CustomerPlatformProvider
      adapter={{ platform: "web", apiBaseUrl: resolvedApiBaseUrl, apiClient }}
    >
      <Router
        url={props.url}
        root={(routeProps) => (
          <DesktopShell
            initialLocale={detectLocaleFromPath(resolvedUrl)}
            initialSelectedCenterId={extractCenterFromUrl(resolvedUrl)}
            seoCollector={props.seoCollector}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/" component={() => <Navigate href="/es" />} />
        <Route path="/es" component={DesktopHomePage} />
        <Route path="/es/bonos" component={DesktopBonusesPage} />
        <Route path="/es/acceso" component={DesktopAuthPage} />
        <Route path="/es/reservar" component={DesktopBookingPage} />
        <Route path="/es/mi-cuenta" component={DesktopAccountPage} />
        <Route path="/es/regala-belleza" component={DesktopGiftPage} />
        <Route path="/es/mi-tarjeta-regalo/:id" component={DesktopGiftCardPage} />
        <Route path="/es/tratamientos" component={DesktopTreatmentsPage} />
        <Route path="/es/tratamientos/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/es/tratamientos/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="/es/productos" component={DesktopProductsPage} />
        <Route path="/es/productos/:categorySlug" component={DesktopProductCategoryPage} />
        <Route
          path="/es/productos/:categorySlug/:productSlug"
          component={DesktopProductDetailPage}
        />
        <Route path="/es/beauty-parties" component={DesktopBeautyPartiesPage} />
        <Route path="/es/beauty-parties/:partySlug" component={DesktopBeautyPartyDetailPage} />
        <Route path="/es/novedades" component={DesktopNewsPage} />
        <Route path="/es/novedades/:newsSlug" component={DesktopNewsDetailPage} />
        <Route path="/es/trabaja-con-nosotros" component={DesktopCareersPage} />
        <Route path="/es/privacidad" component={DesktopPrivacyPage} />
        <Route path="/es/terminos-y-condiciones" component={DesktopTermsPage} />
        <Route path="/en" component={DesktopHomePage} />
        <Route path="/en/packs" component={DesktopBonusesPage} />
        <Route path="/en/login" component={DesktopAuthPage} />
        <Route path="/en/book" component={DesktopBookingPage} />
        <Route path="/en/account" component={DesktopAccountPage} />
        <Route path="/en/gift-beauty" component={DesktopGiftPage} />
        <Route path="/en/my-gift-card/:id" component={DesktopGiftCardPage} />
        <Route path="/en/treatments" component={DesktopTreatmentsPage} />
        <Route path="/en/treatments/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/en/treatments/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="/en/products" component={DesktopProductsPage} />
        <Route path="/en/products/:categorySlug" component={DesktopProductCategoryPage} />
        <Route
          path="/en/products/:categorySlug/:productSlug"
          component={DesktopProductDetailPage}
        />
        <Route path="/en/beauty-parties" component={DesktopBeautyPartiesPage} />
        <Route path="/en/beauty-parties/:partySlug" component={DesktopBeautyPartyDetailPage} />
        <Route path="/en/news" component={DesktopNewsPage} />
        <Route path="/en/news/:newsSlug" component={DesktopNewsDetailPage} />
        <Route path="/en/work-with-us" component={DesktopCareersPage} />
        <Route path="/en/privacy" component={DesktopPrivacyPage} />
        <Route path="/en/terms" component={DesktopTermsPage} />
        <Route path="*" component={() => <Navigate href="/es" />} />
      </Router>
    </CustomerPlatformProvider>
  );
}
