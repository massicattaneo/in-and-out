import type { ApiClient } from "@in-and-out/api-client";
import type { AuthSessionUser, CustomerAccountOverview } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { DesktopAccountPage } from "./DesktopAccountPage";
import { DesktopShell } from "./DesktopShell";

const SAMPLE_USER: AuthSessionUser = {
  id: "ba-1",
  email: "lucia@example.com",
  name: "Lucia",
  surname: "Gomez",
  phone: "611223344",
  emailVerified: true,
  role: "customer",
  legacyUserId: "641f447ae6e56816dae57001",
  preferredLocale: "es",
  notifications: { bookReminder: "email", promotions: "email" },
};

const SAMPLE_OVERVIEW: CustomerAccountOverview = {
  bookings: [
    {
      id: "bkg-1",
      summary: "Cejas con hilo",
      start: 1735000000000,
      end: 1735001200000,
      duration: 20,
      treatments: ["TRT-47"],
      workerName: "Marta",
      centerLabel: "Salitre",
      source: "client",
    },
  ],
  bonuses: [
    {
      id: "bns-1",
      title: "Hilo Cejas (5 sesiones)",
      created: 1730000000000,
      credit: 0,
      finished: false,
      totalTreatments: 5,
      usedTreatments: 1,
      remainingTreatments: 4,
      treatments: ["TRT-47"],
    },
  ],
  orders: [
    {
      id: "order-99",
      amount: 115,
      created: "2026-11-10",
      timestamp: 1731000000000,
      payed: true,
      itemsCount: 1,
      gifts: [{ id: "order-99-0", index: 0, name: "Ana", amount: 115 }],
    },
  ],
};

describe("DesktopAccountPage", () => {
  it("shows sign-in gate when unauthenticated", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/mi-cuenta" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web" }}>
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              initialAuth={{
                authenticated: false,
                user: null,
                providers: { google: false, apple: false },
              }}
              initialCenters={[]}
              initialTreatments={[]}
              initialMostRequested={[]}
              initialBonuses={[]}
            >
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route path="/es/mi-cuenta" component={DesktopAccountPage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText(/Accede a tu área privada/i)).toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Ir al acceso de clientas/i }))
      .toHaveAttribute("href", "/es/acceso?redirect=%2Fes%2Fmi-cuenta");
  });

  it("displays linked bookings, bonuses, orders and updates profile", async () => {
    const updateProfileMutate = vi.fn(async (input: { name: string }) => ({
      ...SAMPLE_USER,
      name: input.name,
    }));
    const apiClient = {
      account: {
        updateProfile: { mutate: updateProfileMutate },
      },
    } as unknown as ApiClient;

    const history = createMemoryHistory();
    history.set({ value: "/es/mi-cuenta" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiClient }}>
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              initialAuth={{
                authenticated: true,
                user: SAMPLE_USER,
                providers: { google: false, apple: false },
              }}
              initialCenters={[]}
              initialTreatments={[]}
              initialMostRequested={[]}
              initialBonuses={[]}
            >
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route
            path="/es/mi-cuenta"
            component={() => <DesktopAccountPage initialOverview={SAMPLE_OVERVIEW} />}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText(/Historial de centros vinculado/i)).toBeVisible();
    await expect.element(screen.getByText("Cejas con hilo")).toBeVisible();

    await screen.getByRole("tab", { name: /Mis bonos/i }).click();
    await expect.element(screen.getByText("Hilo Cejas (5 sesiones)")).toBeVisible();
    await expect.element(screen.getByText("4 / 5")).toBeVisible();

    await screen.getByRole("tab", { name: /Pedidos/i }).click();
    await expect
      .element(screen.getByRole("link", { name: /Ver tarjeta regalo: Ana/i }))
      .toHaveAttribute("href", "/es/mi-tarjeta-regalo/order-99-0");

    await screen.getByRole("tab", { name: /Perfil/i }).click();
    await screen.getByLabelText(/^Nombre$/i).fill("Lucia Maria");
    await screen.getByRole("button", { name: /Guardar cambios/i }).click();

    expect(updateProfileMutate).toHaveBeenCalledTimes(1);
    await expect.element(screen.getByText(/Perfil actualizado correctamente/i)).toBeVisible();
  });
});
