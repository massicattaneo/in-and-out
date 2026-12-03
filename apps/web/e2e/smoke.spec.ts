import { expect, test } from "@playwright/test";

test("renders customer SSR home page and hydrates interactive CTA", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Book your next beauty treatment" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in to book" })).toBeVisible();
});
