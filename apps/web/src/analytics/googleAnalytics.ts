/**
 * Google Analytics 4 (`gtag.js`) integration for `apps/web` SSR + Solid Router SPA navigations.
 * Uses the legacy site's GA4 Measurement ID (`G-8P63BGDQ7B`) by default, injects the official
 * tag in production SSR `<head>`, and tracks subsequent client-side route transitions without
 * polluting analytics from `localhost` development or test runs.
 */

export const DEFAULT_GA_MEASUREMENT_ID = "G-8P63BGDQ7B";

const VALID_GA4_ID_RE = /^G-[A-Z0-9]+$/i;
const DISABLED_VALUES = new Set(["", "off", "false", "none", "0"]);

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function readEnvMeasurementId(): string | undefined {
  const serverEnv =
    typeof process !== "undefined" && process.env
      ? (process.env.GA_MEASUREMENT_ID ?? process.env.VITE_GA_MEASUREMENT_ID)
      : undefined;
  if (serverEnv !== undefined) return serverEnv;

  const viteEnv = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_GA_MEASUREMENT_ID;
  return viteEnv;
}

function isDevAnalyticsForced(): boolean {
  const serverFlag =
    typeof process !== "undefined" && process.env ? process.env.VITE_GA_ENABLE_IN_DEV : undefined;
  if (serverFlag === "true") return true;
  return (
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_GA_ENABLE_IN_DEV ===
    "true"
  );
}

/** Resolves and validates the GA4 Measurement ID, or returns `null` when explicitly disabled/invalid. */
export function resolveGaMeasurementId(explicitId?: string): string | null {
  const raw = explicitId !== undefined ? explicitId : readEnvMeasurementId();
  if (raw === undefined) return DEFAULT_GA_MEASUREMENT_ID;
  const trimmed = raw.trim();
  if (DISABLED_VALUES.has(trimmed.toLowerCase())) return null;
  return VALID_GA4_ID_RE.test(trimmed) ? trimmed.toUpperCase() : null;
}

/** Returns true for local development / loopback hostnames where production GA4 should stay silent. */
export function isLocalAnalyticsHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local")
  );
}

/** Renders the official Google Analytics 4 `<script>` tags for SSR `<head>` injection. */
export function renderGoogleAnalyticsHeadTags(measurementId: string | null): string {
  if (!measurementId || !VALID_GA4_ID_RE.test(measurementId)) return "";
  const safeId = encodeURIComponent(measurementId);
  const jsonId = JSON.stringify(measurementId).replace(/</g, "\\u003c");
  return [
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${safeId}"></script>`,
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments);}window.gtag=gtag;gtag("js",new Date());gtag("config",${jsonId});</script>`,
  ].join("\n    ");
}

function shouldTrackInBrowser(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (isDevAnalyticsForced()) return true;
  return !isLocalAnalyticsHost(window.location.hostname);
}

/** Idempotently initializes `gtag.js` in the browser when SSR head injection was not used. */
export function ensureGoogleAnalyticsLoaded(measurementId: string | null): boolean {
  if (!measurementId || !VALID_GA4_ID_RE.test(measurementId)) return false;
  if (!shouldTrackInBrowser()) return false;

  const existingScript = document.querySelector<HTMLScriptElement>(
    `script[src*="googletagmanager.com/gtag/js"]`,
  );
  if (existingScript) {
    return true;
  }

  window.dataLayer = window.dataLayer || [];
  window.gtag =
    window.gtag ||
    function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);

  window.gtag("js", new Date());
  window.gtag("config", measurementId);
  return true;
}

export interface TrackPageViewParams {
  measurementId: string | null;
  path: string;
  title?: string;
  location?: string;
}

/** Sends a GA4 `page_view` event for client-side Solid Router navigations. */
export function trackGoogleAnalyticsPageView(params: TrackPageViewParams): void {
  const { measurementId, path } = params;
  if (!measurementId || !VALID_GA4_ID_RE.test(measurementId)) return;
  if (!shouldTrackInBrowser()) return;
  if (typeof window.gtag !== "function") return;

  window.gtag("event", "page_view", {
    page_path: path,
    page_title: params.title ?? document.title,
    page_location: params.location ?? window.location.href,
    send_to: measurementId,
  });
}
