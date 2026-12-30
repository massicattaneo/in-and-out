import { describe, expect, it } from "vitest";
import { CANONICAL_PUBLIC_WEB_ORIGIN, canonicalizePublicWebOrigin } from "./strings.js";

describe("canonicalizePublicWebOrigin", () => {
  it("rewrites apex inandoutbelleza.es origins to https://www.inandoutbelleza.es", () => {
    expect(canonicalizePublicWebOrigin("https://inandoutbelleza.es")).toBe(
      CANONICAL_PUBLIC_WEB_ORIGIN,
    );
    expect(canonicalizePublicWebOrigin("https://inandoutbelleza.es/")).toBe(
      CANONICAL_PUBLIC_WEB_ORIGIN,
    );
    expect(canonicalizePublicWebOrigin("http://inandoutbelleza.es")).toBe(
      CANONICAL_PUBLIC_WEB_ORIGIN,
    );
    expect(canonicalizePublicWebOrigin("https://INANDOUTBELLEZA.ES/")).toBe(
      CANONICAL_PUBLIC_WEB_ORIGIN,
    );
  });

  it("preserves www, subdomains, localhost, and strips trailing slashes", () => {
    expect(canonicalizePublicWebOrigin("https://www.inandoutbelleza.es/")).toBe(
      "https://www.inandoutbelleza.es",
    );
    expect(canonicalizePublicWebOrigin("https://staging.inandoutbelleza.es/")).toBe(
      "https://staging.inandoutbelleza.es",
    );
    expect(canonicalizePublicWebOrigin("https://api.inandoutbelleza.es")).toBe(
      "https://api.inandoutbelleza.es",
    );
    expect(canonicalizePublicWebOrigin("http://localhost:3000/")).toBe("http://localhost:3000");
    expect(canonicalizePublicWebOrigin("")).toBe("");
  });
});
