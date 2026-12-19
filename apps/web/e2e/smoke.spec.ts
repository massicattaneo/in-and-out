import { expect, test } from "@playwright/test";

test("renders desktop SSR home page, completes first-visit welcome & privacy modal, switches language, and opens cart drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  // First-access welcome modal: welcome => language choice (ES first, EN second) => privacy & accept
  const spanishWelcomeDialog = page.getByRole("dialog", {
    name: /¡Bienvenidos a In&Out Belleza!/i,
  });
  await expect(spanishWelcomeDialog).toBeVisible();
  await expect(spanishWelcomeDialog.getByText(/HIDIME BELLEZA S\.L/i)).toBeVisible();

  await spanishWelcomeDialog.getByRole("button", { name: /English/i }).click();
  const englishWelcomeDialog = page.getByRole("dialog", { name: /Welcome to In&Out Belleza!/i });
  await expect(englishWelcomeDialog).toBeVisible();
  await englishWelcomeDialog.getByRole("button", { name: /Accept & continue/i }).click();
  await expect(englishWelcomeDialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/en$/);

  // Reopening "/" remembers the selected English language and does not show the modal again
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("dialog", { name: /Welcome/i })).not.toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: /PRECISION BEAUTY/i })).toBeVisible();

  // Switch back to Spanish via header switcher and verify "/" follows the updated preference
  await page.getByRole("button", { name: "ES", exact: true }).click();
  await expect(page).toHaveURL(/\/es$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/es$/);

  await expect(
    page.getByRole("heading", { level: 1, name: /BELLEZA DE PRECISIÓN/i }),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: "Salitre", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Buenaventura", exact: true }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Buenaventura" })).toBeVisible();

  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /PRECISION BEAUTY/i })).toBeVisible();

  await page.getByRole("button", { name: "Add to bag" }).first().click();
  await expect(page.getByRole("dialog", { name: "Your bag" })).toBeVisible();
});
