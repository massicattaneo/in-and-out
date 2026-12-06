import { createApiClient, type ApiClient } from "@in-and-out/api-client";
import {
  CustomerPlatformProvider,
  DesktopHomePage,
  DesktopShell,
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
  const apiClient =
    props.apiClient ??
    createApiClient({
      baseUrl: props.apiBaseUrl ?? import.meta.env.VITE_API_URL ?? "http://localhost:4000",
    });

  const resolvedUrl =
    props.url ??
    (!isServer && typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : "/es");

  return (
    <CustomerPlatformProvider adapter={{ platform: "web", apiClient }}>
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
        <Route path="/es/tratamientos" component={DesktopTreatmentsPage} />
        <Route path="/es/tratamientos/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/es/tratamientos/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="/en" component={DesktopHomePage} />
        <Route path="/en/treatments" component={DesktopTreatmentsPage} />
        <Route path="/en/treatments/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/en/treatments/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="*" component={() => <Navigate href="/es" />} />
      </Router>
    </CustomerPlatformProvider>
  );
}
