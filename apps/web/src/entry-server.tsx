import { createApiClient } from "@in-and-out/api-client";
import { renderSeoHeadTags, type SeoCollector } from "@in-and-out/customer-ui/desktop/seo";
import { canonicalizePublicWebOrigin } from "@in-and-out/domain";
import { parsePreferredLocaleCookie } from "@in-and-out/domain/locale";
import { generateHydrationScript, renderToStringAsync } from "solid-js/web";
import { renderGoogleAnalyticsHeadTags, resolveGaMeasurementId } from "./analytics/googleAnalytics";
import { App } from "./app";

export interface RenderOptions {
  headers?: Headers;
  apiBaseUrl?: string;
  clientApiBaseUrl?: string;
  gaMeasurementId?: string;
  fetchImpl?: typeof fetch;
}

function resolveServerApiBaseUrl(explicitBaseUrl?: string): string {
  return (
    explicitBaseUrl ??
    process.env.API_URL ??
    process.env.VITE_API_URL ??
    import.meta.env.VITE_API_URL ??
    "http://localhost:4000"
  );
}

function buildForwardedHeaders(headers?: Headers): Record<string, string> {
  const forwardedHeaders: Record<string, string> = {};
  if (!headers) return forwardedHeaders;

  const cookie = headers.get("cookie");
  if (cookie) {
    forwardedHeaders.cookie = cookie;
  }

  const clientIp =
    headers.get("cf-connecting-ip") ?? headers.get("x-real-ip") ?? headers.get("x-forwarded-for");
  if (clientIp) {
    forwardedHeaders["x-forwarded-for"] = clientIp;
  }

  return forwardedHeaders;
}

function parseServerRequestUrl(url?: string): { routeUrl: string; siteOrigin: string } {
  if (!url) {
    return { routeUrl: "/es", siteOrigin: "" };
  }

  const parsed = new URL(url, "http://localhost");
  const routeUrl = `${parsed.pathname}${parsed.search}`;
  const isAbsoluteUrl = url.startsWith("http://") || url.startsWith("https://");
  return {
    routeUrl,
    siteOrigin: isAbsoluteUrl ? canonicalizePublicWebOrigin(parsed.origin) : "",
  };
}

function buildRenderHead(
  seoCollector: SeoCollector,
  clientApiBaseUrl?: string,
  explicitGaMeasurementId?: string,
): string {
  const seoHead = seoCollector.current
    ? renderSeoHeadTags(seoCollector.current, seoCollector.siteOrigin)
    : "";
  const apiBaseScript =
    clientApiBaseUrl !== undefined
      ? `<script>window.__INOUT_API_BASE__=${JSON.stringify(clientApiBaseUrl).replace(/</g, "\\u003c")};</script>`
      : "";
  const shouldInjectGa =
    explicitGaMeasurementId !== undefined || process.env.NODE_ENV === "production";
  const gaHead = shouldInjectGa
    ? renderGoogleAnalyticsHeadTags(resolveGaMeasurementId(explicitGaMeasurementId))
    : "";
  const hydration = generateHydrationScript();
  return [seoHead, gaHead, apiBaseScript, hydration].filter(Boolean).join("\n    ");
}

export async function render(
  url?: string,
  options?: RenderOptions,
): Promise<{ head: string; html: string }> {
  const apiBaseUrl = resolveServerApiBaseUrl(options?.apiBaseUrl);
  const forwardedHeaders = buildForwardedHeaders(options?.headers);
  const apiClient = createApiClient({
    baseUrl: apiBaseUrl,
    fetchImpl: options?.fetchImpl,
    getHeaders: Object.keys(forwardedHeaders).length > 0 ? () => forwardedHeaders : undefined,
  });

  const { routeUrl, siteOrigin } = parseServerRequestUrl(url);
  const seoCollector: SeoCollector = {
    current: null,
    siteOrigin,
  };
  const preferredLocale = parsePreferredLocaleCookie(options?.headers?.get("cookie")) ?? undefined;

  const html = await renderToStringAsync(() => (
    <App
      apiBaseUrl={apiBaseUrl}
      apiClient={apiClient}
      url={routeUrl}
      preferredLocale={preferredLocale}
      seoCollector={seoCollector}
    />
  ));
  const head = buildRenderHead(seoCollector, options?.clientApiBaseUrl, options?.gaMeasurementId);
  return { head, html };
}
