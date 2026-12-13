import type { ApiClient, AuthApiClient } from "@in-and-out/api-client";
import type { AuthMeResponse } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { DesktopAuthPage } from "./DesktopAuthPage";
import { DesktopShell } from "./DesktopShell";

function createMockAuthClient(overrides?: {
  sendVerificationOtp?: ReturnType<typeof vi.fn>;
  signInEmailOtp?: ReturnType<typeof vi.fn>;
  signInEmail?: ReturnType<typeof vi.fn>;
  signUpEmail?: ReturnType<typeof vi.fn>;
  requestPasswordReset?: ReturnType<typeof vi.fn>;
  resetPassword?: ReturnType<typeof vi.fn>;
  signInSocial?: ReturnType<typeof vi.fn>;
}) {
  return {
    emailOtp: {
      sendVerificationOtp:
        overrides?.sendVerificationOtp ??
        vi.fn(async () => ({ data: { success: true }, error: null })),
      requestPasswordReset:
        overrides?.requestPasswordReset ??
        vi.fn(async () => ({ data: { success: true }, error: null })),
      resetPassword:
        overrides?.resetPassword ?? vi.fn(async () => ({ data: { success: true }, error: null })),
    },
    signIn: {
      emailOtp:
        overrides?.signInEmailOtp ?? vi.fn(async () => ({ data: { token: "t1" }, error: null })),
      email: overrides?.signInEmail ?? vi.fn(async () => ({ data: { token: "t2" }, error: null })),
      social:
        overrides?.signInSocial ??
        vi.fn(async () => ({ data: { url: "https://oauth" }, error: null })),
    },
    signUp: {
      email: overrides?.signUpEmail ?? vi.fn(async () => ({ data: { token: "t3" }, error: null })),
    },
    signOut: vi.fn(async () => ({ data: { success: true }, error: null })),
  } as unknown as AuthApiClient;
}

describe("DesktopAuthPage", () => {
  it("completes passwordless Email OTP login and hides unconfigured OAuth providers", async () => {
    const sendVerificationOtp = vi.fn(async () => ({ data: { success: true }, error: null }));
    const signInEmailOtp = vi.fn(async () => ({ data: { token: "tok-otp" }, error: null }));
    const authClient = createMockAuthClient({ sendVerificationOtp, signInEmailOtp });
    const history = createMemoryHistory();
    history.set({ value: "/es/acceso" });

    const fetchAuth = vi.fn(async (): Promise<AuthMeResponse> => ({
      authenticated: false,
      user: null,
      providers: { google: false, apple: false, facebook: false },
    }));

    const screen = render(() => (
      <CustomerPlatformProvider
        adapter={{ platform: "web", authClient, apiClient: {} as ApiClient }}
      >
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              fetchAuth={fetchAuth}
              initialCenters={[]}
              initialTreatments={[]}
              initialMostRequested={[]}
              initialBonuses={[]}
            >
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route path="/es/acceso" component={DesktopAuthPage} />
          <Route path="/es/mi-cuenta" component={() => <div>Account Ready</div>} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect.element(screen.getByRole("button", { name: /Google/i })).not.toBeInTheDocument();
    await expect.element(screen.getByRole("button", { name: /Apple/i })).not.toBeInTheDocument();

    await screen.getByLabelText(/Correo electrónico/i).fill("lucia@example.com");
    await screen.getByRole("button", { name: /Enviar código a mi email/i }).click();

    expect(sendVerificationOtp).toHaveBeenCalledWith({
      email: "lucia@example.com",
      type: "sign-in",
    });

    await screen.getByLabelText(/Código de 6 dígitos/i).fill("654321");
    await screen.getByRole("button", { name: /Verificar y entrar/i }).click();

    expect(signInEmailOtp).toHaveBeenCalledWith({
      email: "lucia@example.com",
      otp: "654321",
    });
    await expect.element(screen.getByText("Account Ready")).toBeVisible();
  });

  it("shows enabled OAuth providers and handles legacy account conflict during registration", async () => {
    const signUpEmail = vi.fn(async () => ({
      data: null,
      error: { message: "ACCOUNT_EXISTS_USE_OTP_OR_RESET" },
    }));
    const authClient = createMockAuthClient({ signUpEmail });
    const history = createMemoryHistory();
    history.set({ value: "/es/acceso" });

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "web", authClient }}>
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              initialAuth={{
                authenticated: false,
                user: null,
                providers: { google: true, apple: true, facebook: true },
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
          <Route path="/es/acceso" component={DesktopAuthPage} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    await expect
      .element(screen.getByRole("button", { name: /Continuar con Google/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: /Continuar con Facebook/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: /Continuar con Apple/i }))
      .toBeVisible();

    await screen.getByRole("tab", { name: /Crear cuenta/i }).click();
    await screen.getByLabelText(/^Nombre$/i).fill("Lucia");
    await screen.getByLabelText(/Correo electrónico/i).fill("lucia@example.com");
    await screen.getByLabelText(/^Contraseña$/i).fill("SecretPass123!");
    await screen.getByRole("checkbox").click();
    await screen.getByRole("button", { name: /Crear mi cuenta/i }).click();

    await expect.element(screen.getByText(/Ya existe una ficha con este email/i)).toBeVisible();
  });
});
