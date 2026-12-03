import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { MobileApp } from "./App";

describe("MobileApp", () => {
  it("switches between customer and worker views", async () => {
    const screen = render(() => <MobileApp />);

    await expect
      .element(screen.getByRole("heading", { name: "Book your next beauty treatment" }))
      .toBeVisible();

    await screen.getByRole("button", { name: "Worker View" }).click();
    await expect.element(screen.getByRole("heading", { name: "Worker Schedule" })).toBeVisible();
  });
});
