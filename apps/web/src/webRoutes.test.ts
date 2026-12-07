import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { registerLocaleRedirects } from "./webRoutes.js";

describe("registerLocaleRedirects", () => {
  it("redirects root path to the preferred locale cookie when present and defaults to Spanish", async () => {
    const hono = new Hono();
    registerLocaleRedirects(hono);

    const defaultRes = await hono.request("http://localhost:3000/");
    expect(defaultRes.status).toBe(302);
    expect(defaultRes.headers.get("location")).toBe("/es");
    expect(defaultRes.headers.get("vary")).toBe("Cookie");

    const enRes = await hono.request("http://localhost:3000/?centro=salitre", {
      headers: { cookie: "foo=bar; inout_locale=en" },
    });
    expect(enRes.status).toBe(302);
    expect(enRes.headers.get("location")).toBe("/en?centro=salitre");
    expect(enRes.headers.get("vary")).toBe("Cookie");

    const esRes = await hono.request("http://localhost:3000/", {
      headers: { cookie: "inout_locale=es" },
    });
    expect(esRes.status).toBe(302);
    expect(esRes.headers.get("location")).toBe("/es");

    const commentsAliases: Array<[string, string]> = [
      ["/comentarios", "/es/comentarios"],
      ["/es/comentarios/", "/es/comentarios"],
      ["/opiniones", "/es/comentarios"],
      ["/comments", "/en/comments"],
      ["/en/comments/", "/en/comments"],
      ["/reviews", "/en/comments"],
      ["/en/reviews", "/en/comments"],
      ["/cesta", "/es/cesta"],
      ["/es/cesta/", "/es/cesta"],
      ["/checkout", "/en/checkout"],
      ["/es/checkout", "/es/cesta"],
      ["/bag", "/en/checkout"],
    ];
    for (const [from, to] of commentsAliases) {
      const res = await hono.request(`http://localhost:3000${from}`);
      expect(res.status).toBe(301);
      expect(res.headers.get("location")).toBe(to);
    }
  });
});
