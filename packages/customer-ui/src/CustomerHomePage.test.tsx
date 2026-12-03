import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerHomePage, CustomerPlatformProvider } from "./CustomerHomePage";

describe("CustomerHomePage", () => {
  it("renders mobile-friendly customer home and triggers sign-in adapter", async () => {
    const onSignInRequest = vi.fn();

    const screen = render(() => (
      <CustomerPlatformProvider adapter={{ platform: "mobile", onSignInRequest }}>
        <CustomerHomePage />
      </CustomerPlatformProvider>
    ));

    await expect
      .element(screen.getByRole("heading", { name: "Book your next beauty treatment" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Sign in to book" }).click();
    expect(onSignInRequest).toHaveBeenCalledTimes(1);
  });
});
