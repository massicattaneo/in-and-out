import { describe, expect, it } from "vitest";
import { renderRobotsTxt } from "./robots.js";

describe("renderRobotsTxt", () => {
  it("allows public catalog pages, disallows API/private paths, and points to sitemap.xml", () => {
    const txt = renderRobotsTxt("https://www.inandoutbelleza.es/");

    expect(txt).toContain("User-agent: *");
    expect(txt).toContain("Allow: /");
    expect(txt).toContain("Disallow: /api/");
    expect(txt).toContain("Disallow: /trpc/");
    expect(txt).toContain("Disallow: /es/mi-cuenta");
    expect(txt).toContain("Disallow: /en/account");
    expect(txt).toContain("Disallow: /es/cesta");
    expect(txt).toContain("Disallow: /en/checkout");
    expect(txt).toContain("Disallow: /es/acceso");
    expect(txt).toContain("Disallow: /en/login");
    expect(txt).toContain("Disallow: /es/mi-tarjeta-regalo/");
    expect(txt).toContain("Disallow: /en/my-gift-card/");
    expect(txt).not.toContain("Disallow: /assets/");
    expect(txt).toContain("Sitemap: https://www.inandoutbelleza.es/sitemap.xml");
  });
});
