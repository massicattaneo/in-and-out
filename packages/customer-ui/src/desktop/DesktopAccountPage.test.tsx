import type { ApiClient } from "@in-and-out/api-client";
import type { AuthSessionUser, CustomerAccountOverview } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { DesktopAccountPage } from "./DesktopAccountPage";
import { DesktopShell } from "./DesktopShell";
import { PREFERRED_LOCALE_COOKIE_NAME, PREFERRED_LOCALE_STORAGE_KEY } from "./i18n";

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
                providers: { google: false, apple: false, facebook: false },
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
                providers: { google: false, apple: false, facebook: false },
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
    await expect.element(screen.getByText(/No tienes próximas citas programadas/i)).toBeVisible();

    await screen.getByRole("tab", { name: /^Citas pasadas/i }).click();
    await expect.element(screen.getByText("Cejas con hilo")).toBeVisible();
    await expect.element(screen.getByText(/20 min/)).toBeVisible();
    await expect.element(screen.getByText(/Marta/)).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: /Cancelar cita/i }))
      .not.toBeInTheDocument();

    await expect.element(screen.getByRole("tab", { name: /Mis bonos/i })).not.toBeInTheDocument();
    await expect.element(screen.getByText("Hilo Cejas (5 sesiones)")).not.toBeInTheDocument();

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

  it("cancels upcoming client appointments via confirmation modal with optional reason", async () => {
    const futureStart = Date.now() + 86_400_000;
    const cancelBookingMutate = vi.fn().mockImplementation(async ({ bookingId }) => ({
      id: bookingId,
      cancelled: true as const,
    }));

    const apiClient = {
      account: {
        updateProfile: { mutate: vi.fn() },
      },
      booking: {
        cancel: { mutate: cancelBookingMutate },
      },
    } as unknown as ApiClient;

    const overviewWithFutureBookings: CustomerAccountOverview = {
      bookings: [
        {
          id: "bkg-future-1",
          summary: "Cejas con hilo",
          start: futureStart,
          end: futureStart + 15 * 60_000,
          duration: 0.25,
          treatments: ["TRT-47"],
          workerName: "Marta",
          centerLabel: "Salitre",
          source: "client",
        },
        {
          id: "bkg-future-2",
          summary: "Limpieza facial",
          start: futureStart + 3600_000,
          end: futureStart + 7200_000,
          duration: 1,
          treatments: ["TRT-101"],
          workerName: "Laura",
          centerLabel: "Echegaray",
          source: "client",
        },
        {
          id: "bkg-past-1",
          summary: "Pedicura pasada",
          start: Date.now() - 86_400_000,
          end: Date.now() - 86_400_000 + 45 * 60_000,
          duration: 0.75,
          treatments: ["TRT-49"],
          workerName: "Lucia",
          centerLabel: "Salitre",
          source: "client",
        },
        {
          id: "bkg-admin-1",
          summary: "Cita reservada en centro",
          start: futureStart + 7200_000,
          end: futureStart + 9000_000,
          duration: 30,
          treatments: ["TRT-48"],
          workerName: null,
          centerLabel: "Teatinos",
          source: "admin",
        },
      ],
      bonuses: [],
      orders: [],
    };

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
                providers: { google: false, apple: false, facebook: false },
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
            component={() => <DesktopAccountPage initialOverview={overviewWithFutureBookings} />}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    // Past appointment must stay in Citas pasadas tab and worker names must not be shown
    await expect.element(screen.getByText("Pedicura pasada")).not.toBeInTheDocument();
    await expect.element(screen.getByText(/Marta/)).not.toBeInTheDocument();
    await expect.element(screen.getByText(/Laura/)).not.toBeInTheDocument();
    await expect.element(screen.getByText(/15 min/)).toBeVisible();
    await expect.element(screen.getByText(/60 min/)).toBeVisible();

    // Only the 2 client-booked upcoming appointments render cancel buttons (admin shows hint)
    const cancelButtons = screen.getByRole("button", { name: /Cancelar cita/i });
    await expect.element(cancelButtons.nth(0)).toBeVisible();
    await expect.element(cancelButtons.nth(1)).toBeVisible();
    await expect.element(screen.getByText(/llámanos para cambios/i)).toBeVisible();

    // 1. Confirm cancellation WITHOUT writing a reason (motivation is optional)
    await cancelButtons.nth(0).click();
    await expect.element(screen.getByRole("dialog")).toBeVisible();
    await expect.element(screen.getByLabelText(/Motivo de la cancelación/i)).toBeVisible();
    await screen.getByRole("button", { name: /Confirmar cancelación/i }).click();

    expect(cancelBookingMutate).toHaveBeenCalledWith({ bookingId: "bkg-future-1" });
    await expect
      .element(screen.getByText(/Tu cita ha sido cancelada correctamente/i))
      .toBeVisible();
    await expect.element(screen.getByText("Cejas con hilo")).not.toBeInTheDocument();

    // 2. Confirm cancellation WITH an optional reason
    await screen.getByRole("button", { name: /Cancelar cita/i }).click();
    await screen.getByLabelText(/Motivo de la cancelación/i).fill("Me ha surgido un imprevisto");
    await screen.getByRole("button", { name: /Confirmar cancelación/i }).click();

    expect(cancelBookingMutate).toHaveBeenCalledWith({
      bookingId: "bkg-future-2",
      motivation: "Me ha surgido un imprevisto",
    });
    await expect.element(screen.getByText("Limpieza facial")).not.toBeInTheDocument();
  });

  it("shows a compact reminder banner under header on any page when an appointment is within 72h", async () => {
    const soonStart = Date.now() + 48 * 60 * 60 * 1000;
    const overviewQuery = vi.fn().mockResolvedValue({
      bookings: [
        {
          id: "bkg-soon",
          summary: "Manicura Spa",
          start: soonStart,
          end: soonStart + 45 * 60_000,
          duration: 45,
          treatments: ["TRT-12"],
          workerName: "Marta",
          centerLabel: "Salitre",
          source: "client",
        },
      ],
      bonuses: [],
      orders: [],
    });

    const apiClient = {
      account: {
        overview: { query: overviewQuery },
      },
    } as unknown as ApiClient;

    const history = createMemoryHistory();
    history.set({ value: "/es/tratamientos" });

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
                providers: { google: false, apple: false, facebook: false },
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
          <Route path="/es/tratamientos" component={() => <div>Catalogo de tratamientos</div>} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByRole("status")).toBeVisible();
    await expect.element(screen.getByText(/Próxima cita:/i)).toBeVisible();
    await expect.element(screen.getByText(/Manicura Spa/i)).toBeVisible();
    await expect.element(screen.getByText(/mañana/i)).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("link", { name: /Ver cita/i }))
      .toHaveAttribute("href", "/es/mi-cuenta");
    expect(overviewQuery).toHaveBeenCalledTimes(1);
  });

  it("does not show the reminder banner when the next appointment is more than 72h away", async () => {
    const laterStart = Date.now() + 96 * 60 * 60 * 1000;
    const overviewQuery = vi.fn().mockResolvedValue({
      bookings: [
        {
          id: "bkg-later",
          summary: "Limpieza lejana",
          start: laterStart,
          end: laterStart + 60 * 60_000,
          duration: 60,
          treatments: ["TRT-101"],
          workerName: null,
          centerLabel: "Echegaray",
          source: "client",
        },
      ],
      bonuses: [],
      orders: [],
    });

    const apiClient = {
      account: {
        overview: { query: overviewQuery },
      },
    } as unknown as ApiClient;

    const history = createMemoryHistory();
    history.set({ value: "/es" });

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
                providers: { google: false, apple: false, facebook: false },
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
          <Route path="/es" component={() => <div>Portada</div>} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByText("Portada")).toBeVisible();
    expect(overviewQuery).toHaveBeenCalledTimes(1);
    await expect.element(screen.getByText(/Próxima cita:/i)).not.toBeInTheDocument();
  });

  it("does not blank out or reset tab when entering account page or switching ES/EN locale", async () => {
    let resolvePendingOverview!: (value: CustomerAccountOverview) => void;
    const overviewQuery = vi
      .fn()
      // 1st call from AuthProvider reminder loader resolves with SAMPLE_OVERVIEW
      .mockResolvedValueOnce(SAMPLE_OVERVIEW)
      // 2nd call from DesktopAccountPortal background refresh resolves cleanly
      .mockResolvedValueOnce(SAMPLE_OVERVIEW)
      // 3rd call after switching language stays pending to prove no blank/loading glitch occurs
      .mockImplementationOnce(
        () =>
          new Promise<CustomerAccountOverview>((resolve) => {
            resolvePendingOverview = resolve;
          }),
      );

    const apiClient = {
      account: {
        overview: { query: overviewQuery },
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
                providers: { google: false, apple: false, facebook: false },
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
          <Route path="/en/account" component={DesktopAccountPage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    // Portal renders immediately without flashing sign-in gate
    await expect.element(screen.getByRole("heading", { name: /Lucia Gomez/i })).toBeVisible();
    await expect.element(screen.getByText(/Accede a tu área privada/i)).not.toBeInTheDocument();

    // Switch to Pedidos tab
    await screen.getByRole("tab", { name: /Pedidos/i }).click();
    await expect
      .element(screen.getByRole("link", { name: /Ver tarjeta regalo: Ana/i }))
      .toBeVisible();

    // Switch language ES -> EN while on the account page
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    await expect.element(screen.getByRole("heading", { name: /Lucia Gomez/i })).toBeVisible();

    // Tab and cached order remain visible immediately even while the background refresh is still pending
    await expect.element(screen.getByRole("tab", { name: /Orders/i })).toBeVisible();
    await expect.element(screen.getByRole("link", { name: /View gift card: Ana/i })).toBeVisible();
    await expect.element(screen.getByText(/Loading your bookings/i)).not.toBeInTheDocument();

    resolvePendingOverview?.(SAMPLE_OVERVIEW);
  });

  it("syncs Profile preferred language with localStorage and cookie in both directions", async () => {
    window.localStorage.setItem(PREFERRED_LOCALE_STORAGE_KEY, "en");

    const updateProfileMutate = vi.fn(
      async (input: { name: string; preferredLocale?: "es" | "en" }) => ({
        ...SAMPLE_USER,
        name: input.name,
        preferredLocale: input.preferredLocale ?? "es",
      }),
    );
    const apiClient = {
      account: {
        updateProfile: { mutate: updateProfileMutate },
      },
    } as unknown as ApiClient;

    const history = createMemoryHistory();
    history.set({ value: "/en/account" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiClient }}>
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="en"
              initialAuth={{
                authenticated: true,
                user: SAMPLE_USER,
                providers: { google: false, apple: false, facebook: false },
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
          <Route
            path="/en/account"
            component={() => <DesktopAccountPage initialOverview={SAMPLE_OVERVIEW} />}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await screen.getByRole("tab", { name: /Profile/i }).click();
    const localeSelect = screen.getByLabelText(/Preferred language/i);
    await expect.element(localeSelect).toHaveValue("en");

    // Change preferred language in Profile to Spanish and save
    await localeSelect.selectOptions("es");
    await screen.getByRole("button", { name: /Save changes/i }).click();

    await expect.element(screen.getByRole("tab", { name: /Perfil/i })).toBeVisible();
    expect(updateProfileMutate).toHaveBeenCalledWith(
      expect.objectContaining({ preferredLocale: "es" }),
    );
    expect(window.localStorage.getItem(PREFERRED_LOCALE_STORAGE_KEY)).toBe("es");
    expect(document.cookie).toContain(`${PREFERRED_LOCALE_COOKIE_NAME}=es`);
    expect(history.get()).toBe("/es/mi-cuenta");
  });

  it("blocks GDPR account deletion when upcoming appointments exist and deletes after confirmation when none remain", async () => {
    const futureBooking = {
      ...SAMPLE_OVERVIEW.bookings[0]!,
      id: "bkg-future-del",
      start: Date.now() + 86_400_000,
      end: Date.now() + 88_200_000,
    };
    const pastBooking = {
      ...SAMPLE_OVERVIEW.bookings[1]!,
      id: "bkg-past-del",
      start: Date.now() - 86_400_000,
      end: Date.now() - 84_600_000,
    };

    const signOutFn = vi.fn(async () => ({ data: { success: true }, error: null }));
    const deleteAccountMutate = vi.fn(async () => ({ deleted: true as const }));
    const apiClient = {
      account: {
        deleteAccount: { mutate: deleteAccountMutate },
      },
    } as unknown as ApiClient;

    // Case 1: Upcoming booking blocks account deletion and links back to upcoming bookings tab
    const blockedHistory = createMemoryHistory();
    blockedHistory.set({ value: "/es/mi-cuenta" });

    const blockedScreen = render(() => (
      <CustomerPlatformProvider
        adapter={{ platform: "web", apiClient, authClient: { signOut: signOutFn } as never }}
      >
        <MemoryRouter
          history={blockedHistory}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              initialAuth={{
                authenticated: true,
                user: SAMPLE_USER,
                providers: { google: false, apple: false, facebook: false },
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
            component={() => (
              <DesktopAccountPage
                initialOverview={{ ...SAMPLE_OVERVIEW, bookings: [futureBooking, pastBooking] }}
              />
            )}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await blockedScreen.getByRole("tab", { name: /Perfil/i }).click();
    await expect.element(blockedScreen.getByText(/Tienes citas pendientes/i)).toBeVisible();
    await expect
      .element(blockedScreen.getByRole("button", { name: /Eliminar mi cuenta/i }))
      .toBeDisabled();

    await blockedScreen.getByRole("button", { name: /Ver mis citas pendientes/i }).click();
    await expect
      .element(blockedScreen.getByRole("tab", { name: /^Citas\s*1$/i }))
      .toHaveAttribute("aria-selected", "true");
    blockedScreen.unmount();

    // Case 2: Only past bookings exist -> opens confirmation modal, requires acknowledgment, deletes account
    const okHistory = createMemoryHistory();
    okHistory.set({ value: "/es/mi-cuenta" });

    const okScreen = render(() => (
      <CustomerPlatformProvider
        adapter={{ platform: "web", apiClient, authClient: { signOut: signOutFn } as never }}
      >
        <MemoryRouter
          history={okHistory}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              initialAuth={{
                authenticated: true,
                user: SAMPLE_USER,
                providers: { google: false, apple: false, facebook: false },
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
            component={() => (
              <DesktopAccountPage
                initialOverview={{ ...SAMPLE_OVERVIEW, bookings: [pastBooking] }}
              />
            )}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await okScreen.getByRole("tab", { name: /Perfil/i }).click();
    await okScreen.getByRole("button", { name: /Eliminar mi cuenta/i }).click();

    const confirmBtn = okScreen.getByRole("button", { name: /Eliminar definitivamente/i });
    await expect.element(confirmBtn).toBeDisabled();

    await okScreen
      .getByRole("checkbox", { name: /Entiendo que esta acción es permanente/i })
      .click();
    await expect.element(confirmBtn).toBeEnabled();
    await confirmBtn.click();

    await expect
      .element(okScreen.getByRole("heading", { level: 1, name: /Cuenta eliminada correctamente/i }))
      .toBeVisible();
    expect(deleteAccountMutate).toHaveBeenCalledWith({ confirm: true });
    expect(signOutFn).toHaveBeenCalledTimes(1);
  });

  it("shows order PDF receipt download link and client QR modal in My Account", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/mi-cuenta" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", apiBaseUrl: "http://localhost:4000" }}>
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              initialAuth={{
                authenticated: true,
                user: SAMPLE_USER,
                providers: { google: false, apple: false, facebook: false },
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
            component={() => (
              <DesktopAccountPage
                initialOverview={{
                  ...SAMPLE_OVERVIEW,
                  qrToken: "qr-tok-123",
                  orders: [
                    {
                      ...SAMPLE_OVERVIEW.orders[0]!,
                      receiptToken: "ord-tok-99",
                    },
                  ],
                }}
              />
            )}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    // Client QR pass modal in account header
    await screen.getByRole("button", { name: /Mi código QR/i }).click();
    const qrDialog = screen.getByRole("dialog", { name: /Tu código QR de clienta/i });
    await expect.element(qrDialog).toBeVisible();
    await expect
      .element(qrDialog.getByRole("img"))
      .toHaveAttribute(
        "src",
        "http://localhost:4000/api/qr-code/641f447ae6e56816dae57001?token=qr-tok-123",
      );
    await qrDialog.getByRole("button", { name: "Cerrar", exact: true }).last().click();

    // Order receipt PDF download link inside Orders tab
    await screen.getByRole("tab", { name: /^Pedidos\s*1$/i }).click();
    await expect
      .element(screen.getByRole("link", { name: /Descargar recibo PDF/i }))
      .toHaveAttribute(
        "href",
        "http://localhost:4000/api/order-pdf/order-99?lang=es&download=1&token=ord-tok-99",
      );
  });
});
