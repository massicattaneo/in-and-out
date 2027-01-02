import type { PublicTreatment } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopShell } from "./DesktopShell";
import { DesktopTreatmentCategoryPage } from "./DesktopTreatmentCategoryPage";
import { DesktopTreatmentDetailPage } from "./DesktopTreatmentDetailPage";
import { DesktopTreatmentsPage } from "./DesktopTreatmentsPage";

const SAMPLE_TREATMENTS: PublicTreatment[] = [
  {
    id: "TRT-1",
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
    id: "TRT-2",
    type: "Biologique Recherche",
    title: "Ácido de frutas Biologique",
    price: 80,
    promoPrice: 68,
    promotionTitle: "Especial Biologique",
    position: 2,
    photo: "",
    description: "<p>Experimenta la frescura y&nbsp;luminosidad en tu piel.</p>",
    canBookOnline: true,
    averageDuration: 75,
  },
  {
    id: "TRT-3",
    type: "Faciales",
    title: "Higiene Facial Profunda",
    price: 55,
    position: 3,
    photo: "",
    description: "Limpieza completa adaptada a tu piel.",
    canBookOnline: true,
    averageDuration: 60,
  },
  {
    id: "TRT-4",
    type: "Radiofrecuencia Indiba",
    title: "Indiba Facial Deep Care",
    price: 70,
    position: 4,
    photo: "",
    description: "Reafirmación celular pro-iónica.",
    canBookOnline: true,
    averageDuration: 60,
  },
  {
    id: "TRT-5",
    type: "Masajes",
    title: "Masaje Relajante 50 min",
    price: 50,
    position: 5,
    photo: "",
    description: "Desconexión total.",
    canBookOnline: true,
    averageDuration: 50,
  },
  {
    id: "TRT-6",
    type: "Faciales",
    title: "Vitamin C Glow Facial",
    price: 65,
    position: 6,
    photo: "",
    description: "Aporte antioxidante intensivo.",
    translations: {
      en: {
        type: "Facials",
        title: "Vitamin C Glow Facial (EN)",
        description: "Intensive antioxidant radiance boost.",
      },
    },
    canBookOnline: true,
    averageDuration: 60,
  },
];

const TOP_FIVE = [
  SAMPLE_TREATMENTS[3]!,
  SAMPLE_TREATMENTS[0]!,
  SAMPLE_TREATMENTS[1]!,
  SAMPLE_TREATMENTS[4]!,
  SAMPLE_TREATMENTS[5]!,
];

