import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./apps/web/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: process.env.E2E_WEB_URL || "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop-chrome",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chrome",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @in-and-out/server dev",
      url: "http://localhost:4000/health",
      reuseExistingServer: !process.env.CI,
      env: {
        PORT: "4000",
      },
    },
    {
      command: "pnpm --filter @in-and-out/web dev",
      url: "http://localhost:3000/health",
      reuseExistingServer: !process.env.CI,
      env: {
        PORT: "3000",
        VITE_API_URL: "http://localhost:4000",
      },
    },
  ],
});
