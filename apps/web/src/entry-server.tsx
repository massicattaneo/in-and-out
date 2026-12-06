import { createApiClient } from "@in-and-out/api-client";
import { renderSeoHeadTags, type SeoCollector } from "@in-and-out/customer-ui";
import { generateHydrationScript, renderToStringAsync } from "solid-js/web";
import { App } from "./app";

export interface RenderOptions {
  headers?: Headers;
}

export async function render(
  url?: string,
  options?: RenderOptions,
): Promise<{ head: string; html: string }> {
  const apiBaseUrl =
    process.env.API_URL ??
    process.env.VITE_API_URL ??
    import.meta.env.VITE_API_URL ??
    "http://localhost:4000";
  const cookie = options?.headers?.get("cookie");
  const apiClient = createApiClient({
    baseUrl: apiBaseUrl,
    getHeaders: cookie ? () => ({ cookie }) : undefined,
  });

  let routeUrl = "/es";
  let siteOrigin = "";
  if (url) {
    const parsed = new URL(url, "http://localhost");
    routeUrl = `${parsed.pathname}${parsed.search}`;
    if (url.startsWith("http://") || url.startsWith("https://")) {
      siteOrigin = parsed.origin;
    }
  }

  const seoCollector: SeoCollector = {
    current: null,
    siteOrigin,
  };

  const html = await renderToStringAsync(() => (
    <App apiBaseUrl={apiBaseUrl} apiClient={apiClient} url={routeUrl} seoCollector={seoCollector} />
  ));
  const seoHead = seoCollector.current
    ? renderSeoHeadTags(seoCollector.current, seoCollector.siteOrigin)
    : "";
  const hydration = generateHydrationScript();
  const head = seoHead ? `${seoHead}\n    ${hydration}` : hydration;
  return { head, html };
}
