import type {
  HomeHighlights,
  PublicBeautyParty,
  PublicCenter,
  PublicTreatment,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { DesktopHomePage } from "./DesktopHomePage";
import { DesktopShell } from "./DesktopShell";
import { getCenterNextOpeningLabel, getMadridDateStr } from "./centerHelpers";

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
      .element(screen.getByRole("link", { name: /Trabaja con nosotros/i }))
      .toHaveAttribute("href", "/es/trabaja-con-nosotros");
    await expect
      .element(screen.getByRole("link", { name: /Política de privacidad/i }))
      .toHaveAttribute("href", "/es/privacidad");
    await expect
      .element(screen.getByRole("link", { name: /Términos y condiciones/i }))
      .toHaveAttribute("href", "/es/terminos-y-condiciones");
    await expect
      .element(screen.getByRole("banner").getByRole("link", { name: /Beauty Parties/i }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Cejas con hilo" }))
      .not.toBeInTheDocument();

    await expect.element(screen.getByRole("button", { name: "Salitre" })).toBeVisible();

    // Selecting a center in the header dropdown updates the bottom center section and URL query
    await screen
      .getByRole("banner")
      .getByRole("button", { name: /Centros/i })
      .click();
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

  it("renders only the active promotion while keeping the view-all news link", async () => {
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
      .not.toBeInTheDocument();
    await expect
      .element(
        screen.getByRole("heading", { level: 3, name: "Extensiones de pestañas pelo a pelo" }),
      )
      .not.toBeInTheDocument();

    await expect
      .element(screen.getByRole("link", { name: /Ver todas las novedades/i }))
      .toHaveAttribute("href", "/es/novedades");
    await expect.element(screen.getByText("Promo · -20%")).toBeVisible();
    await expect.element(screen.getByText("72 €")).toBeVisible();
  });

  it("renders a recent news card from the past month alongside the active promotion", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es" });
    const recentDateMs = Date.now() - 5 * 24 * 60 * 60 * 1000;

    const sampleHighlights: HomeHighlights = {
      promotions: [
        {
          id: "PROM-136",
          title: "Booster VipO2 Biologique Recherche",
          description: "<p>Tratamiento desintoxicante y reoxigenante de cabina.</p>",
          photo: "",
          from: Date.now() - 86_400_000,
          to: Date.now() + 10 * 86_400_000,
          discountPercent: 20,
          price: 72,
          originalPrice: 90,
          targetKind: "treatment",
          targetId: "TRT-128",
        },
      ],
      news: [
        {
          id: "NOV-99",
          title: "Nuevo Ritual Luminosidad",
          description: "<p>Novedad recién llegada a nuestros centros.</p>",
          photo: "",
          date: recentDateMs,
        },
      ],
    };

    const loadRecentHighlights = async () => sampleHighlights;

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            fetchCenters={loadSampleCenters}
            fetchTreatments={loadSampleTreatments}
            fetchHighlights={loadRecentHighlights}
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
      .element(screen.getByRole("heading", { level: 3, name: "Nuevo Ritual Luminosidad" }))
      .toBeVisible();
  });

  it("renders 3 latest news when no promotions are active and opens news detail modal", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const sampleHighlights: HomeHighlights = {
      promotions: [],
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

    await screen.getByRole("button", { name: "Leer más" }).first().click();
    const newsDialog = screen.getByRole("dialog", { name: "Laminado de cejas Elan" });
    await expect.element(newsDialog).toBeVisible();
    await expect
      .element(newsDialog.getByText("Descubre unas cejas definidas y naturales."))
      .toBeVisible();
  });

  it("links the first specialty card on the home page to Depilación con Hilo even when other threading-group categories have more items", async () => {
    const treatments: PublicTreatment[] = [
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
        id: "TRT-80",
        type: "Depilación con Cera",
        title: "Piernas completas",
        price: 25,
        position: 2,
        photo: "",
        description: "",
        canBookOnline: true,
        averageDuration: 30,
      },
      {
        id: "TRT-81",
        type: "Depilación con Cera",
        title: "Axilas",
        price: 10,
        position: 3,
        photo: "",
        description: "",
        canBookOnline: true,
        averageDuration: 15,
      },
    ];

    const loadSpecialtyTreatments = async () => treatments;
    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell fetchCenters={loadSampleCenters} fetchTreatments={loadSpecialtyTreatments}>
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("link", { name: /Depilación con Hilo & Mirada/i }))
      .toHaveAttribute("href", "/es/tratamientos/depilacion-con-hilo");
    await expect.element(screen.getByRole("link", { name: /Crear tarjeta regalo/i })).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: /Añadir cheque 80 €/i }))
      .not.toBeInTheDocument();
  });

  it("renders beauty parties mosaic images from database photos", async () => {
    const parties: PublicBeautyParty[] = [
      {
        id: "BEA-1",
        title: "Pack Basic",
        description: "<p>Ritual grupal</p>",
        price: 50,
        photo: "/google/drive/beautyparties/desktop.packbasic.jpg",
      },
      {
        id: "BEA-2",
        title: "Pack Make up Party",
        description: "<p>Maquillaje y cóctel</p>",
        price: 60,
        photo: "/google/drive/beautyparties/desktop.makupparty.jpg",
      },
      {
        id: "BEA-3",
        title: "Pack Star",
        description: "<p>Experiencia completa</p>",
        price: 80,
        photo: "/google/drive/beautyparties/desktop.packstar.jpg",
      },
    ];

    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const screen = render(() => (
      <CustomerPlatformProvider
        adapter={{ platform: "web", apiBaseUrl: "https://api.example.test" }}
      >
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              fetchCenters={loadSampleCenters}
              fetchTreatments={loadSampleTreatments}
              initialBeautyParties={parties}
            >
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route path="/es" component={DesktopHomePage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect
      .element(screen.getByRole("img", { name: "Pack Basic" }))
      .toHaveAttribute(
        "src",
        "https://api.example.test/google/drive/beautyparties/desktop.packbasic.jpg",
      );
    await expect
      .element(screen.getByRole("img", { name: "Pack Make up Party" }))
      .toHaveAttribute(
        "src",
        "https://api.example.test/google/drive/beautyparties/desktop.makupparty.jpg",
      );
    await expect
      .element(screen.getByRole("img", { name: "Pack Star" }))
      .toHaveAttribute(
        "src",
        "https://api.example.test/google/drive/beautyparties/desktop.packstar.jpg",
      );
  });

  it("shows centers as closed on the home page when today matches a studio closure", async () => {
    const todayStr = getMadridDateStr();
    const allWeekHours = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      open: "09:30",
      close: "20:00",
    }));
    const centersWithHoliday: PublicCenter[] = SAMPLE_CENTERS.map((center) =>
      center.id === "salitre"
        ? {
            ...center,
            weeklyHours: allWeekHours,
            closures: [
              {
                from: todayStr,
                to: todayStr,
                type: "bankHoliday",
                description: "Festivo local",
              },
            ],
          }
        : { ...center, weeklyHours: allWeekHours },
    );
    const loadCentersWithHoliday = async () => centersWithHoliday;

    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            fetchCenters={loadCentersWithHoliday}
            fetchTreatments={loadSampleTreatments}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    await expect.element(screen.getByText(/Cerrado hoy · Festivo local/i)).toBeVisible();
    await expect.element(screen.getByText("Cerrado").first()).toBeVisible();

    const expectedNextOpening = getCenterNextOpeningLabel(centersWithHoliday[0]!, "es");
    expect(expectedNextOpening).toMatch(/^Abre /);
    await expect.element(screen.getByText(expectedNextOpening!).first()).toBeVisible();
  });

  it("renders English promotion title and description on /en when translations.en is present", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/en" });

    const sampleHighlights: HomeHighlights = {
      promotions: [
        {
          id: "PROM-139",
          title: "3D Collagen Shock de Natura Bissè",
          description: "<p>Promoción especial por solo 60 €.</p>",
          photo: "",
          from: 1796079600000,
          to: 1798757999999,
          translations: {
            en: {
              title: "3D Collagen Shock by Natura Bissé",
              description: "<p>Special promotion for just €60.</p>",
            },
          },
          discountPercent: 14,
          price: 60,
          originalPrice: 70,
          targetKind: "treatment",
          targetId: "TRT-102",
        },
      ],
      news: [],
    };
    const loadTranslatedPromo = async () => sampleHighlights;

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            fetchCenters={loadSampleCenters}
            fetchTreatments={loadSampleTreatments}
            fetchHighlights={loadTranslatedPromo}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/en" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 3, name: "3D Collagen Shock by Natura Bissé" }))
      .toBeVisible();
    await expect.element(screen.getByText("Special promotion for just €60.")).toBeVisible();
  });
});
