import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const FONTS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../apps/web/public/assets/fonts",
);

const CONTENT_TYPES: Record<string, string> = {
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};

/** Serves the shared `/assets/fonts/*` brand webfonts during standalone Vite dev/preview runs. */
export function serveBrandFontsPlugin(): Plugin {
  const middleware = (
    req: { url?: string },
    res: { setHeader: (k: string, v: string) => void; end: (data: Buffer) => void },
    next: () => void,
  ) => {
    const pathname = req.url?.split("?")[0] ?? "";
    if (!pathname.startsWith("/assets/fonts/")) {
      next();
      return;
    }
    const fileName = path.basename(pathname);
    const ext = path.extname(fileName).toLowerCase();
    const contentType = CONTENT_TYPES[ext];
    if (!contentType) {
      next();
      return;
    }
    const filePath = path.join(FONTS_DIR, fileName);
    if (!fs.existsSync(filePath)) {
      next();
      return;
    }
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.end(fs.readFileSync(filePath));
  };

  return {
    name: "inout-serve-brand-fonts",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
