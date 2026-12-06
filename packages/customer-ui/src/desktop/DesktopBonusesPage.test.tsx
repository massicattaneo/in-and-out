import type { PublicBonus, PublicTreatment } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopBonusesPage } from "./DesktopBonusesPage";
import { DesktopShell } from "./DesktopShell";
import { TreatmentCard } from "./TreatmentCard";

const SAMPLE_BONUSES: PublicBonus[] = [
  {
    id: "TAR-25",
    position: 1,
    title: "Hilo Cejas (5 sesiones)",
    description: "Bono de cinco sesiones de depilación con hilo de cejas.",
    translations: {
      en: {
        title: "Eyebrow Threading (5 sessions)",
        description: "Pack of five eyebrow threading sessions.",
      },
    },
    price: 40,
    regularPrice: 50,
    credit: 0,
    totalSessions: 5,
    treatments: [
      {
        id: "TRT-47",
        quantity: 5,
        title: "Diseño y depilación de cejas",
        type: "Depilación con Hilo",
        price: 10,
        photo: "",
        averageDuration: 20,
        translations: {
          en: {
            type: "Threading",
            title: "Eyebrow Shaping & Threading",
            description: "Precise eyebrow threading.",
          },
        },
      },
    ],
  },
  {
    id: "TAR-52",
    position: 2,
    title: "Ritual Facial Lifting Japonés Kobido",
    description:
      "<p>Un plan de 10 sesiones para revitalizar tu piel con la técnica ancestral Kobido.</p>",
    price: 500,
    credit: 0,
    totalSessions: 10,
    treatments: [
      {
        id: "TRT-111",
        quantity: 10,
        title: "Ritual Facial Kobido",
        type: "Faciales",
        price: 50,
        photo: "",
        averageDuration: 60,
        translations: {
          en: {
            type: "Facials",
            title: "Kobido Facial Ritual",
            description: "Japanese lifting massage.",
          },
        },
      },
    ],
  },
];

const loadSampleBonuses = async () => SAMPLE_BONUSES;

describe("DesktopBonusesPage", () => {
  it("renders database bonus packs, filters by category and search, switches locale, and adds packs to the cart", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/bonos" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell initialCenters={[]} initialTreatments={[]} fetchBonuses={loadSampleBonuses}>
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/bonos" component={DesktopBonusesPage} />
        <Route path="/en/packs" component={DesktopBonusesPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Bonos de belleza/i }))
      .toBeVisible();

    await expect.element(screen.getByText("2 bonos disponibles")).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Hilo Cejas (5 sesiones)" }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", { level: 3, name: "Ritual Facial Lifting Japonés Kobido" }),
      )
      .toBeVisible();

    // Savings and per-session price rendered accurately
    await expect.element(screen.getByText("-20%")).toBeVisible();
    await expect.element(screen.getByText("Ahorras 10 €")).toBeVisible();
    await expect.element(screen.getByText("8 € / sesión")).toBeVisible();

    // Filter by category pill
    await screen.getByRole("button", { name: "Faciales (1)" }).click();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Hilo Cejas (5 sesiones)" }))
      .not.toBeInTheDocument();
    await expect
      .element(
        screen.getByRole("heading", { level: 3, name: "Ritual Facial Lifting Japonés Kobido" }),
      )
      .toBeVisible();

    // Reset filter and filter by search query
    await screen.getByRole("button", { name: "Todos (2)" }).click();
    const searchInput = screen.getByPlaceholder(/Buscar bono o tratamiento/i);
    await searchInput.fill("Hilo");
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Hilo Cejas (5 sesiones)" }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", { level: 3, name: "Ritual Facial Lifting Japonés Kobido" }),
      )
      .not.toBeInTheDocument();

    // Add bonus pack to the bag
    await screen.getByRole("button", { name: "Añadir bono" }).click();
    await expect.element(screen.getByRole("dialog", { name: "Tu cesta" })).toBeVisible();
    await expect
      .element(screen.getByRole("dialog", { name: "Tu cesta" }).getByText("Bono"))
      .toBeVisible();
    await expect
      .element(screen.getByRole("dialog", { name: "Tu cesta" }).getByText("40 €").first())
      .toBeVisible();
    await screen.getByRole("button", { name: "Close", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "En tu cesta" })).toBeVisible();

    // Switch language to EN -> navigates to /en/packs
    await searchInput.fill("");
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/packs");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Treatment packs/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Eyebrow Threading (5 sessions)" }))
      .toBeVisible();
    await expect
      .element(screen.getByText("Pack of five eyebrow threading sessions."))
      .toBeVisible();
    await expect.element(screen.getByText("Eyebrow Shaping & Threading")).toBeVisible();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain(
      "/en/packs",
    );
    expect(
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent,
    ).toContain('"OfferCatalog"');
  });

  it("automatically applies bonus pack discount in CartDrawer when adding 5 individual treatments", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/bonos" });

    const threadingTreatment: PublicTreatment = {
      id: "TRT-47",
      type: "Depilación con Hilo",
      title: "Diseño y depilación de cejas",
      price: 10,
      position: 1,
      photo: "",
      description: "Diseño con hilo.",
      canBookOnline: true,
      averageDuration: 20,
    };

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialCenters={[]}
            initialTreatments={[threadingTreatment]}
            initialBonuses={SAMPLE_BONUSES}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/bonos"
          component={() => <TreatmentCard treatment={threadingTreatment} />}
        />
      </MemoryRouter>
    ));

    // Add treatment once -> opens CartDrawer at 10 €
    await screen.getByRole("button", { name: "Añadir" }).click();
    const dialog = screen.getByRole("dialog", { name: "Tu cesta" });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByText("10 €").first()).toBeVisible();

    // Increment quantity from 1 -> 5 inside CartDrawer -> triggers Hilo Cejas (5 sesiones) at 40 € (-10 €)
    const incBtn = dialog.getByRole("button", { name: "Increase quantity" });
    for (let i = 0; i < 4; i += 1) {
      await incBtn.click();
    }

    await expect.element(dialog.getByText("Descuento por bono")).toBeVisible();
    await expect.element(dialog.getByText("−10 €")).toBeVisible();
    await expect.element(dialog.getByText("Hilo Cejas (5 sesiones)")).toBeVisible();
    await expect.element(dialog.getByText("40 €")).toBeVisible();
  });
});
