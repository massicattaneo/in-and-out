import type { Hono } from "hono";
import { parsePreferredLocaleCookie } from "@in-and-out/domain/locale";

const EXACT_LOCALE_REDIRECTS: ReadonlyArray<readonly [string, string]> = [
  ["/tratamientos", "/es/tratamientos"],
  ["/treatments", "/en/treatments"],
  ["/centros", "/es#centers"],
  ["/es/centros", "/es#centers"],
  ["/studios", "/en#centers"],
  ["/en/studios", "/en#centers"],
  ["/es/centros/portanueva", "/es/centros/puertanueva"],
  ["/en/studios/portanueva", "/en/studios/puertanueva"],
  ["/productos", "/es/productos"],
  ["/tienda", "/es/productos"],
  ["/products", "/en/products"],
  ["/shop", "/en/products"],
  ["/bonos", "/es/bonos"],
  ["/packs", "/en/packs"],
  ["/bonuses", "/en/packs"],
  ["/regala-belleza", "/es/regala-belleza"],
  ["/regala", "/es/regala-belleza"],
  ["/es/regala", "/es/regala-belleza"],
  ["/gift-beauty", "/en/gift-beauty"],
  ["/gift", "/en/gift-beauty"],
  ["/en/gift", "/en/gift-beauty"],
  ["/acceso", "/es/acceso"],
  ["/registro", "/es/acceso"],
  ["/es/registro", "/es/acceso"],
  ["/login", "/en/login"],
  ["/register", "/en/login"],
  ["/en/register", "/en/login"],
  ["/mi-cuenta", "/es/mi-cuenta"],
  ["/reservar", "/es/reservar"],
  ["/cita", "/es/reservar"],
  ["/es/cita", "/es/reservar"],
  ["/book", "/en/book"],
  ["/booking", "/en/book"],
  ["/en/booking", "/en/book"],
  ["/account", "/en/account"],
  ["/cesta", "/es/cesta"],
  ["/cesta/", "/es/cesta"],
  ["/es/cesta/", "/es/cesta"],
  ["/checkout", "/en/checkout"],
  ["/es/checkout", "/es/cesta"],
  ["/en/checkout/", "/en/checkout"],
  ["/bag", "/en/checkout"],
  ["/en/bag", "/en/checkout"],
  ["/cart", "/en/checkout"],
  ["/en/cart", "/en/checkout"],
  ["/beauty-parties", "/es/beauty-parties"],
  ["/fotos", "/es/fotos"],
  ["/fotos/", "/es/fotos"],
  ["/es/fotos/", "/es/fotos"],
  ["/galeria", "/es/fotos"],
  ["/es/galeria", "/es/fotos"],
  ["/photos", "/en/photos"],
  ["/photos/", "/en/photos"],
  ["/en/photos/", "/en/photos"],
  ["/gallery", "/en/photos"],
  ["/en/gallery", "/en/photos"],
  ["/tarifa-de-precios", "/es/tarifa-de-precios"],
  ["/tarifa_de_precios.pdf", "/es/tarifa-de-precios"],
  ["/tarifas", "/es/tarifa-de-precios"],
  ["/es/tarifas", "/es/tarifa-de-precios"],
  ["/precios", "/es/tarifa-de-precios"],
  ["/es/precios", "/es/tarifa-de-precios"],
  ["/price-list", "/en/price-list"],
  ["/prices", "/en/price-list"],
  ["/en/prices", "/en/price-list"],
  ["/trabaja-con-nosotros", "/es/trabaja-con-nosotros"],
  ["/work-with-us", "/en/work-with-us"],
  ["/careers", "/en/work-with-us"],
  ["/privacidad", "/es/privacidad"],
  ["/politica-de-privacidad", "/es/privacidad"],
  ["/es/politica-de-privacidad", "/es/privacidad"],
  ["/privacy", "/en/privacy"],
  ["/privacy-policy", "/en/privacy"],
  ["/en/privacy-policy", "/en/privacy"],
  ["/terminos-y-condiciones", "/es/terminos-y-condiciones"],
  ["/terminos", "/es/terminos-y-condiciones"],
  ["/es/terminos", "/es/terminos-y-condiciones"],
  ["/terms", "/en/terms"],
  ["/terms-and-conditions", "/en/terms"],
  ["/en/terms-and-conditions", "/en/terms"],
  ["/newsletter", "/es/newsletter"],
  ["/newsletter/", "/es/newsletter"],
  ["/es/newsletter/", "/es/newsletter"],
  ["/en/newsletter/", "/en/newsletter"],
  ["/comentarios", "/es/comentarios"],
  ["/comentarios/", "/es/comentarios"],
  ["/es/comentarios/", "/es/comentarios"],
  ["/opiniones", "/es/comentarios"],
  ["/comments", "/en/comments"],
  ["/en/comments/", "/en/comments"],
  ["/reviews", "/en/comments"],
  ["/en/reviews", "/en/comments"],
];

const PREFIX_LOCALE_REDIRECTS: ReadonlyArray<readonly [string, "es" | "en"]> = [
  ["/tratamientos/*", "es"],
  ["/treatments/*", "en"],
  ["/centros/*", "es"],
  ["/studios/*", "en"],
  ["/productos/*", "es"],
  ["/products/*", "en"],
  ["/bonos/*", "es"],
  ["/packs/*", "en"],
  ["/mi-tarjeta-regalo/*", "es"],
  ["/my-gift-card/*", "en"],
  ["/beauty-parties/*", "es"],
];

export function registerLocaleRedirects(hono: Hono) {
  hono.get("/", (c) => {
    const search = new URL(c.req.url).search;
    const preferredLocale = parsePreferredLocaleCookie(c.req.header("cookie")) ?? "es";
    c.header("Vary", "Cookie");
    return c.redirect(`/${preferredLocale}${search}`, 302);
  });

  for (const [sourcePath, targetPath] of EXACT_LOCALE_REDIRECTS) {
    hono.get(sourcePath, (c) => {
      const search = new URL(c.req.url).search;
      return c.redirect(`${targetPath}${search}`, 301);
    });
  }

  for (const [wildcardPattern, locale] of PREFIX_LOCALE_REDIRECTS) {
    hono.get(wildcardPattern, (c) => {
      const parsed = new URL(c.req.url);
      return c.redirect(`/${locale}${parsed.pathname}${parsed.search}`, 301);
    });
  }

  hono.get("/bonuses/*", (c) => {
    const parsed = new URL(c.req.url);
    const slug = parsed.pathname.slice("/bonuses/".length);
    return c.redirect(`/en/packs/${slug}${parsed.search}`, 301);
  });
}
