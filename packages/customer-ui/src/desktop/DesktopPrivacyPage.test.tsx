import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopPrivacyPage } from "./DesktopPrivacyPage";
import { DesktopShell } from "./DesktopShell";

describe("DesktopPrivacyPage", () => {
  it("renders imported Spanish privacy and cookie policy content and switches cleanly to English", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/privacidad" });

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
        <Route path="/es/privacidad" component={DesktopPrivacyPage} />
        <Route path="/en/privacy" component={DesktopPrivacyPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Política de privacidad/i }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", {
          level: 2,
          name: /Cláusula Informativa \(Tratamiento de datos\)/i,
        }),
      )
      .toBeVisible();
    await expect.element(screen.getByText(/HIDIME BELLEZA S\.L/i).first()).toBeVisible();
    await expect.element(screen.getByText("GOOGLE ANALYTICS", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("SABADELL", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("STRIPE", { exact: true })).not.toBeInTheDocument();
    await expect
      .element(
        screen.getByRole("heading", {
          level: 2,
          name: /¿Cómo deshabilitar las cookies en los principales navegadores\?/i,
        }),
      )
      .toBeVisible();

    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/privacy");

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Privacy policy/i }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", { level: 2, name: /Data Processing Information Notice/i }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: /Which cookies do we use\?/i }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", {
          level: 2,
          name: /How to disable cookies in major browsers\?/i,
        }),
      )
      .toBeVisible();
  });
});