describe("DesktopTreatmentsPage + DesktopTreatmentCategoryPage", () => {
  it("renders the top 5 most requested treatments and navigates into category subpages", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/tratamientos" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialCenters={[]}
            initialTreatments={SAMPLE_TREATMENTS}
            initialMostRequested={TOP_FIVE}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/tratamientos" component={DesktopTreatmentsPage} />
        <Route path="/es/tratamientos/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/es/tratamientos/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
        <Route path="/en/treatments" component={DesktopTreatmentsPage} />
        <Route path="/en/treatments/:categorySlug" component={DesktopTreatmentCategoryPage} />
        <Route
          path="/en/treatments/:categorySlug/:treatmentSlug"
          component={DesktopTreatmentDetailPage}
        />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Carta de tratamientos/i }))
      .toBeVisible();
    const promoSection = screen.getByRole("region", { name: /En promoción este mes/i });
    const topFiveSection = screen.getByRole("region", { name: /Los 5 más solicitados/i });
    await expect.element(promoSection).toBeVisible();
    await expect.element(topFiveSection).toBeVisible();
    await expect.element(promoSection.getByText(/Especial Biologique · -15%/i)).toBeVisible();
    await expect
      .element(promoSection.getByRole("heading", { level: 3, name: "Ácido de frutas Biologique" }))
      .toBeVisible();
    await expect.element(promoSection.getByText("68 €")).toBeVisible();
    await expect.element(promoSection.getByText("80 €")).toBeVisible();

    const promoEl = await promoSection.element();
    const topFiveEl = await topFiveSection.element();
    expect(
      Boolean(promoEl.compareDocumentPosition(topFiveEl) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);

    // Top 5 cards are displayed; TRT-3 (Higiene Facial Profunda) is not in TOP_FIVE
    await expect
      .element(topFiveSection.getByRole("heading", { level: 3, name: "Indiba Facial Deep Care" }))
      .toBeVisible();
    await expect
      .element(topFiveSection.getByRole("heading", { level: 3, name: "Vitamin C Glow Facial" }))
      .toBeVisible();
    await expect
      .element(topFiveSection.getByRole("heading", { level: 3, name: "Higiene Facial Profunda" }))
      .not.toBeInTheDocument();

    // Legacy HTML markup is stripped from descriptions
    await expect
      .element(topFiveSection.getByText("Experimenta la frescura y luminosidad en tu piel."))
      .toBeVisible();

    // Both "Reservar" and "Añadir" actions are visible; add a top-5 treatment to the cart
    await expect
      .element(topFiveSection.getByRole("button", { name: "Reservar" }).first())
      .toBeVisible();
    await topFiveSection.getByRole("button", { name: "Añadir" }).first().click();
    await expect.element(screen.getByRole("dialog", { name: "Tu cesta" })).toBeVisible();
    await expect
      .element(screen.getByRole("dialog", { name: "Tu cesta" }).getByText("70 €").first())
      .toBeVisible();
    await screen.getByRole("button", { name: "Close", exact: true }).click();
    await expect.element(topFiveSection.getByRole("button", { name: "En tu cesta" })).toBeVisible();

    // Navigate to the "Faciales" category subpage
    await screen.getByRole("link", { name: /Faciales\s+2 tratamientos/i }).click();

    await expect
      .element(
        screen.getByRole("heading", {
          level: 1,
          name: "Tratamientos Faciales y Limpieza Facial en Málaga",
        }),
      )
      .toBeVisible();
    expect(document.title).toContain("Málaga");
    expect(document.title).toContain("Desde 55 €");
    const categoryJsonLd =
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent ??
      "";
    expect(categoryJsonLd).toContain('"ItemList"');
    expect(categoryJsonLd).toContain('"BreadcrumbList"');
    expect(categoryJsonLd).toContain('"FAQPage"');
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Preguntas frecuentes/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Higiene Facial Profunda" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Vitamin C Glow Facial" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Cejas con hilo" }))
      .not.toBeInTheDocument();

    // Add a category treatment to the cart and verify combined subtotal (70 + 55 = 125 €)
    await screen.getByRole("button", { name: "Añadir" }).first().click();
    await expect.element(screen.getByRole("dialog", { name: "Tu cesta" })).toBeVisible();
    await expect
      .element(screen.getByRole("dialog", { name: "Tu cesta" }).getByText("125 €"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Close", exact: true }).click();

    // Click on a treatment to open its SEO detail page
    await screen.getByRole("link", { name: /Vitamin C Glow Facial/i }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Vitamin C Glow Facial" }))
      .toBeVisible();
    await expect.element(screen.getByText("Aporte antioxidante intensivo.")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Reservar" }).first()).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Añadir" }).first()).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Tratamientos relacionados/i }))
      .toBeVisible();

    expect(document.title).toContain("Vitamin C Glow Facial en Málaga");
    expect(document.title).toContain("65 €");
    expect(
      document.head.querySelector('meta[name="description"]')?.getAttribute("content"),
    ).toContain("Aporte antioxidante intensivo.");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain(
      "/es/tratamientos/faciales/vitamin-c-glow-facial",
    );
    expect(
      document.head.querySelector('link[rel="alternate"][hreflang="en"]')?.getAttribute("href"),
    ).toContain("/en/treatments/facials/vitamin-c-glow-facial-en");
    const detailJsonLd =
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent ??
      "";
    expect(detailJsonLd).toContain('"Service"');
    expect(detailJsonLd).toContain('"BreadcrumbList"');
    await expect
      .element(screen.getByRole("link", { name: "Salitre", exact: true }).first())
      .toHaveAttribute("href", "/es/centros/salitre");

    // Switch language to English -> navigates to /en/treatments/... and renders stored EN translation
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/treatments/facials/vitamin-c-glow-facial-en");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Vitamin C Glow Facial (EN)" }))
      .toBeVisible();
    await expect.element(screen.getByText("Intensive antioxidant radiance boost.")).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Related treatments/i }))
      .toBeVisible();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain(
      "/en/treatments/facials/vitamin-c-glow-facial-en",
    );
  });

  it("omits the promotional spotlight section when no treatment is on promo", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/tratamientos" });

    const nonPromoTreatments = SAMPLE_TREATMENTS.map((treatment) => ({
      ...treatment,
      promoPrice: undefined,
      promotionTitle: undefined,
    }));

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialCenters={[]}
            initialTreatments={nonPromoTreatments}
            initialMostRequested={nonPromoTreatments.slice(0, 5)}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/tratamientos" component={DesktopTreatmentsPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("region", { name: /Los 5 más solicitados/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("region", { name: /En promoción este mes/i }))
      .not.toBeInTheDocument();
  });

  it("uses database treatment photo URLs on category showcase cards with editorial fallback", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/tratamientos" });

    const treatmentsWithPhotos: PublicTreatment[] = [
      {
        ...SAMPLE_TREATMENTS[2]!,
        photo: "/uploads/tratamiento-faciales-hydrafacial-aquapure.png",
      },
      {
        ...SAMPLE_TREATMENTS[3]!,
        photo: "/google/drive/tratamientos/desktop.indibafacial.jpg",
      },
      {
        ...SAMPLE_TREATMENTS[0]!,
        photo: "",
      },
    ];

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialCenters={[]}
            initialTreatments={treatmentsWithPhotos}
            initialMostRequested={treatmentsWithPhotos}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/tratamientos" component={DesktopTreatmentsPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("img", { name: "Faciales" }))
      .toHaveAttribute("src", "/uploads/tratamiento-faciales-hydrafacial-aquapure.png");
    await expect
      .element(screen.getByRole("img", { name: "Radiofrecuencia Indiba" }))
      .toHaveAttribute("src", "/google/drive/tratamientos/desktop.indibafacial.jpg");
    await expect
      .element(screen.getByRole("img", { name: "Depilación con Hilo" }))
      .toHaveAttribute("src", "/assets/images/treatment-threading.jpg");
  });
});
