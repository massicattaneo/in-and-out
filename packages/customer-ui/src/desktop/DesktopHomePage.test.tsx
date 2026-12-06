import type { HomeHighlights, PublicCenter, PublicTreatment } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopHomePage } from "./DesktopHomePage";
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
    rooms: ["Cera", "Faciales"],
    google: {
      latitude: "36.7137894",
      longitude: "-4.4268794",
      placeId: "ChIJB7Rj8ZD3cg0R6eAKD3N_mD4",
      embedSrc: "",
    },
    weeklyHours: [{ dayOfWeek: 1, open: "09:30", close: "20:00" }],
  },
  {
    id: "buenaventura",
    index: 2,
    label: "Buenaventura",
    color: "#ffcdcd",
    address: "C. Prta Buenaventura, 4, 29008 Málaga",
    phone: "951 387 919",
    mobile: "695 685 291",
    rooms: ["Microblading", "Faciales"],
    google: {
      latitude: "36.723974",
      longitude: "-4.420582",
      placeId: "ChIJncIbQTX3cg0RYv19-GiRmJ4",
      embedSrc: "",
    },
    weeklyHours: [{ dayOfWeek: 1, open: "10:00", close: "20:00" }],
  },
];

const loadSampleCenters = async () => SAMPLE_CENTERS;

const SAMPLE_TREATMENTS: PublicTreatment[] = [
  {
    id: "TRT-47",
    type: "Depilación con Hilo",
    title: "Cejas con hilo",
    price: 12,
    position: 1,
    photo: "",
    description: "Diseño milimétrico de cejas con hilo.",
    canBookOnline: true,
    averageDuration: 20,
  },
  {
    id: "TRT-10",
    type: "Biologique Recherche",
    title: "Higiene Facial Biologique",
    price: 75,
    promoPrice: 65,
    promotionTitle: "Especial Biologique",
    position: 2,
    photo: "",
    description: "Limpieza e hidratación profunda.",
    canBookOnline: true,
    averageDuration: 75,
  },
];

const loadSampleTreatments = async () => SAMPLE_TREATMENTS;

describe("DesktopHomePage + DesktopShell", () => {
  it("switches between Spanish and English, renders centers and treatments, and opens CartDrawer when adding a product", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell fetchCenters={loadSampleCenters} fetchTreatments={loadSampleTreatments}>
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es" component={DesktopHomePage} />
        <Route path="/en" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /BELLEZA DE PRECISIÓN/i }))
      .toBeVisible();

    await expect
      .element(screen.getByRole("link", { name: /Ver todas las novedades/i }))
      .toHaveAttribute("href", "/es/novedades");
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Nuestras especialidades/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Ver carta de tratamientos/i }))
      .toHaveAttribute("href", "/es/tratamientos");
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Cejas con hilo" }))
      .not.toBeInTheDocument();

    await expect.element(screen.getByRole("button", { name: "Salitre" })).toBeVisible();

    // Selecting a center in the header dropdown updates the bottom center section and URL query
    await screen.getByRole("button", { name: /Centros/i }).click();
    await screen
      .getByRole("banner")
      .getByRole("link", { name: /Buenaventura/i })
      .click();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Buenaventura" }))
      .toBeVisible();
    expect(window.location.search).toContain("centro=buenaventura");

    await screen.getByRole("button", { name: "Salitre" }).click();
    await expect.element(screen.getByRole("heading", { level: 3, name: "Salitre" })).toBeVisible();
    expect(window.location.search).toContain("centro=salitre");

    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toContain("/en");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /PRECISION BEAUTY/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /View full treatment menu/i }))
      .toHaveAttribute("href", "/en/treatments");
    await expect
      .element(screen.getByRole("link", { name: /View all news/i }))
      .toHaveAttribute("href", "/en/news");

    const addButtons = screen.getByRole("button", { name: "Add to bag" });
    await addButtons.first().click();

    await expect.element(screen.getByRole("dialog", { name: "Your bag" })).toBeVisible();
    await expect.element(screen.getByText("Proceed to checkout")).toBeVisible();
  });

  it("renders 1 active promotion and 2 latest news from DB highlights and opens news detail modal", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const sampleHighlights: HomeHighlights = {
      promotions: [
        {
          id: "PROM-136",
          title: "Booster VipO2 Biologique Recherche",
          description: "<p>Tratamiento desintoxicante y reoxigenante de cabina.</p>",
          photo: "",
          from: 1790000000000,
          to: 1799000000000,
          discountPercent: 20,
          price: 72,
          originalPrice: 90,
          targetKind: "treatment",
          targetId: "TRT-128",
        },
      ],
      news: [
        {
          id: "NOV-49",
          title: "Laminado de cejas Elan",
          description:
            "<h1>Laminado de cejas Elan</h1><p>Descubre unas cejas definidas y naturales.</p>",
          photo: "",
          date: 1717065452022,
        },
        {
          id: "NOV-48",
          title: "Extensiones de pestañas pelo a pelo",
          description: "<p>Pestañas diseñadas a medida.</p>",
          photo: "",
          date: 1705077141310,
        },
      ],
    };
    const loadSampleHighlights = async () => sampleHighlights;

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            fetchCenters={loadSampleCenters}
            fetchTreatments={loadSampleTreatments}
            fetchHighlights={loadSampleHighlights}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    await expect
      .element(
        screen.getByRole("heading", { level: 3, name: "Booster VipO2 Biologique Recherche" }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Laminado de cejas Elan" }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", { level: 3, name: "Extensiones de pestañas pelo a pelo" }),
      )
      .toBeVisible();

    await expect.element(screen.getByText("Promo · -20%")).toBeVisible();
    await expect.element(screen.getByText("72 €")).toBeVisible();

    await screen.getByRole("button", { name: "Leer más" }).first().click();
    const newsDialog = screen.getByRole("dialog", { name: "Laminado de cejas Elan" });
    await expect.element(newsDialog).toBeVisible();
    await expect
      .element(newsDialog.getByText("Descubre unas cejas definidas y naturales."))
      .toBeVisible();
  });

  it("renders 3 latest news when no promotions are active", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const sampleHighlights: HomeHighlights = {
      promotions: [],
      news: [
        {
          id: "NOV-49",
          title: "Laminado de cejas Elan",
          description: "<p>Cejas perfectas.</p>",
          photo: "",
          date: 1717065452022,
        },
        {
          id: "NOV-48",
          title: "Extensiones de pestañas pelo a pelo",
          description: "<p>Pestañas a medida.</p>",
          photo: "",
          date: 1705077141310,
        },
        {
          id: "NOV-47",
          title: "DiarioSur habla de nosotras",
          description: "<p>Tercer centro en Málaga.</p>",
          photo: "",
          date: 1690365178847,
        },
      ],
    };
    const loadSampleNewsOnly = async () => sampleHighlights;

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            fetchCenters={loadSampleCenters}
            fetchTreatments={loadSampleTreatments}
            fetchHighlights={loadSampleNewsOnly}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Laminado de cejas Elan" }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", { level: 3, name: "Extensiones de pestañas pelo a pelo" }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "DiarioSur habla de nosotras" }))
      .toBeVisible();
  });
});
