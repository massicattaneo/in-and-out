import type { PublicBonus, PublicCenter, PublicTreatment } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { DesktopGiftPage } from "./DesktopGiftPage";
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
    rooms: ["Cera"],
    google: {
      latitude: "36.7137894",
      longitude: "-4.4268794",
      placeId: "p0",
      embedSrc: "",
    },
    weeklyHours: [{ dayOfWeek: 1, open: "09:30", close: "20:00" }],
  },
];

const SAMPLE_TREATMENTS: PublicTreatment[] = [
  {
    id: "TRT-47",
    type: "Depilación con Hilo",
    title: "Cejas con hilo",
    price: 12,
    position: 1,
    photo: "",
    description: "Diseño milimétrico de cejas con hilo.",
    translations: {
      en: {
        type: "Threading",
        title: "Eyebrow threading",
        description: "Precise eyebrow threading.",
      },
    },
    canBookOnline: true,
    averageDuration: 20,
  },
  {
    id: "TRT-10",
    type: "Radiofrecuencia Indiba",
    title: "Ritual Facial Indiba",
    price: 85,
    promoPrice: 70,
    promotionTitle: "Promo Indiba",
    position: 2,
    photo: "",
    description: "Reafirmación facial proiónica.",
    canBookOnline: true,
    averageDuration: 60,
  },
];

const loadSampleCenters = async () => SAMPLE_CENTERS;
const loadSampleTreatments = async () => SAMPLE_TREATMENTS;
const SAMPLE_BONUSES: PublicBonus[] = [
  {
    id: "TAR-28",
    position: 1,
    title: "Hilo Cejas (10 sesiones)",
    description: "Bono 10 sesiones cejas con hilo.",
    price: 80,
    regularPrice: 120,
    credit: 0,
    totalSessions: 10,
    treatments: [{ id: "TRT-47", quantity: 10 }],
  },
];
const loadSampleBonuses = async () => SAMPLE_BONUSES;

describe("DesktopGiftPage", () => {
  it("guides the user through credit, treatments, recipient name, multi-page preview, PDF link, and adding to cart", async () => {
    window.localStorage.removeItem("inandout.create-gift");

    const history = createMemoryHistory();
    history.set({ value: "/es/regala-belleza" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell fetchCenters={loadSampleCenters} fetchTreatments={loadSampleTreatments}>
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route path="/es/regala-belleza" component={DesktopGiftPage} />
          <Route path="/en/gift-beauty" component={DesktopGiftPage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Crea tu tarjeta regalo/i }))
      .toBeVisible();

    // Step 1: Select 50 € credit and add Cejas con hilo
    await screen.getByRole("button", { name: "50 €", exact: true }).click();
    await screen.getByRole("button", { name: /Añadir Cejas con hilo/i }).click();

    // Increment quantity of selected treatment from 1 -> 2 (50 + 12*2 = 74 €)
    await screen.getByRole("button", { name: "Add one Cejas con hilo" }).click();
    await expect.element(screen.getByText("74 €").first()).toBeVisible();

    await screen.getByRole("button", { name: /Siguiente/i }).click();

    // Step 2: Enter recipient name and dedication
    const nameInput = screen.getByLabelText(/Nombre del destinatario/i);
    await nameInput.fill("Lucía Fernández");
    const dedicationInput = screen.getByLabelText(/Dedicatoria personal/i);
    await dedicationInput.fill("Feliz cumpleaños");

    await screen.getByRole("button", { name: /Siguiente/i }).click();

    // Step 3: Interactive 3-page preview (Cover + Credit + Treatment) + PDF link
    await expect.element(screen.getByText("Página 1 de 3")).toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Abrir PDF en otra pestaña/i }).first())
      .toHaveAttribute(
        "href",
        expect.stringContaining("http://localhost:4000/api/gift-pdf/preview?"),
      );

    await screen.getByRole("button", { name: /Siguiente/i }).click();
    await expect.element(screen.getByText("Página 2 de 3")).toBeVisible();

    await screen.getByRole("button", { name: /Siguiente/i }).click();
    await expect.element(screen.getByText("Página 3 de 3")).toBeVisible();

    // Add gift card to bag and verify CartDrawer opens with gift + Ver PDF link
    await screen
      .getByRole("button", { name: /Añadir a la cesta/i })
      .first()
      .click();
    await expect.element(screen.getByRole("dialog", { name: "Tu cesta" })).toBeVisible();
    await expect.element(screen.getByText("Regalo para Lucía Fernández")).toBeVisible();
    await expect.element(screen.getByRole("link", { name: /Ver PDF/i })).toBeVisible();

    // Switch language to EN -> navigates to /en/gift-beauty
    await screen.getByRole("button", { name: "Close", exact: true }).click();
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/gift-beauty");
  });

  it("automatically applies matching bonus pack discounts when 10 treatments are added to a gift", async () => {
    window.localStorage.removeItem("inandout.create-gift");

    const history = createMemoryHistory();
    history.set({ value: "/es/regala-belleza" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              fetchCenters={loadSampleCenters}
              fetchTreatments={loadSampleTreatments}
              fetchBonuses={loadSampleBonuses}
            >
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route path="/es/regala-belleza" component={DesktopGiftPage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Crea tu tarjeta regalo/i }))
      .toBeVisible();

    // Add TRT-47 (12 € each) 10 times -> 120 € regular, 80 € with Hilo Cejas (10 sesiones)
    const addBtn = screen.getByRole("button", { name: /Añadir Cejas con hilo/i });
    for (let i = 0; i < 10; i += 1) {
      await addBtn.click();
    }

    await expect.element(screen.getByText(/Descuento por bono: −40 €/i)).toBeVisible();
    await expect.element(screen.getByText("Hilo Cejas (10 sesiones)").first()).toBeVisible();
    await expect.element(screen.getByText("80 €").first()).toBeVisible();

    // Complete steps and verify discounted gift price in CartDrawer
    await screen.getByRole("button", { name: /Siguiente/i }).click();
    await screen.getByLabelText(/Nombre del destinatario/i).fill("Elena");
    await screen.getByRole("button", { name: /Siguiente/i }).click();
    await screen
      .getByRole("button", { name: /Añadir a la cesta/i })
      .first()
      .click();

    await expect.element(screen.getByRole("dialog", { name: "Tu cesta" })).toBeVisible();
    await expect.element(screen.getByText("Regalo para Elena")).toBeVisible();
    await expect
      .element(screen.getByRole("dialog", { name: "Tu cesta" }).getByText("80 €").first())
      .toBeVisible();
  });
});
