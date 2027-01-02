import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopHomePage } from "./DesktopHomePage";
import { DesktopShell } from "./DesktopShell";
import {
  PREFERRED_LOCALE_COOKIE_NAME,
  PREFERRED_LOCALE_STORAGE_KEY,
  readPreferredLocale,
} from "./i18n";
import { isSearchCrawlerUserAgent, WELCOME_PRIVACY_STORAGE_KEY } from "./WelcomePrivacyModal";

describe("WelcomePrivacyModal", () => {
  beforeEach(() => {
    window.localStorage.removeItem(WELCOME_PRIVACY_STORAGE_KEY);
    window.localStorage.removeItem(PREFERRED_LOCALE_STORAGE_KEY);
    document.cookie = `${PREFERRED_LOCALE_COOKIE_NAME}=; path=/; max-age=0`;
  });

  afterEach(() => {
    window.localStorage.removeItem(WELCOME_PRIVACY_STORAGE_KEY);
    window.localStorage.removeItem(PREFERRED_LOCALE_STORAGE_KEY);
    document.cookie = `${PREFERRED_LOCALE_COOKIE_NAME}=; path=/; max-age=0`;
  });

  it("opens on first access, lets users switch ES/EN in order, shows privacy policy, and persists acceptance", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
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
        <Route path="/en" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    const dialog = screen.getByRole("dialog", { name: /¡Bienvenidos a In&Out Belleza!/i });
    await expect.element(dialog).toBeVisible();

    // Spanish is the first language option and English is the second option
    const esButton = dialog.getByRole("button", { name: /Español/i });
    const enButton = dialog.getByRole("button", { name: /English/i });
    await expect.element(esButton).toHaveAttribute("aria-pressed", "true");
    await expect.element(enButton).toHaveAttribute("aria-pressed", "false");

    const languageButtons = dialog
      .getByRole("region", { name: /1\. Elige tu idioma/i })
      .getByRole("button");
    const firstText = (await languageButtons.nth(0).element().textContent) ?? "";
    const secondText = (await languageButtons.nth(1).element().textContent) ?? "";
    expect(firstText).toContain("Español");
    expect(secondText).toContain("English");

    // Privacy policy notice is visible inside the modal
    await expect.element(dialog.getByText(/HIDIME BELLEZA S\.L/i)).toBeVisible();
    await expect.element(dialog.getByText(/GOOGLE ANALYTICS:/i)).toBeVisible();
    await expect.element(dialog.getByText(/SABADELL:/i)).toBeVisible();
    await expect.element(dialog.getByText(/STRIPE:/i)).not.toBeInTheDocument();

    // Switching to English updates both the modal and underlying route
    await enButton.click();
    expect(history.get()).toBe("/en");
    const enDialog = screen.getByRole("dialog", { name: /Welcome to In&Out Belleza!/i });
    await expect.element(enDialog).toBeVisible();
    await expect
      .element(enDialog.getByRole("button", { name: /English/i }))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(enDialog.getByRole("button", { name: /Español/i }))
      .toHaveAttribute("aria-pressed", "false");
    await expect
      .element(enDialog.getByRole("heading", { name: /Data Processing Information Notice/i }))
      .toBeVisible();

    // Accept closes the modal and saves acceptance + chosen locale in localStorage
    await enDialog.getByRole("button", { name: /Accept & continue/i }).click();
    await expect
      .element(screen.getByRole("dialog", { name: /Welcome to In&Out Belleza!/i }))
      .not.toBeInTheDocument();

    const stored = JSON.parse(
      window.localStorage.getItem(WELCOME_PRIVACY_STORAGE_KEY) ?? "null",
    ) as { accepted?: boolean; locale?: string } | null;
    expect(stored?.accepted).toBe(true);
    expect(stored?.locale).toBe("en");
    expect(readPreferredLocale()).toBe("en");
    expect(window.localStorage.getItem(PREFERRED_LOCALE_STORAGE_KEY)).toBe("en");
    expect(document.cookie).toContain(`${PREFERRED_LOCALE_COOKIE_NAME}=en`);

    // Subsequent visit does not reopen the modal
    screen.unmount();
    const revisit = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="en"
            initialCenters={[]}
            initialTreatments={[]}
            initialMostRequested={[]}
            initialBonuses={[]}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/en" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    await expect
      .element(revisit.getByRole("heading", { level: 1, name: /PRECISION BEAUTY/i }))
      .toBeVisible();
    await expect
      .element(revisit.getByRole("dialog", { name: /Welcome to In&Out Belleza!/i }))
      .not.toBeInTheDocument();
  });

  it("can switch back from English to Spanish inside the modal before accepting", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/en" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="en"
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
        <Route path="/en" component={DesktopHomePage} />
      </MemoryRouter>
    ));

    const dialog = screen.getByRole("dialog", { name: /Welcome to In&Out Belleza!/i });
    await expect.element(dialog).toBeVisible();
    await expect
      .element(dialog.getByRole("button", { name: /English/i }))
      .toHaveAttribute("aria-pressed", "true");

    await dialog.getByRole("button", { name: /Español/i }).click();
    expect(history.get()).toBe("/es");
    const esDialog = screen.getByRole("dialog", { name: /¡Bienvenidos a In&Out Belleza!/i });
    await expect.element(esDialog).toBeVisible();

    await esDialog.getByRole("button", { name: /Aceptar y continuar/i }).click();
    await expect
      .element(screen.getByRole("dialog", { name: /¡Bienvenidos a In&Out Belleza!/i }))
      .not.toBeInTheDocument();
  });

  it("does not open the welcome modal for Googlebot or Google Search Console inspection crawlers", async () => {
    expect(
      isSearchCrawlerUserAgent(
        "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0;)",
      ),
    ).toBe(true);
    expect(
      isSearchCrawlerUserAgent(
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      ),
    ).toBe(true);
    expect(
      isSearchCrawlerUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ),
    ).toBe(false);

    const originalUserAgent = navigator.userAgent;
    Object.defineProperty(navigator, "userAgent", {
      value:
        "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0;)",
      configurable: true,
    });

    try {
      const history = createMemoryHistory();
      history.set({ value: "/es" });

      const screen = render(() => (
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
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
      ));

      await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible();
      await expect
        .element(screen.getByRole("dialog", { name: /¡Bienvenidos a In&Out Belleza!/i }))
        .not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, "userAgent", {
        value: originalUserAgent,
        configurable: true,
      });
    }
  });
});
