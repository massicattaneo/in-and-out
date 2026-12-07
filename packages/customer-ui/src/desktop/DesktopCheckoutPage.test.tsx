import type {
  CheckoutOrderConfirmation,
  CheckoutQuoteResponse,
  SabadellCheckoutConfig,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { CartProvider, type CartItem } from "./cartStore";
import { DesktopCheckoutPage } from "./DesktopCheckoutPage";
import { LocaleProvider } from "./i18n";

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
});
