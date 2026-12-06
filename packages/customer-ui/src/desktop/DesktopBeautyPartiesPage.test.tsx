import type { PublicBeautyParty } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopBeautyPartiesPage } from "./DesktopBeautyPartiesPage";
import { DesktopBeautyPartyDetailPage } from "./DesktopBeautyPartyDetailPage";
import { DesktopShell } from "./DesktopShell";

const SAMPLE_BEAUTY_PARTIES: PublicBeautyParty[] = [
  {
    id: "BEA-2",
    title: "Pack Basic",
    description:
      "<ul><li><p>Sesión de higiene y exfoliación facial a base de Microdermoabrasión con punta de diamante</p></li><li><p>Manicura permanente</p></li><li><p>Sesión de presoterapia</p></li></ul>",
    price: 50,
    photo: "/assets/images/beauty-party.jpg",
    translations: {
      en: {
        title: "Basic Pack",
        description:
          "<ul><li><p>Facial cleansing and exfoliation session with diamond-tip microdermabrasion</p></li><li><p>Gel polish manicure</p></li><li><p>Pressotherapy session</p></li></ul>",
      },
    },
  },
  {
    id: "BEA-1",
    title: "Pack Make up Party",
    description: "<ul><li><p>Automaquillaque</p></li><li><p>Manicura</p></li></ul>",
    price: 60,
    photo: "/assets/images/beauty-party.jpg",
    translations: {
      en: {
        title: "Make up Party Pack",
        description: "<ul><li><p>Self-makeup session</p></li><li><p>Manicure</p></li></ul>",
      },
    },
  },
  {
    id: "BEA-3",
    title: "Pack Star",
    description:
      "<ul><li><p>Diseño de cejas</p></li><li><p>Depilación de cejas con hilo</p></li><li><p>Depilación de labio superior con hilo</p></li><li><p>Sesión de rejuvenecimiento facial</p></li><li><p>Sesión de Presoterapia</p></li><li><p>Manicura permanente</p></li><li><p>Tinte de pestañas</p></li></ul>",
    price: 80,
    photo: "/assets/images/beauty-party.jpg",
    translations: {
      en: {
        title: "Star Pack",
        description:
          "<ul><li><p>Eyebrow shaping &amp; design</p></li><li><p>Eyebrow threading</p></li><li><p>Upper lip threading</p></li><li><p>Facial rejuvenation session</p></li><li><p>Pressotherapy session</p></li><li><p>Gel polish manicure</p></li><li><p>Eyelash tint</p></li></ul>",
      },
    },
  },
];

const loadSampleBeautyParties = async () => SAMPLE_BEAUTY_PARTIES;

describe("DesktopBeautyPartiesPage & DesktopBeautyPartyDetailPage", () => {
  it("renders database beauty parties, filters by search, switches ES/EN locale, and adds a package to the bag", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/beauty-parties" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialCenters={[]}
            initialTreatments={[]}
            initialBonuses={[]}
            initialProducts={[]}
            fetchBeautyParties={loadSampleBeautyParties}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/beauty-parties" component={DesktopBeautyPartiesPage} />
        <Route path="/en/beauty-parties" component={DesktopBeautyPartiesPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Beauty Parties/i }))
      .toBeVisible();

    await expect.element(screen.getByText("3 packs disponibles")).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Pack Basic" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Pack Make up Party" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Pack Star" }))
      .toBeVisible();

    // Filter by search query
    const searchInput = screen.getByPlaceholder(/Buscar pack o tratamiento incluido/i);
    await searchInput.fill("presoterapia");
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Pack Basic" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Pack Make up Party" }))
      .not.toBeInTheDocument();

    // Reset filter and add Pack Basic to the cart
    await searchInput.fill("");
    await screen.getByRole("button", { name: "Añadir pack" }).first().click();

    const dialog = screen.getByRole("dialog", { name: "Tu cesta" });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByText("Beauty Party").first()).toBeVisible();
    await expect.element(dialog.getByText("50 €").first()).toBeVisible();
    await screen.getByRole("button", { name: "Close", exact: true }).click();
    await expect.element(screen.getByRole("button", { name: "En tu cesta" })).toBeVisible();

    // Switch language to EN -> navigates to /en/beauty-parties
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/beauty-parties");
    await expect.element(screen.getByText("3 packages available")).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Basic Pack" }))
      .toBeVisible();
    await expect.element(screen.getByText("Gel polish manicure").first()).toBeVisible();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain(
      "/en/beauty-parties",
    );
    expect(
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent,
    ).toContain('"OfferCatalog"');
  });

  it("renders the beauty party detail page with all inclusions, translates slugs on locale switch, and shows other packages", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/beauty-parties/pack-star" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialCenters={[]}
            initialTreatments={[]}
            initialBonuses={[]}
            initialProducts={[]}
            initialBeautyParties={SAMPLE_BEAUTY_PARTIES}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/beauty-parties/:partySlug" component={DesktopBeautyPartyDetailPage} />
        <Route path="/en/beauty-parties/:partySlug" component={DesktopBeautyPartyDetailPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Pack Star" }))
      .toBeVisible();
    await expect.element(screen.getByText("Tinte de pestañas")).toBeVisible();
    await expect.element(screen.getByText("80 €").first()).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Otros packs Beauty Party/i }))
      .toBeVisible();

    // Switch to EN -> translates detail URL slug to /en/beauty-parties/star-pack
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/beauty-parties/star-pack");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Star Pack" }))
      .toBeVisible();
    await expect.element(screen.getByText("Eyelash tint")).toBeVisible();
    expect(
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent,
    ).toContain('"Service"');
  });
});
