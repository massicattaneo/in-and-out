import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ensureSitemapFile } from "./generateSitemap.js";
import {
  buildDynamicSitemapRoutes,
  DEFAULT_SITE_ORIGIN,
  renderSitemapXml,
  resolveSiteOrigin,
  STATIC_SITEMAP_ROUTES,
} from "./sitemap.js";

describe("resolveSiteOrigin", () => {
  it("uses SITE_URL or WEB_ORIGIN when valid and falls back to the production domain", () => {
    expect(resolveSiteOrigin({})).toBe(DEFAULT_SITE_ORIGIN);
    expect(resolveSiteOrigin({ SITE_URL: "https://inandoutbelleza.es/es/" })).toBe(
      "https://www.inandoutbelleza.es",
    );
    expect(resolveSiteOrigin({ WEB_ORIGIN: "https://staging.inandoutbelleza.es" })).toBe(
      "https://staging.inandoutbelleza.es",
    );
    expect(resolveSiteOrigin({ SITE_URL: "not-a-url" })).toBe(DEFAULT_SITE_ORIGIN);
  });
});

describe("renderSitemapXml & buildDynamicSitemapRoutes", () => {
  it("renders static localized routes with hreflang alternates and omits private routes", () => {
    const xml = renderSitemapXml(STATIC_SITEMAP_ROUTES, "https://www.inandoutbelleza.es");

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain("<loc>https://www.inandoutbelleza.es/es</loc>");
    expect(xml).toContain("<loc>https://www.inandoutbelleza.es/en</loc>");
    expect(xml).toContain("<loc>https://www.inandoutbelleza.es/es/centros/salitre</loc>");
    expect(xml).toContain("<loc>https://www.inandoutbelleza.es/en/studios/salitre</loc>");
    expect(xml).toContain("<loc>https://www.inandoutbelleza.es/es/centros/buenaventura</loc>");
    expect(xml).toContain("<loc>https://www.inandoutbelleza.es/es/centros/puertanueva</loc>");
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="es" href="https://www.inandoutbelleza.es/es/tratamientos" />',
    );
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="en" href="https://www.inandoutbelleza.es/en/treatments" />',
    );
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="x-default" href="https://www.inandoutbelleza.es/es/tratamientos" />',
    );
    expect(xml).not.toContain("/es/mi-cuenta");
    expect(xml).not.toContain("/en/account");
    expect(xml).not.toContain("/es/cesta");
    expect(xml).not.toContain("/en/checkout");
    expect(xml).not.toContain("/es/acceso");
    expect(xml).not.toContain("/en/login");
  });

  it("generates dynamic category, product, treatment, beauty party, and news URLs", () => {
    const dynamic = buildDynamicSitemapRoutes({
      treatments: [
        {
          id: "TRT-1",
          type: "Depilación con Hilo",
          title: "Cejas con Hilo",
          price: 15,
          position: 1,
          photo: "",
          description: "",
          canBookOnline: true,
          averageDuration: 15,
          translations: {
            en: {
              type: "Threading",
              title: "Eyebrow Threading",
              description: "",
            },
          },
        },
      ],
      products: [
        {
          id: "PRD-1",
          brand: "Natura Bissé",
          category: "Facial",
          position: 1,
          title: "Diamond Cream",
          quantity: "50ml",
          priceRequiresAuth: false,
          description: "",
          photo: "",
          color: "",
          launchDate: 0,
        },
      ],
      beautyParties: [
        {
          id: "BEA-1",
          title: "Beauty Party Privada",
          description: "",
          price: 120,
          photo: "",
          translations: {
            en: {
              title: "Private Beauty Party",
              description: "",
            },
          },
        },
      ],
      news: [
        {
          id: "NOV-1",
          title: "Nuevo Ritual Facial",
          description: "",
          photo: "",
          date: Date.UTC(2026, 10, 15),
          translations: {
            en: {
              title: "New Facial Ritual",
              description: "",
            },
          },
        },
      ],
    });

    expect(dynamic).toEqual([
      {
        es: "/es/tratamientos/depilacion-con-hilo",
        en: "/en/treatments/threading",
        changefreq: "weekly",
        priority: "0.8",
      },
      {
        es: "/es/tratamientos/depilacion-con-hilo/cejas-con-hilo",
        en: "/en/treatments/threading/eyebrow-threading",
        changefreq: "weekly",
        priority: "0.7",
      },
      {
        es: "/es/productos/natura-bisse",
        en: "/en/products/natura-bisse",
        changefreq: "weekly",
        priority: "0.8",
      },
      {
        es: "/es/productos/natura-bisse/diamond-cream",
        en: "/en/products/natura-bisse/diamond-cream",
        changefreq: "weekly",
        priority: "0.7",
      },
      {
        es: "/es/beauty-parties/beauty-party-privada",
        en: "/en/beauty-parties/private-beauty-party",
        changefreq: "monthly",
        priority: "0.7",
      },
      {
        es: "/es/novedades/nuevo-ritual-facial",
        en: "/en/news/new-facial-ritual",
        changefreq: "monthly",
        priority: "0.6",
        lastmod: "2026-11-15",
      },
    ]);

    const xml = renderSitemapXml(dynamic);
    expect(xml).toContain("<lastmod>2026-11-15</lastmod>");
  });
});

describe("ensureSitemapFile", () => {
  it("creates dist/client/sitemap.xml when missing and falls back cleanly when catalog loading fails", async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "inout-sitemap-"));
    try {
      const result = await ensureSitemapFile({
        appRoot: tmpRoot,
        siteOrigin: "https://www.inandoutbelleza.es",
        loadCatalog: async () => {
          throw new Error("Mongo unreachable");
        },
      });

      expect(result.created).toBe(true);
      expect(result.dynamicIncluded).toBe(false);
      expect(result.urlCount).toBe(STATIC_SITEMAP_ROUTES.length * 2);

      const content = await fs.readFile(path.join(tmpRoot, "dist/client/sitemap.xml"), "utf-8");
      expect(content).toContain("<loc>https://www.inandoutbelleza.es/es</loc>");

      // Second run should preserve the existing dist/client/sitemap.xml without overwriting.
      await fs.writeFile(path.join(tmpRoot, "dist/client/sitemap.xml"), "<custom />", "utf-8");
      const second = await ensureSitemapFile({
        appRoot: tmpRoot,
        siteOrigin: "https://www.inandoutbelleza.es",
      });
      expect(second.created).toBe(false);
      expect(await fs.readFile(path.join(tmpRoot, "dist/client/sitemap.xml"), "utf-8")).toBe(
        "<custom />",
      );
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  it("preserves public/sitemap.xml if already provided", async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "inout-sitemap-public-"));
    try {
      await fs.mkdir(path.join(tmpRoot, "public"), { recursive: true });
      await fs.writeFile(path.join(tmpRoot, "public/sitemap.xml"), "<manual-sitemap />", "utf-8");

      const result = await ensureSitemapFile({ appRoot: tmpRoot });
      expect(result.created).toBe(false);
      expect(await fs.readFile(path.join(tmpRoot, "dist/client/sitemap.xml"), "utf-8")).toBe(
        "<manual-sitemap />",
      );
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
