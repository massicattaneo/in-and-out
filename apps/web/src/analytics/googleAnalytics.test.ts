import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GA_MEASUREMENT_ID,
  isLocalAnalyticsHost,
  renderGoogleAnalyticsHeadTags,
  resolveGaMeasurementId,
  trackGoogleAnalyticsPageView,
} from "./googleAnalytics";

describe("googleAnalytics", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults to the In&Out GA4 measurement ID and validates overrides", () => {
    expect(resolveGaMeasurementId()).toBe(DEFAULT_GA_MEASUREMENT_ID);
    expect(resolveGaMeasurementId("G-8P63BGDQ7B")).toBe("G-8P63BGDQ7B");
    expect(resolveGaMeasurementId("g-abc123")).toBe("G-ABC123");
    expect(resolveGaMeasurementId("")).toBeNull();
    expect(resolveGaMeasurementId("off")).toBeNull();
    expect(resolveGaMeasurementId("false")).toBeNull();
    expect(resolveGaMeasurementId("invalid-id")).toBeNull();
  });

  it("identifies local hosts vs production domains", () => {
    expect(isLocalAnalyticsHost("localhost")).toBe(true);
    expect(isLocalAnalyticsHost("127.0.0.1")).toBe(true);
    expect(isLocalAnalyticsHost("::1")).toBe(true);
    expect(isLocalAnalyticsHost("inandout.local")).toBe(true);
    expect(isLocalAnalyticsHost("www.inandoutbelleza.es")).toBe(false);
    expect(isLocalAnalyticsHost("inandoutbelleza.es")).toBe(false);
  });

  it("renders standard GA4 gtag.js script tags for SSR head", () => {
    const html = renderGoogleAnalyticsHeadTags("G-8P63BGDQ7B");
    expect(html).toContain("https://www.googletagmanager.com/gtag/js?id=G-8P63BGDQ7B");
    expect(html).toContain('gtag("config","G-8P63BGDQ7B")');
    expect(renderGoogleAnalyticsHeadTags(null)).toBe("");
  });

  it("sends GA4 page_view on production host and skips localhost", () => {
    const gtag = vi.fn();

    vi.stubGlobal("document", { title: "Tratamientos · In&Out Belleza" });
    vi.stubGlobal("window", {
      location: { hostname: "localhost", href: "http://localhost:3000/es/tratamientos" },
      gtag,
    });
    trackGoogleAnalyticsPageView({
      measurementId: "G-8P63BGDQ7B",
      path: "/es/tratamientos",
    });
    expect(gtag).not.toHaveBeenCalled();

    vi.stubGlobal("window", {
      location: {
        hostname: "www.inandoutbelleza.es",
        href: "https://www.inandoutbelleza.es/es/tratamientos",
      },
      gtag,
    });
    trackGoogleAnalyticsPageView({
      measurementId: "G-8P63BGDQ7B",
      path: "/es/tratamientos",
    });
    expect(gtag).toHaveBeenCalledWith("event", "page_view", {
      page_path: "/es/tratamientos",
      page_title: "Tratamientos · In&Out Belleza",
      page_location: "https://www.inandoutbelleza.es/es/tratamientos",
      send_to: "G-8P63BGDQ7B",
    });
  });
});
