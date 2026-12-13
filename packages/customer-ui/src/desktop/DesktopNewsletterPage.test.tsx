import type { ApiClient } from "@in-and-out/api-client";
import type { AuthSessionUser } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { DesktopNewsletterPage } from "./DesktopNewsletterPage";
import { DesktopShell } from "./DesktopShell";

const SAMPLE_USER: AuthSessionUser = {
  id: "ba-lucia",
  email: "lucia@example.com",
  name: "Lucia",
  surname: "Gomez",
  phone: "611223344",
  role: "customer",
  preferredLocale: "es",
  emailVerified: true,
  legacyUserId: "legacy-1",
  notifications: {
    bookReminder: "email",
    promotions: "email",
  },
};

function renderWithShell(
  initialUrl: string,
  initialLocale: "es" | "en",
  apiClient: ApiClient,
  initialAuth?: {
    authenticated: boolean;
    user: AuthSessionUser | null;
    providers: { google: boolean; apple: boolean; facebook: boolean };
  },
) {
  const history = createMemoryHistory();
  history.set({ value: initialUrl });

  return render(() => (
    <CustomerPlatformProvider adapter={{ platform: "web", apiClient }}>
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale={initialLocale}
            initialAuth={initialAuth}
            initialCenters={[]}
            initialTreatments={[]}
            initialMostRequested={[]}
            initialBonuses={[]}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/newsletter" component={DesktopNewsletterPage} />
        <Route path="/en/newsletter" component={DesktopNewsletterPage} />
      </MemoryRouter>
    </CustomerPlatformProvider>
  ));
}

describe("DesktopNewsletterPage & DesktopFooter newsletter form", () => {
  it("submits guest subscribe and unsubscribe flows via trpc without exposing email state", async () => {
    const subscribeMutate = vi.fn(async () => ({
      status: "pending_confirmation" as const,
    }));
    const requestUnsubscribeMutate = vi.fn(async () => ({
      status: "confirmation_sent" as const,
    }));

    const apiClient = {
      newsletter: {
        subscribe: { mutate: subscribeMutate },
        requestUnsubscribe: { mutate: requestUnsubscribeMutate },
      },
    } as unknown as ApiClient;

    const screen = renderWithShell("/es/newsletter", "es", apiClient);

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Newsletter y avisos privados/i }))
      .toBeVisible();

    const input = screen.getByLabelText(/Correo electrónico/i);
    await input.fill("guest@example.com");
    await screen.getByRole("button", { name: /Enviar enlace de confirmación/i }).click();

    await expect.element(screen.getByText(/Revisa tu bandeja de entrada/i).first()).toBeVisible();
    expect(subscribeMutate).toHaveBeenCalledWith({
      email: "guest@example.com",
      locale: "es",
      source: "newsletter-page",
    });

    await screen.getByRole("button", { name: "Darme de baja", exact: true }).click();
    await input.fill("someone@example.com");
    await screen.getByRole("button", { name: /Solicitar baja por email/i }).click();

    await expect.element(screen.getByText(/Revisa tu correo electrónico/i)).toBeVisible();
    expect(requestUnsubscribeMutate).toHaveBeenCalledWith({
      email: "someone@example.com",
      locale: "es",
    });
  });

  it("handles email confirmation token and invalid token fallback cleanly", async () => {
    const confirmMutate = vi.fn(async ({ token }: { token: string }) => {
      if (token === "bad-token") {
        throw new Error("Invalid token");
      }
      return { status: "subscribed" as const, email: "guest@example.com" };
    });

    const apiClient = {
      newsletter: {
        confirm: { mutate: confirmMutate },
      },
    } as unknown as ApiClient;

    const screen = renderWithShell(
      "/es/newsletter?action=confirm&token=valid-token-123",
      "es",
      apiClient,
    );

    await expect
      .element(screen.getByRole("heading", { level: 2, name: /¡Suscripción confirmada!/i }))
      .toBeVisible();
    await expect.element(screen.getByText("guest@example.com")).toBeVisible();
    expect(confirmMutate).toHaveBeenCalledWith({ token: "valid-token-123" });
    screen.unmount();

    const errorScreen = renderWithShell(
      "/es/newsletter?action=confirm&token=bad-token",
      "es",
      apiClient,
    );
    await expect
      .element(errorScreen.getByRole("heading", { level: 2, name: /Enlace inválido o caducado/i }))
      .toBeVisible();
    await errorScreen.getByRole("button", { name: /Ir al formulario de newsletter/i }).click();
    await expect
      .element(errorScreen.getByRole("button", { name: /Enviar enlace de confirmación/i }))
      .toBeVisible();
  });

  it("handles English unsubscribe token links", async () => {
    const unsubscribeWithTokenMutate = vi.fn(async () => ({
      status: "unsubscribed" as const,
      email: "en-user@example.com",
    }));

    const apiClient = {
      newsletter: {
        unsubscribeWithToken: { mutate: unsubscribeWithTokenMutate },
      },
    } as unknown as ApiClient;

    const screen = renderWithShell(
      "/en/newsletter?action=unsubscribe&token=unsub-token-123",
      "en",
      apiClient,
    );

    await expect
      .element(screen.getByRole("heading", { level: 2, name: /You have been unsubscribed/i }))
      .toBeVisible();
    await expect.element(screen.getByText("en-user@example.com")).toBeVisible();
    expect(unsubscribeWithTokenMutate).toHaveBeenCalledWith({ token: "unsub-token-123" });
  });

  it("lets authenticated users toggle newsletter status directly and wires DesktopFooter form", async () => {
    const myStatusQuery = vi.fn(async () => ({
      subscribed: true,
      email: "lucia@example.com",
    }));
    const requestUnsubscribeMutate = vi.fn(async () => ({
      status: "unsubscribed" as const,
    }));
    const subscribeMutate = vi.fn(async () => ({
      status: "pending_confirmation" as const,
    }));

    const apiClient = {
      newsletter: {
        myStatus: { query: myStatusQuery },
        requestUnsubscribe: { mutate: requestUnsubscribeMutate },
        subscribe: { mutate: subscribeMutate },
      },
    } as unknown as ApiClient;

    const screen = renderWithShell("/es/newsletter", "es", apiClient, {
      authenticated: true,
      user: SAMPLE_USER,
      providers: { google: false, apple: false, facebook: false },
    });

    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Estás suscrita a las novedades/i }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Darme de baja", exact: true }).first().click();

    expect(requestUnsubscribeMutate).toHaveBeenCalledWith({
      email: "lucia@example.com",
      locale: "es",
    });
    await expect
      .element(
        screen.getByRole("heading", {
          level: 2,
          name: /No estás recibiendo emails promocionales/i,
        }),
      )
      .toBeVisible();

    // Footer form rendered inside DesktopShell triggers real newsletter.subscribe mutation
    const footerInput = screen.getByPlaceholder("tu@email.com");
    await footerInput.fill("footer-visitor@example.com");
    await screen.getByRole("button", { name: "Suscribirme", exact: true }).last().click();

    expect(subscribeMutate).toHaveBeenCalledWith({
      email: "footer-visitor@example.com",
      locale: "es",
      source: "footer",
    });
    await expect
      .element(screen.getByText(/te hemos enviado un enlace para confirmar tu suscripción/i))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Gestionar suscripción o darse de baja/i }))
      .toHaveAttribute("href", "/es/newsletter");
  });
});
