import { expect, test } from "@playwright/test";

test("handles login tabs, registration, authenticated SSR hydration, and account tabs without errors", async ({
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

  await page.goto("/es/acceso", { waitUntil: "networkidle" });

  await expect(page.getByRole("tab", { name: "Código Email" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  const sendOtpBg = await page
    .getByRole("button", { name: "Enviar código a mi email" })
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(sendOtpBg).toBe("rgb(86, 171, 41)");

  await page.getByRole("tab", { name: "Contraseña" }).click();
  await expect(page.getByRole("tab", { name: "Contraseña" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("button", { name: "Entrar con contraseña" })).toBeVisible();

  await page.getByRole("tab", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("tab", { name: "Crear cuenta" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  const uniqueEmail = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  await page.getByLabel(/^Nombre$/i).fill("Lucia");
  await page.getByLabel(/Apellidos/i).fill("Navarro");
  await page.getByLabel(/Correo electrónico/i).fill(uniqueEmail);
  await page.getByLabel(/^Contraseña$/i).fill("Password123!");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();

  await expect(page).toHaveURL(/\/es\/mi-cuenta$/);
  await expect(page.getByRole("heading", { name: /Lucia Navarro/i })).toBeVisible();

  // Reload while authenticated to ensure SSR and client hydration match cleanly
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: /Lucia Navarro/i })).toBeVisible();

  await page.getByRole("tab", { name: /Perfil/i }).click();
  await expect(page.getByLabel(/^Nombre$/i)).toHaveValue("Lucia");

  await page.goto("/es/acceso", { waitUntil: "networkidle" });
  await expect(page.getByText("Sesión iniciada")).toBeVisible();

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByRole("tab", { name: "Código Email" })).toBeVisible();

  expect(pageErrors).toEqual([]);
});
