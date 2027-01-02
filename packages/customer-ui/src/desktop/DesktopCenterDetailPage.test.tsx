import type { PublicCenter, PublicTreatment } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopCenterDetailPage } from "./DesktopCenterDetailPage";
import { DesktopShell } from "./DesktopShell";

const SAMPLE_CENTERS: PublicCenter[] = [
  {
    id: "salitre",
    index: 0,
    label: "Salitre",
    color: "#cdfaff",
    address: "C. Salitre, 11, 29002 Málaga",
    phone: "951 131 460",
    mobile: "633 909 103",
    rooms: ["Indiba", "Faciales", "Cera"],
    google: {
      latitude: "36.7137894",
      longitude: "-4.4268794",
      placeId: "ChIJB7Rj8ZD3cg0R6eAKD3N_mD4",
      embedSrc: "",
    },
    weeklyHours: [{ dayOfWeek: 1, open: "09:30", close: "20:00" }],
  },
  {
    id: "portanueva",
    index: 1,
    label: "Puertanueva",
    color: "#e6ffd4",
    address: "C. Puerta Nueva, 9, 29005 Málaga",
    phone: "951 999 000",
    mobile: "600 000 000",
    rooms: ["Hilo", "Faciales"],
    google: {
      latitude: "36.722",
      longitude: "-4.424",
      placeId: "ChIJtest",
      embedSrc: "",
    },
    weeklyHours: [{ dayOfWeek: 1, open: "10:00", close: "20:00" }],
  },
];

const SAMPLE_TREATMENTS: PublicTreatment[] = [
  {
    id: "TRT-1",
    type: "Radiofrecuencia Indiba",
    title: "Indiba Facial",
    price: 70,
    position: 1,
    photo: "",
    description: "Reafirmación celular.",
    canBookOnline: true,
    averageDuration: 60,
    translations: {
      en: {
        type: "Indiba Radiofrequency",
        title: "Indiba Facial",
        description: "Cellular firming.",
      },
    },
  },
];

describe("DesktopCenterDetailPage", () => {
  it("renders Málaga Local SEO metadata, BeautySalon JSON-LD, treatments, and switches cleanly to EN", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/centros/salitre" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell initialCenters={SAMPLE_CENTERS} initialTreatments={SAMPLE_TREATMENTS}>
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/centros/:centerSlug" component={DesktopCenterDetailPage} />
        <Route path="/en/studios/:centerSlug" component={DesktopCenterDetailPage} />
      </MemoryRouter>
    ));

    await expect
      .element(
        screen.getByRole("heading", {
          level: 1,
          name: /In&Out Salitre · Centro de Belleza en Málaga/i,
        }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Radiofrecuencia Indiba/i }))
      .toHaveAttribute("href", "/es/tratamientos/radiofrecuencia-indiba");
    await expect
      .element(screen.getByRole("link", { name: /In&Out Puertanueva/i }))
      .toHaveAttribute("href", "/es/centros/puertanueva");

    expect(document.title).toContain("Salitre");
    expect(document.title).toContain("Málaga");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain(
      "/es/centros/salitre",
    );
    expect(
      document.head.querySelector('link[rel="alternate"][hreflang="en"]')?.getAttribute("href"),
    ).toContain("/en/studios/salitre");

    const jsonLd =
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent ??
      "";
    expect(jsonLd).toContain('"BeautySalon"');
    expect(jsonLd).toContain('"BreadcrumbList"');
    expect(jsonLd).toContain('"FAQPage"');
    expect(jsonLd).toContain('"29002"');

    // Switch language to English -> navigates to /en/studios/salitre
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/studios/salitre");
    await expect
      .element(
        screen.getByRole("heading", {
          level: 1,
          name: /In&Out Salitre · Beauty Salon in Málaga/i,
        }),
      )
      .toBeVisible();
  });

  it("resolves the puertanueva SEO slug to the legacy portanueva studio record", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/centros/puertanueva" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell initialCenters={SAMPLE_CENTERS} initialTreatments={SAMPLE_TREATMENTS}>
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/centros/:centerSlug" component={DesktopCenterDetailPage} />
      </MemoryRouter>
    ));

    await expect
      .element(
        screen.getByRole("heading", {
          level: 1,
          name: /In&Out Puertanueva · Centro de Belleza en Málaga/i,
        }),
      )
      .toBeVisible();
  });
});
