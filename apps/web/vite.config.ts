import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";
import solidPlugin from "vite-plugin-solid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Injects the lightweight first-visit brand intro CSS/JS inline into index.html (dev & build). */
function injectBrandIntroPlugin(): Plugin {
  const cssPath = path.resolve(__dirname, "src/intro/brandIntro.css");
  const jsPath = path.resolve(__dirname, "src/intro/brandIntro.js");

  return {
    name: "inout-inject-brand-intro",
    transformIndexHtml(html) {
      const css = fs.readFileSync(cssPath, "utf-8").trim();
      const js = fs.readFileSync(jsPath, "utf-8").trim();
      return {
        html,
        tags: [
          {
            tag: "style",
            children: css,
            injectTo: "head",
          },
          {
            tag: "script",
            children: js,
            injectTo: "body-prepend",
          },
        ],
      };
    },
  };
}

export default defineConfig({
  plugins: [solidPlugin({ ssr: true }), tailwindcss(), injectBrandIntroPlugin()],
  optimizeDeps: {
    exclude: [
      "@in-and-out/api-client",
      "@in-and-out/customer-ui",
      "@in-and-out/ui",
      "@in-and-out/domain",
    ],
  },
});
