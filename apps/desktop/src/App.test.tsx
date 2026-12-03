import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopApp } from "./App";

describe("DesktopApp", () => {
  it("switches between the 3 beauty centers", async () => {
    const screen = render(() => <DesktopApp />);

    await expect
      .element(screen.getByRole("heading", { name: "Active Center: center-1" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "center-2" }).click();
    await expect
      .element(screen.getByRole("heading", { name: "Active Center: center-2" }))
      .toBeVisible();
  });
});
