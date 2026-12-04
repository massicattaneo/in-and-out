import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopHomePage } from "./DesktopHomePage";
import { DesktopShell } from "./DesktopShell";

describe("DesktopHomePage + DesktopShell", () => {
  it("switches between Spanish and English and opens CartDrawer when adding a product", async () => {
    const screen = render(() => (
      <DesktopShell>
        <DesktopHomePage />
      </DesktopShell>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /BELLEZA DE PRECISIÓN/i }))
      .toBeVisible();

    await screen.getByRole("button", { name: "EN", exact: true }).click();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /PRECISION BEAUTY/i }))
      .toBeVisible();

    const addButtons = screen.getByRole("button", { name: "Add to bag" });
    await addButtons.first().click();

    await expect.element(screen.getByRole("dialog", { name: "Your bag" })).toBeVisible();
    await expect.element(screen.getByText("Proceed to checkout")).toBeVisible();
  });
});
