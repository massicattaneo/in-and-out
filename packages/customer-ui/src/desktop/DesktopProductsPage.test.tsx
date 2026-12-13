import type { AuthMeResponse, PublicProduct } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopProductCategoryPage } from "./DesktopProductCategoryPage";
import { DesktopProductDetailPage } from "./DesktopProductDetailPage";
import { DesktopProductsPage } from "./DesktopProductsPage";
import { DesktopShell } from "./DesktopShell";

const GUEST_PRODUCTS: PublicProduct[] = [
  {
    id: "PRD-84",
    brand: "Biologique Recherche",
    category: "Labios",
    position: 1,
    title: "Biologique Recherche: Biokiss",
    quantity: "15ml",
    priceRequiresAuth: true,
    description: "Bálsamo nutritivo, protector y reparador de labios.",
    photo: "/assets/images/promo-editorial.jpg",
    color: "",
    launchDate: 1583017200000,
    translations: {
      en: {
        brand: "Biologique Recherche",
        category: "Lips",
        title: "Biologique Recherche: Biokiss",
        quantity: "15ml",
        description: "Nourishing, protective, and repairing lip balm.",
      },
    },
  },
  {
    id: "PRD-129",
    brand: "Natura Bisse",
    category: "Serum",
    position: 2,
    title: "Natura Bisse: C+C Vitamin Complex",
    quantity: "30ml",
    price: 94,
    promoPrice: 79,
    promotionTitle: "Semana Antioxidante",
    priceRequiresAuth: false,
    description: "<p>Sérum altamente concentrado con vitamina&nbsp;C.</p>",
    photo: "/assets/images/product-serum.jpg",
    color: "",
    launchDate: 1583017200000,
    translations: {
      en: {
        brand: "Natura Bissé",
        category: "Serums",
        title: "Natura Bissé: C+C Vitamin Complex",
        quantity: "30ml",
        description: "Highly concentrated vitamin C antioxidant serum.",
      },
    },
  },
  {
    id: "PRD-1",
    brand: "In&out",
    category: "Desmaquillante",
    position: 3,
    title: "In&out: Agua Micelar Desmaquillante",
    quantity: "250ml",
    price: 18,
    priceRequiresAuth: false,
    description: "Agua micelar con agua termal y extracto de orquídea.",
    photo: "/assets/images/treatment-facial.jpg",
    color: "",
    launchDate: 1583017200000,
  },
  {
    id: "PRD-127",
    brand: "Natura Bisse",
    category: "Crema",
    position: 4,
    title: "Natura Bisse: C+C Vitamin Cream",
    quantity: "75ml",
    price: 85,
    priceRequiresAuth: false,
    description: "Crema reafirmante antioxidante para piel seca.",
    photo: "/assets/images/product-serum.jpg",
    color: "",
    launchDate: 1583017200000,
    translations: {
      en: {
        brand: "Natura Bissé",
        category: "Cream",
        title: "Natura Bissé: C+C Vitamin Cream",
        quantity: "75ml",
        description: "Firming antioxidant cream for dry skin.",
      },
    },
  },
  {
    id: "PRD-164",
    brand: "Ancient and Brave",
    category: "Nutri cosmetica",
    position: 5,
    title: "Ancient and Brave: Naked Collagyn for Body",
    quantity: "250g",
    price: 49,
    priceRequiresAuth: false,
    description: "Colágeno vegano con MCT, MSM y vitamina C.",
    photo: "/assets/images/treatment-body.jpg",
    color: "",
    launchDate: 1583017200000,
  },
  {
    id: "PRD-128",
    brand: "Natura Bisse",
    category: "Crema",
    position: 6,
    title: "Natura Bisse: C+C Vitamin Fluid",
    quantity: "50ml",
    price: 76,
    priceRequiresAuth: false,
    description: "Fluido ligero antioxidante.",
    photo: "/assets/images/product-serum.jpg",
    color: "",
    launchDate: 1583017200000,
  },
];

const TOP_FIVE = [
  GUEST_PRODUCTS[1]!,
  GUEST_PRODUCTS[0]!,
  GUEST_PRODUCTS[2]!,
  GUEST_PRODUCTS[3]!,
  GUEST_PRODUCTS[4]!,
];

const AUTH_PRODUCTS: PublicProduct[] = GUEST_PRODUCTS.map((p) =>
  p.id === "PRD-84" ? { ...p, price: 54.37 } : p,
);

const AUTH_STATE: AuthMeResponse = {
  authenticated: true,
  user: {
    id: "user-1",
    email: "lucia@example.com",
    name: "Lucia",
    surname: "Gomez",
    phone: null,
    role: "customer",
    emailVerified: true,
    legacyUserId: null,
    preferredLocale: "es",
    notifications: null,
  },
  providers: { google: false, apple: false, facebook: false },
};

