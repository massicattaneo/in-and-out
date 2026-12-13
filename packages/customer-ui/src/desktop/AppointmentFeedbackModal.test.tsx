import type { ApiClient } from "@in-and-out/api-client";
import type { AuthSessionUser, PendingAppointmentFeedback, PublicReview } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { FEEDBACK_DISMISSED_STORAGE_KEY } from "./AppointmentFeedbackModal";
import { DesktopHomePage } from "./DesktopHomePage";
import { DesktopShell } from "./DesktopShell";
import { WELCOME_PRIVACY_STORAGE_KEY } from "./WelcomePrivacyModal";

const VERIFIED_USER: AuthSessionUser = {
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

const PENDING_BOOKING: PendingAppointmentFeedback = {
  bookingId: "bkg-completed-1",
  summary: "Cejas con hilo",
  start: Date.now() - 86_400_000,
  end: Date.now() - 84_600_000,
  centerLabel: "Salitre",
  workerName: "Marta",
};

describe("AppointmentFeedbackModal", () => {
  it("prompts signed-in returning users after a completed appointment and submits their review", async () => {
    const pendingFeedbackQuery = vi.fn(async () => PENDING_BOOKING);
    const submitMutate = vi.fn(
      async (input: { bookingId: string; rate: number; description: string }) =>
        ({
          id: "rev-new",
          name: "Lucia",
          rate: input.rate,
          description: input.description,
          created: Date.now(),
          lang: "es",
        }) satisfies PublicReview,
    );
    const dismissMutate = vi.fn(async () => ({ ok: true as const }));

    const apiClient = {
      reviews: {
        pendingFeedback: { query: pendingFeedbackQuery },
        submit: { mutate: submitMutate },
        dismissFeedback: { mutate: dismissMutate },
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
                user: VERIFIED_USER,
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
          <Route path="/es" component={DesktopHomePage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    const dialog = screen.getByRole("dialog", { name: /¿Qué tal tu última cita\?/i });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByText(/Cejas con hilo/i)).toBeVisible();
    await expect.element(dialog.getByText(/Salitre/i)).toBeVisible();

    // Select 5 stars and enter comment
    await dialog.getByRole("button", { name: "5 / 5", exact: true }).click();
    await dialog
      .getByLabelText(/Tu comentario/i)
      .fill("Encantada con el diseño de cejas, trato súper cercano.");
    await dialog.getByRole("button", { name: /Enviar comentario/i }).click();

    await expect.element(dialog.getByText(/¡Gracias por tu valoración!/i)).toBeVisible();
    expect(submitMutate).toHaveBeenCalledWith({
      bookingId: "bkg-completed-1",
      rate: 5,
      description: "Encantada con el diseño de cejas, trato súper cercano.",
      lang: "es",
    });
    expect(dismissMutate).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(FEEDBACK_DISMISSED_STORAGE_KEY)).toContain(
      "bkg-completed-1",
    );
  });

  it("defers until welcome modal is accepted and persists dismissal when skipped", async () => {
    window.localStorage.removeItem(WELCOME_PRIVACY_STORAGE_KEY);

    const pendingFeedbackQuery = vi.fn(async () => PENDING_BOOKING);
    const dismissMutate = vi.fn(async () => ({ ok: true as const }));
    const apiClient = {
      reviews: {
        pendingFeedback: { query: pendingFeedbackQuery },
        submit: { mutate: vi.fn() },
        dismissFeedback: { mutate: dismissMutate },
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
                user: VERIFIED_USER,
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
          <Route path="/es" component={DesktopHomePage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    // Welcome modal is visible first; feedback modal stays hidden until welcome is accepted
    const welcomeDialog = screen.getByRole("dialog", { name: /¡Bienvenidos a In&Out Belleza!/i });
    await expect.element(welcomeDialog).toBeVisible();
    await expect
      .element(screen.getByRole("dialog", { name: /¿Qué tal tu última cita\?/i }))
      .not.toBeInTheDocument();

    await welcomeDialog.getByRole("button", { name: /Aceptar y continuar/i }).click();

    const feedbackDialog = screen.getByRole("dialog", { name: /¿Qué tal tu última cita\?/i });
    await expect.element(feedbackDialog).toBeVisible();

    await feedbackDialog.getByRole("button", { name: /Ahora no/i }).click();
    await expect
      .element(screen.getByRole("dialog", { name: /¿Qué tal tu última cita\?/i }))
      .not.toBeInTheDocument();
    expect(dismissMutate).toHaveBeenCalledWith({ bookingId: "bkg-completed-1" });
    expect(window.localStorage.getItem(FEEDBACK_DISMISSED_STORAGE_KEY)).toContain(
      "bkg-completed-1",
    );
  });
});
