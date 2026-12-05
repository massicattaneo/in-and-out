import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";

export default defineConfig({
  plugins: [solidPlugin({ ssr: true }), tailwindcss()],
  optimizeDeps: {
    exclude: [
      "@in-and-out/api-client",
      "@in-and-out/customer-ui",
      "@in-and-out/ui",
      "@in-and-out/domain",
    ],
  },
});
