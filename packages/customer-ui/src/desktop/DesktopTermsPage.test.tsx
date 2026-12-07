import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopShell } from "./DesktopShell";
import { DesktopTermsPage } from "./DesktopTermsPage";

describe("DesktopTermsPage", () => {
  it("renders imported Spanish terms & conditions sections and switches cleanly to English", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/terminos-y-condiciones" });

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
        <Route path="/es/terminos-y-condiciones" component={DesktopTermsPage} />
        <Route path="/en/terms" component={DesktopTermsPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Términos y condiciones/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /I\. Objeto/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /VII\. Política de devoluciones/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Política de Privacidad", exact: true }))
      .toHaveAttribute("href", "/es/privacidad");
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /XI\. Aviso legal/i }))
      .toBeVisible();

    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/terms");

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Terms & conditions/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /I\. Purpose/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /VII\. Return policy/i }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Privacy Policy", exact: true }))
      .toHaveAttribute("href", "/en/privacy");
  });
});
