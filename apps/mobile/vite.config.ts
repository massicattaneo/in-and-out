import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import { serveBrandFontsPlugin } from "../../scripts/viteBrandFontsPlugin";

export default defineConfig({
  plugins: [solidPlugin(), tailwindcss(), serveBrandFontsPlugin()],
  clearScreen: false,
  server: {
    port: 5174,
    strictPort: true,
  },
});
