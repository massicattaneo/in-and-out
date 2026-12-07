import type {
  CheckoutOrderConfirmation,
  CheckoutQuoteResponse,
  PublicBeautyParty,
  PublicBonus,
  PublicProduct,
  PublicTreatment,
  SabadellCheckoutConfig,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { BeautyPartiesProvider } from "./beautyPartiesStore";
import { BonusesProvider } from "./bonusesStore";
import { CartProvider, type CartItem } from "./cartStore";
import { DesktopCheckoutPage } from "./DesktopCheckoutPage";
import { LocaleProvider } from "./i18n";
import { ProductsProvider } from "./productsStore";
import { TreatmentsProvider } from "./treatmentsStore";

const ENABLED_CONFIG: SabadellCheckoutConfig = {
  enabled: true,
  jetId: "jet_test_123",
  iframeUrl: "https://api.paycomet.com/gateway/paycomet.jetiframe.js",
  freeShippingThresholdEur: 60,
  shippingFeeEur: 6,
  testMode: true,
};

const PRODUCT_CART_ITEM: CartItem = {
  id: "PRD-201",
  kind: "product",
  title: { es: "Gel Limpiador", en: "Cleansing Gel" },
  price: 40,
  quantity: 1,
};

const TREATMENT_CART_ITEM: CartItem = {
  id: "TRT-101",
  kind: "treatment",
  title: { es: "Higiene Facial", en: "Facial Cleansing" },
  price: 50,
  quantity: 1,
};

describe("DesktopCheckoutPage", () => {
  it("renders empty bag state when cart has no items", async () => {
    window.localStorage.removeItem("inandout.cart.v1");
    const history = createMemoryHistory();
    history.set({ value: "/es/cesta" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(props) => (
            <LocaleProvider initialLocale="es">
              <CartProvider>{props.children}</CartProvider>
            </LocaleProvider>
          )}
        >
          <Route
            path="/es/cesta"
            component={() => <DesktopCheckoutPage initialConfig={ENABLED_CONFIG} />}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText("Tu cesta está vacía")).toBeVisible();
  });

  it("enables Sabadell payment only when email, Spanish shipping, and terms are valid for products", async () => {
    const productQuote: CheckoutQuoteResponse = {
      items: [
        {
          id: "PRD-201",
          kind: "product",
          title: "Gel Limpiador",
          quantity: 1,
          unitPriceCents: 4000,
          lineTotalCents: 4000,
        },
      ],
      gifts: [],
      hasProducts: true,
      requiresAuth: false,
      productsSubtotalCents: 4000,
      subtotalCents: 4000,
      bundleDiscountCents: 0,
      shippingCents: 600,
      freeShippingThresholdCents: 6000,
      totalCents: 4600,
      currency: "EUR",
    };

    const history = createMemoryHistory();
    history.set({ value: "/es/cesta" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(props) => (
            <LocaleProvider initialLocale="es">
              <CartProvider initialItems={[PRODUCT_CART_ITEM]}>{props.children}</CartProvider>
            </LocaleProvider>
          )}
        >
          <Route
            path="/es/cesta"
            component={() => (
              <DesktopCheckoutPage initialConfig={ENABLED_CONFIG} initialQuote={productQuote} />
            )}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText("¿Ya tienes cuenta en In&Out Belleza?")).toBeVisible();
    await expect.element(screen.getByText("2. Dirección de envío")).toBeVisible();
    await expect.element(screen.getByText("46 €", { exact: true })).toBeVisible();

    const payButton = screen.getByRole("button", { name: /Pagar 46 € con Sabadell/i });
    await expect.element(payButton).toBeDisabled();

    await screen.getByLabelText(/Correo electrónico/i).fill("lucia@example.com");
    await screen.getByLabelText(/Nombre y apellidos/i).fill("Lucía Fernández");
    await screen.getByLabelText(/Teléfono de contacto/i).fill("611223344");
    await screen.getByLabelText(/Dirección completa/i).fill("Calle Salitre 11");
    await screen.getByLabelText(/Población/i).fill("Málaga");
    await screen.getByLabelText(/Código postal/i).fill("29002");

    // Clicking the terms button opens an in-page modal instead of leaving checkout
    await screen.getByRole("button", { name: /Términos y condiciones de venta/i }).click();
    const termsDialog = screen.getByRole("dialog", { name: /Términos y condiciones/i });
    await expect.element(termsDialog).toBeVisible();
    await expect.element(termsDialog.getByText(/HIDIME BELLEZA S\.L\./i).first()).toBeVisible();
    await termsDialog.getByRole("button", { name: /Aceptar términos/i }).click();
    await expect.element(termsDialog).not.toBeInTheDocument();
    await expect.element(screen.getByRole("checkbox")).toBeChecked();

    await expect.element(payButton).toBeEnabled();

    const jetIdInput = document.querySelector<HTMLInputElement>('input[data-paycomet="jetID"]');
    expect(jetIdInput?.value).toBe("jet_test_123");
    const checkoutPayloadInput = document.querySelector<HTMLInputElement>(
      'input[name="checkoutPayload"]',
    );
    const parsedPayload = JSON.parse(checkoutPayloadInput?.value ?? "{}");
    expect(parsedPayload.expectedTotalCents).toBe(4600);
    expect(parsedPayload.sendTo.cap).toBe("29002");
  });

  it("hides shipping section for digital treatments/gifts and supports English confirmation state", async () => {
    const treatmentQuote: CheckoutQuoteResponse = {
      items: [
        {
          id: "TRT-101",
          kind: "treatment",
          title: "Higiene Facial",
          quantity: 1,
          unitPriceCents: 5000,
          lineTotalCents: 5000,
        },
      ],
      gifts: [],
      hasProducts: false,
      requiresAuth: false,
      productsSubtotalCents: 0,
      subtotalCents: 5000,
      bundleDiscountCents: 0,
      shippingCents: 0,
      freeShippingThresholdCents: 6000,
      totalCents: 5000,
      currency: "EUR",
    };

    const confirmedOrder: CheckoutOrderConfirmation = {
      orderId: "641f447ae6e56816dae57099",
      amountCents: 5000,
      currency: "EUR",
      payed: true,
      email: "lucia@example.com",
      created: "2026-12-07T11:00:00.000Z",
      timestamp: 1765105200000,
      hasProducts: false,
      items: [{ id: "TRT-101", title: "Higiene Facial", quantity: 1 }],
      gifts: [
        {
          id: "641f447ae6e56816dae57099-0",
          index: 0,
          name: "Ana",
          amountEur: 50,
          creditEur: 50,
          treatmentsCount: 0,
        },
      ],
    };

    const history = createMemoryHistory();
    history.set({ value: "/en/checkout" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(props) => (
            <LocaleProvider initialLocale="en">
              <CartProvider initialItems={[TREATMENT_CART_ITEM]}>{props.children}</CartProvider>
            </LocaleProvider>
          )}
        >
          <Route
            path="/en/checkout"
            component={() => (
              <DesktopCheckoutPage initialConfig={ENABLED_CONFIG} initialQuote={treatmentQuote} />
            )}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText("Already have an In&Out Belleza account?")).toBeVisible();
    await expect.element(screen.getByText("1. Contact details")).toBeVisible();
    await expect.element(screen.getByText("2. Shipping address")).not.toBeInTheDocument();

    const confirmHistory = createMemoryHistory();
    confirmHistory.set({
      value: "/en/checkout?status=ok&orderId=641f447ae6e56816dae57099&token=abc",
    });
    const loadConfirmedOrder = async () => confirmedOrder;

    const confirmScreen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={confirmHistory}
          root={(props) => (
            <LocaleProvider initialLocale="en">
              <CartProvider initialItems={[TREATMENT_CART_ITEM]}>{props.children}</CartProvider>
            </LocaleProvider>
          )}
        >
          <Route
            path="/en/checkout"
            component={() => (
              <DesktopCheckoutPage
                initialConfig={ENABLED_CONFIG}
                confirmOrder={loadConfirmedOrder}
              />
            )}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(confirmScreen.getByText("Thank you for your purchase!")).toBeVisible();
    await expect.element(confirmScreen.getByText(/Total paid: 50 €/i)).toBeVisible();
    await expect
      .element(confirmScreen.getByRole("link", { name: /Open digital gift card/i }))
      .toHaveAttribute("href", "/en/my-gift-card/641f447ae6e56816dae57099-0");
  });

  it("loads catalog items directly from ?addCart=ID1|ID2, replaces prior cart, and strips addCart param", async () => {
    window.localStorage.removeItem("inandout.cart.v1");

    const catalogTreatments: PublicTreatment[] = [
      {
        id: "TRT-101",
        type: "Facial",
        title: "Higiene Facial",
        price: 50,
        position: 1,
        photo: "",
        description: "Higiene facial completa.",
        canBookOnline: true,
        averageDuration: 60,
      },
    ];
    const catalogProducts: PublicProduct[] = [
      {
        id: "PRD-201",
        brand: "Skeyndor",
        category: "Limpieza",
        position: 1,
        title: "Gel Limpiador",
        quantity: "200ml",
        price: 40,
        priceRequiresAuth: false,
        description: "Gel facial.",
        photo: "",
        color: "",
        launchDate: 1583017200000,
      },
    ];
    const catalogBonuses: PublicBonus[] = [
      {
        id: "TAR-25",
        position: 1,
        title: "Bono Hilo Cejas",
        description: "5 sesiones.",
        price: 45,
        regularPrice: 55,
        credit: 0,
        totalSessions: 5,
        treatments: [],
      },
    ];
    const catalogParties: PublicBeautyParty[] = [
      {
        id: "BEA-2",
        title: "Pack Basic Party",
        description: "<ul><li><p>Manicura</p></li></ul>",
        price: 70,
        photo: "",
      },
    ];

    const history = createMemoryHistory();
    history.set({ value: "/es/cesta?addCart=TRT-101|PRD-201|TAR-25|BEA-2" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(props) => (
            <LocaleProvider initialLocale="es">
              <TreatmentsProvider initialTreatments={catalogTreatments}>
                <ProductsProvider initialProducts={catalogProducts}>
                  <BonusesProvider initialBonuses={catalogBonuses}>
                    <BeautyPartiesProvider initialBeautyParties={catalogParties}>
                      <CartProvider
                        initialItems={[
                          {
                            id: "TRT-OLD",
                            kind: "treatment",
                            title: { es: "Tratamiento Anterior", en: "Old Treatment" },
                            price: 25,
                            quantity: 1,
                          },
                        ]}
                      >
                        {props.children}
                      </CartProvider>
                    </BeautyPartiesProvider>
                  </BonusesProvider>
                </ProductsProvider>
              </TreatmentsProvider>
            </LocaleProvider>
          )}
        >
          <Route
            path="/es/cesta"
            component={() => <DesktopCheckoutPage initialConfig={ENABLED_CONFIG} />}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText("Higiene Facial")).toBeVisible();
    await expect.element(screen.getByText("Gel Limpiador")).toBeVisible();
    await expect.element(screen.getByText("Bono Hilo Cejas")).toBeVisible();
    await expect.element(screen.getByText("Pack Basic Party")).toBeVisible();
    await expect.element(screen.getByText("Tratamiento Anterior")).not.toBeInTheDocument();
    expect(history.get()).toBe("/es/cesta");
  });

  it("stacks repeated ?addCart IDs after async catalog loading and preserves existing cart for unknown IDs", async () => {
    window.localStorage.removeItem("inandout.cart.v1");

    const delayedTreatments = () =>
      new Promise<PublicTreatment[]>((resolve) => {
        setTimeout(() => {
          resolve([
            {
              id: "TRT-101",
              type: "Facial",
              title: "Higiene Facial",
              price: 50,
              position: 1,
              photo: "",
              description: "Higiene facial completa.",
              canBookOnline: true,
              averageDuration: 60,
            },
          ]);
        }, 25);
      });

    const history = createMemoryHistory();
    history.set({ value: "/es/cesta?addCart=TRT-101|TRT-101" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(props) => (
            <LocaleProvider initialLocale="es">
              <TreatmentsProvider fetchTreatments={delayedTreatments}>
                <CartProvider>{props.children}</CartProvider>
              </TreatmentsProvider>
            </LocaleProvider>
          )}
        >
          <Route
            path="/es/cesta"
            component={() => <DesktopCheckoutPage initialConfig={ENABLED_CONFIG} />}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText("Higiene Facial")).toBeVisible();
    await expect.element(screen.getByText("100 €").first()).toBeVisible();
    expect(history.get()).toBe("/es/cesta");
  });

  it("preserves existing cart when ?addCart IDs are unknown and strips stale query param", async () => {
    window.localStorage.removeItem("inandout.cart.v1");
    const unknownHistory = createMemoryHistory();
    unknownHistory.set({ value: "/es/cesta?addCart=MISSING-404" });
    const unknownScreen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={unknownHistory}
          root={(props) => (
            <LocaleProvider initialLocale="es">
              <TreatmentsProvider initialTreatments={[]}>
                <CartProvider initialItems={[TREATMENT_CART_ITEM]}>{props.children}</CartProvider>
              </TreatmentsProvider>
            </LocaleProvider>
          )}
        >
          <Route
            path="/es/cesta"
            component={() => <DesktopCheckoutPage initialConfig={ENABLED_CONFIG} />}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(unknownScreen.getByText("Higiene Facial")).toBeVisible();
    expect(unknownHistory.get()).toBe("/es/cesta");
  });
});
