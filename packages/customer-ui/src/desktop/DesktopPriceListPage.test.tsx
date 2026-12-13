import type { PublicBeautyParty, PublicBonus, PublicTreatment } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopBonusDetailPage } from "./DesktopBonusDetailPage";
import { DesktopPriceListPage } from "./DesktopPriceListPage";
import { DesktopShell } from "./DesktopShell";

const MOCK_TREATMENTS: PublicTreatment[] = [
  {
    id: "TRT-001",
    type: "Depilación con Hilo",
    title: "Diseño de cejas con hilo",
    price: 15,
    promoPrice: 12,
    position: 1,
    photo: "",
    description: "Diseño personalizado de cejas.",
    canBookOnline: true,
    averageDuration: 20,
    translations: {
      en: {
        type: "Threading",
        title: "Eyebrow threading & shaping",
        description: "Bespoke brow shaping.",
      },
    },
  },
  {
    id: "TRT-002",
    type: "Faciales",
    title: "Higiene facial profunda",
    price: 65,
    position: 2,
    photo: "",
    description: "Limpieza facial completa.",
    canBookOnline: true,
    averageDuration: 60,
    translations: {
      en: {
        type: "Facials",
        title: "Deep cleansing facial",
        description: "Complete facial cleansing.",
      },
    },
  },
];

const MOCK_BONUSES: PublicBonus[] = [
  {
    id: "TAR-001",
    position: 1,
    title: "Bono 5 sesiones Indiba",
    price: 250,
    credit: 250,
    regularPrice: 300,
    totalSessions: 5,
    description: "Pack ahorro 5 sesiones.",
    treatments: [
      {
        id: "TRT-002",
        quantity: 5,
        title: "Higiene facial profunda",
        type: "Faciales",
      },
    ],
    translations: {
      en: {
        title: "5-Session Indiba Pack",
        description: "Save on 5 sessions.",
      },
    },
  },
];

const MOCK_PARTIES: PublicBeautyParty[] = [
  {
    id: "BEA-001",
    title: "Beauty Party Basic",
    price: 39,
    description: "Celebración con amigas.",
    photo: "",
    translations: {
      en: {
        title: "Basic Beauty Party",
        description: "Celebration with friends.",
      },
    },
  },
];

describe("DesktopPriceListPage", () => {
  it("renders live treatments, bonuses, and beauty parties with search, filters, ES/EN switch, footer link, and search pill", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/tarifa-de-precios" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
            initialCenters={[]}
            initialTreatments={MOCK_TREATMENTS}
            initialMostRequested={[]}
            initialBonuses={MOCK_BONUSES}
            initialBeautyParties={MOCK_PARTIES}
            initialGalleryPhotos={[]}
            showWelcomeModal={false}
            showFeedbackModal={false}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/tarifa-de-precios" component={DesktopPriceListPage} />
        <Route path="/en/price-list" component={DesktopPriceListPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Tarifa de precios/i }))
      .toBeVisible();
    await expect.element(screen.getByText("Diseño de cejas con hilo")).toBeVisible();
    await expect.element(screen.getByText("Higiene facial profunda")).toBeVisible();
    await expect.element(screen.getByText("Bono 5 sesiones Indiba")).toBeVisible();
    await expect.element(screen.getByText("Beauty Party Basic")).toBeVisible();

    // Footer links to /es/tarifa-de-precios
    await expect
      .element(
        screen.getByRole("contentinfo").getByRole("link", { name: /^Tarifa de precios$/i }),
      )
      .toHaveAttribute("href", "/es/tarifa-de-precios");

    // Opening header search shows both Galería de fotos and Tarifa de precios pills
    await screen.getByRole("button", { name: /Buscar tratamientos/i }).click();
    await expect
      .element(screen.getByRole("banner").getByRole("link", { name: /Tarifa de precios/i }))
      .toHaveAttribute("href", "/es/tarifa-de-precios");

    // Smart multi-token search syncs to ?q= query string and matches across title + category
    const searchInput = screen.getByRole("searchbox", { name: /Filtrar por tratamiento/i });
    await searchInput.fill("cejas hilo");
    await expect.element(screen.getByText("Diseño de cejas con hilo")).toBeVisible();
    await expect.element(screen.getByText("Higiene facial profunda")).not.toBeInTheDocument();
    expect(history.get()).toContain("q=cejas");

    // Filter to Beauty Party and switch locale preserving query string
    await searchInput.fill("Beauty Party");
    await expect.element(screen.getByText("Beauty Party Basic")).toBeVisible();
    await expect.element(screen.getByText("Higiene facial profunda")).not.toBeInTheDocument();

    // Switch locale ES -> EN
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toMatch(/^\/en\/price-list\?q=Beauty(\+|%20)Party$/);
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Price list/i }))
      .toBeVisible();
    await expect.element(screen.getByText("Basic Beauty Party")).toBeVisible();
  });

  it("navigates to DesktopBonusDetailPage from price list and switches ES/EN bonus slug cleanly", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/tarifa-de-precios" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
            initialCenters={[]}
            initialTreatments={MOCK_TREATMENTS}
            initialMostRequested={[]}
            initialBonuses={MOCK_BONUSES}
            initialBeautyParties={MOCK_PARTIES}
            initialGalleryPhotos={[]}
            showWelcomeModal={false}
            showFeedbackModal={false}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/tarifa-de-precios" component={DesktopPriceListPage} />
        <Route path="/es/bonos/:bonusSlug" component={DesktopBonusDetailPage} />
        <Route path="/en/packs/:bonusSlug" component={DesktopBonusDetailPage} />
      </MemoryRouter>
    ));

    await screen.getByRole("link", { name: "Bono 5 sesiones Indiba" }).click();
    expect(history.get()).toBe("/es/bonos/bono-5-sesiones-indiba");

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Bono 5 sesiones Indiba/i }))
      .toBeVisible();
    await expect.element(screen.getByText("×5")).toBeVisible();

    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/packs/5-session-indiba-pack");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /5-Session Indiba Pack/i }))
      .toBeVisible();
  });
});
