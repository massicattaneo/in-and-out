import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import solidPlugin from "vite-plugin-solid";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [solidPlugin(), tailwindcss()],
  test: {
    name: "customer-ui",
    include: ["src/**/*.test.tsx"],
    setupFiles: ["./src/test-setup.ts"],
    testTimeout: 15_000,
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: "chromium" }],
    },
  },
});
