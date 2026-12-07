export type AppLocale = "es" | "en";

export const PREFERRED_LOCALE_COOKIE_NAME = "inout_locale";

/** Parses the preferred locale (`es` | `en`) from an HTTP `Cookie` header or `document.cookie` string. */
export function parsePreferredLocaleCookie(cookieHeader?: string | null): AppLocale | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key !== PREFERRED_LOCALE_COOKIE_NAME) continue;
    const rawValue = part.slice(eqIndex + 1).trim();
    if (rawValue === "es" || rawValue === "en") {
      return rawValue;
    }
  }
  return null;
}