describe("DesktopProductsPage + DesktopProductCategoryPage + DesktopProductDetailPage", () => {
  it("renders top 5 best sellers, navigates brands & product details, hides Biologique Recherche prices for guests, and translates ES->EN", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/productos" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialCenters={[]}
            initialProducts={GUEST_PRODUCTS}
            initialBestSellers={TOP_FIVE}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/productos" component={DesktopProductsPage} />
        <Route path="/es/productos/:categorySlug" component={DesktopProductCategoryPage} />
        <Route
          path="/es/productos/:categorySlug/:productSlug"
          component={DesktopProductDetailPage}
        />
        <Route path="/en/products" component={DesktopProductsPage} />
        <Route path="/en/products/:categorySlug" component={DesktopProductCategoryPage} />
        <Route
          path="/en/products/:categorySlug/:productSlug"
          component={DesktopProductDetailPage}
        />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Productos cosméticos/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Los 5 más vendidos/i }))
      .toBeVisible();

    // Top 5 cards are rendered; PRD-128 (position 6) is not in TOP_FIVE
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Natura Bisse: C+C Vitamin Complex" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Biologique Recherche: Biokiss" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Natura Bisse: C+C Vitamin Fluid" }))
      .not.toBeInTheDocument();

    // Legacy HTML markup is stripped
    await expect
      .element(screen.getByText("Sérum altamente concentrado con vitamina C."))
      .toBeVisible();

    // Biologique Recherche shows "Consultar precio" CTA instead of a price/add button
    await expect.element(screen.getByRole("link", { name: "Consultar precio" })).toBeVisible();

    // Add a non-restricted product to cart (79 € promo price)
    await screen.getByRole("button", { name: "Añadir" }).first().click();
    await expect.element(screen.getByRole("dialog", { name: "Tu cesta" })).toBeVisible();
    await expect
      .element(screen.getByRole("dialog", { name: "Tu cesta" }).getByText("79 €").first())
      .toBeVisible();
    await screen.getByRole("button", { name: "Close", exact: true }).click();

    // Navigate to Biologique Recherche brand category page and verify members-only banner
    await screen.getByRole("link", { name: /Biologique Recherche\s+1 productos/i }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Biologique Recherche" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Iniciar sesión para ver precios/i }))
      .toBeVisible();

    // Navigate to Biokiss detail page as guest: price hidden, no JSON-LD offers
    await screen
      .getByRole("link", { name: /Biologique Recherche: Biokiss/i })
      .first()
      .click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Biologique Recherche: Biokiss" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Iniciar sesión para ver precios/i }))
      .toBeVisible();
    const guestJsonLd =
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent ??
      "";
    expect(guestJsonLd).toContain('"Product"');
    expect(guestJsonLd).not.toContain('"offers"');

    // Navigate to Natura Bissé brand subpage and open C+C Vitamin Complex detail page
    await screen.getByRole("link", { name: /Productos cosméticos/i }).click();
    await screen.getByRole("link", { name: /Natura Bisse\s+3 productos/i }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Natura Bisse" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Natura Bisse: C+C Vitamin Fluid" }))
      .toBeVisible();

    await screen
      .getByRole("link", { name: /Natura Bisse: C\+C Vitamin Complex/i })
      .first()
      .click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Natura Bisse: C+C Vitamin Complex" }))
      .toBeVisible();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toContain(
      "/es/productos/natura-bisse/natura-bisse-c-c-vitamin-complex",
    );

    // Switch to English -> translates URL and product content
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/products/natura-bisse/natura-bisse-c-c-vitamin-complex");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Natura Bissé: C+C Vitamin Complex" }))
      .toBeVisible();
    await expect
      .element(screen.getByText("Highly concentrated vitamin C antioxidant serum."))
      .toBeVisible();
  });

  it("displays Biologique Recherche prices and add-to-bag button when authenticated", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/productos/biologique-recherche/biologique-recherche-biokiss" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialAuth={AUTH_STATE}
            initialCenters={[]}
            initialProducts={AUTH_PRODUCTS}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/productos/:categorySlug/:productSlug"
          component={DesktopProductDetailPage}
        />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Biologique Recherche: Biokiss" }))
      .toBeVisible();
    await expect.element(screen.getByText("54,37 €")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Añadir" })).toBeVisible();
    const authJsonLd =
      document.head.querySelector('script#seo-jsonld[type="application/ld+json"]')?.textContent ??
      "";
    expect(authJsonLd).toContain('"offers"');
    expect(authJsonLd).toContain("54.37");
  });
});
