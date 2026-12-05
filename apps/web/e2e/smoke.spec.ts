import { expect, test } from "@playwright/test";

test("renders desktop SSR home page, switches language, and opens cart drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(
    page.getByRole("heading", { level: 1, name: /BELLEZA DE PRECISIÓN/i }),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: "In&Out Salitre" })).toBeVisible();
  await page.getByRole("button", { name: "In&Out Buenaventura" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "In&Out Buenaventura" })).toBeVisible();

  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /PRECISION BEAUTY/i })).toBeVisible();

  await page.getByRole("button", { name: "Add to bag" }).first().click();
  await expect(page.getByRole("dialog", { name: "Your bag" })).toBeVisible();
});
