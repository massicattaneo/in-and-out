import { expect, test } from "@playwright/test";

test("navigates to booking page, loads real availability, opens login modal, and preserves state", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  await page.addInitScript(() => {
    window.localStorage.setItem(
      "inandout.welcome_privacy_v1",
      JSON.stringify({ accepted: true, locale: "es" }),
    );
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/es");

  // Click primary booking CTA in header
  await page.getByRole("link", { name: "Reservar cita" }).click();
  await expect(page).toHaveURL(/\/es\/reservar/);

  const bookingHeading = page.getByRole("heading", {
    level: 1,
    name: /Tu cita en menos de un minuto/i,
  });
  await expect(bookingHeading).toBeVisible();

  // Verify clicking around the booking flow never reloads or unmounts the page
  let fullNavigations = 0;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) fullNavigations += 1;
  });
  const h1Handle = await bookingHeading.elementHandle();

  // Select the first online treatment from the list
  const firstTreatmentBtn = page
    .locator("button[aria-pressed]")
    .filter({ hasText: /Añadir/i })
    .first();
  await expect(firstTreatmentBtn).toBeVisible();
  await firstTreatmentBtn.click();

  // Wait for availability response (either slots or closed/full state renders cleanly)
  const continueBtn = page.getByRole("button", { name: /Continuar para reservar/i });
  await expect(continueBtn).toBeVisible();
  expect(fullNavigations).toBe(0);
  expect(await h1Handle?.evaluate((el) => el.isConnected)).toBe(true);

  // Check if at least one time slot exists on any upcoming day in the date strip
  const timeButtons = page.locator("button[aria-pressed]").filter({ hasText: /^\d{2}:\d{2}$/ });
  if ((await timeButtons.count()) === 0) {
    // Try clicking the next available date chip in the strip
    const dateButtons = page.locator("button[aria-pressed]").filter({ hasText: /^\d{1,2}/ });
    const count = await dateButtons.count();
    for (let i = 1; i < Math.min(count, 6); i++) {
      await dateButtons.nth(i).click();
      await page.waitForTimeout(350);
      if ((await timeButtons.count()) > 0) break;
    }
  }

  if ((await timeButtons.count()) > 0) {
    await timeButtons.first().click();
    await expect(continueBtn).toBeEnabled();
    await continueBtn.click();

    const dialog = page.getByRole("dialog", { name: /Accede para guardar tu cita/i });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("tab", { name: "Código Email" })).toBeVisible();
    await expect(dialog.getByRole("tab", { name: "Contraseña" })).toBeVisible();
    await expect(dialog.getByRole("tab", { name: "Crear cuenta" })).toBeVisible();

    await dialog.getByRole("button", { name: "Cerrar" }).click();
    await expect(dialog).not.toBeVisible();
  }

  // Switch locale to EN on booking page
  await page.getByRole("button", { name: "EN", exact: true }).click();
  await expect(page).toHaveURL(/\/en\/book/);
  await expect(
    page.getByRole("heading", { level: 1, name: /Book your ritual in under a minute/i }),
  ).toBeVisible();

  expect(pageErrors).toEqual([]);
});
