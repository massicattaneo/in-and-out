import { describe, expect, it } from "vitest";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { createNewsletterTokenService } from "../newsletter/tokens.js";
import { createSabadellClient, verifyPaycometNotificationSignature } from "../payments/sabadell.js";
import { createBillTokenService } from "../pdf/billToken.js";
import { createOrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import { constantTimeEqualHex, constantTimeEqualUtf8 } from "./constantTime.js";

const GOLDEN_SECRET = "golden-vector-test-secret-2026";
const FIXED_NOW_MS = 1_775_000_000_000;

describe("Cryptographic golden-vector & constant-time verification", () => {
  it("compares UTF-8 strings and hex digests in constant time and rejects length/format mismatches", () => {
    expect(constantTimeEqualUtf8("abc123", "abc123")).toBe(true);
    expect(constantTimeEqualUtf8("abc123", "abc124")).toBe(false);
    expect(constantTimeEqualUtf8("abc", "abcd")).toBe(false);

    expect(constantTimeEqualHex("a1b2c3", "A1B2C3")).toBe(true);
    expect(constantTimeEqualHex("a1b2c3", "a1b2c4")).toBe(false);
    expect(constantTimeEqualHex("abc", "abc")).toBe(false); // odd length
    expect(constantTimeEqualHex("zzzz", "zzzz")).toBe(false); // non-hex
    expect(constantTimeEqualHex("", "")).toBe(false);
  });

  it("verifies PAYCOMET SHA-512 IPN notification signature against a fixed golden vector", () => {
    const goldenSignature =
      "c7cb439e33d21355446f7c685bf8af0efbbc55334e26c8437032951568609055ae4e5bbe683893b79ded04967f22c8a6a8f7fdbe6d0375a4b8b1e45a4a2b7319";

    expect(
      verifyPaycometNotificationSignature({
        merchantCode: "MERCH01",
        password: "secretpass",
        terminal: "12345",
        transactionType: "1",
        order: "ORD-001",
        amount: "5000",
        currency: "EUR",
        signature: goldenSignature,
      }),
    ).toBe(true);

    // Tampered amount must fail
    expect(
      verifyPaycometNotificationSignature({
        merchantCode: "MERCH01",
        password: "secretpass",
        terminal: "12345",
        transactionType: "1",
        order: "ORD-001",
        amount: "5001",
        currency: "EUR",
        signature: goldenSignature,
      }),
    ).toBe(false);
  });

  it("matches fixed golden vector and enforces expiry/clock-skew bounds for Sabadell return tokens", () => {
    const client = createSabadellClient({ tokenSecret: GOLDEN_SECRET });
    const goldenToken = "mnf965fk.f2471af06839dc5a7ff084bc4cce072d";

    expect(client.signReturnToken("ORD-001", FIXED_NOW_MS)).toBe(goldenToken);
    expect(client.verifyReturnToken("ORD-001", goldenToken, FIXED_NOW_MS)).toBe(true);
    expect(client.verifyReturnToken("ORD-002", goldenToken, FIXED_NOW_MS)).toBe(false);
    // Exact 24h boundary passes; 24h + 1ms fails
    expect(client.verifyReturnToken("ORD-001", goldenToken, FIXED_NOW_MS + 24 * 3600 * 1000)).toBe(
      true,
    );
    expect(
      client.verifyReturnToken("ORD-001", goldenToken, FIXED_NOW_MS + 24 * 3600 * 1000 + 1),
    ).toBe(false);
    // Future clock skew > 60s fails
    expect(client.verifyReturnToken("ORD-001", goldenToken, FIXED_NOW_MS - 60_001)).toBe(false);
  });

  it("matches fixed golden vectors for order receipt and client bill HMAC tokens", () => {
    const orderTokens = createOrderReceiptTokenService(GOLDEN_SECRET);
    const goldenOrderTok = "a3d701f300528b6774ce11bc464594d5";
    expect(orderTokens.signToken("ORD-001")).toBe(goldenOrderTok);
    expect(orderTokens.verifyToken("ORD-001", goldenOrderTok)).toBe(true);
    expect(orderTokens.verifyToken("ORD-002", goldenOrderTok)).toBe(false);
    expect(orderTokens.verifyToken("ORD-001", `${goldenOrderTok.slice(0, 31)}0`)).toBe(false);

    const billTokens = createBillTokenService(GOLDEN_SECRET);
    const goldenBillTok = "c89e729ba2ae669b87c966dc9db02926";
    expect(billTokens.signToken("cli-42", "2026-04-15")).toBe(goldenBillTok);
    expect(billTokens.verifyToken("cli-42", "2026-04-15", goldenBillTok)).toBe(true);
    expect(billTokens.verifyToken("cli-42", "2026-04-16", goldenBillTok)).toBe(false);
  });

  it("matches fixed golden vector and enforces action/expiry boundaries for newsletter tokens", () => {
    const nlTokens = createNewsletterTokenService(GOLDEN_SECRET);
    const goldenNlToken =
      "eyJhIjoiY29uZmlybSIsImUiOiJhbmFAZXhhbXBsZS5jb20iLCJsIjoiZXMiLCJleHAiOjE3NzUxNzI4MDAwMDB9.30b9c35c3ea17d6cdbf469f7ef90fc72";

    expect(nlTokens.signConfirmToken("Ana@Example.com", "es", FIXED_NOW_MS)).toBe(goldenNlToken);
    expect(nlTokens.verifyToken(goldenNlToken, "confirm", FIXED_NOW_MS)).toEqual({
      action: "confirm",
      email: "ana@example.com",
      locale: "es",
      exp: FIXED_NOW_MS + 48 * 3600 * 1000,
    });
    // Action mismatch rejected
    expect(nlTokens.verifyToken(goldenNlToken, "unsubscribe", FIXED_NOW_MS)).toBeNull();
    // Exact exp boundary passes; exp + 1ms rejected
    expect(
      nlTokens.verifyToken(goldenNlToken, "confirm", FIXED_NOW_MS + 48 * 3600 * 1000),
    ).not.toBeNull();
    expect(
      nlTokens.verifyToken(goldenNlToken, "confirm", FIXED_NOW_MS + 48 * 3600 * 1000 + 1),
    ).toBeNull();
  });

  it("matches fixed golden vector and rejects tampered or expired desktop session tokens", () => {
    const sessionTokens = createDesktopSessionTokenService(GOLDEN_SECRET);
    const goldenDsToken =
      "eyJ2IjoxLCJzaWQiOiJzaWQtZ29sZGVuLTEiLCJ1IjoiYWRtLTEiLCJrIjoiYWRtaW4iLCJsIjoyLCJzdWIiOiJhZG1pbjphZG0tMSIsImlhdCI6MTc3NTAwMDAwMDAwMCwiZXhwIjoxNzc3NTkyMDAwMDAwfQ.UDo2-4MJiFIczM6JPC22Mi4U3Y2paTkABNbeC9UI8tM";

    expect(
      sessionTokens.signToken(
        { userId: "adm-1", adminLevel: 2, sid: "sid-golden-1" },
        FIXED_NOW_MS,
      ),
    ).toBe(goldenDsToken);

    const verified = sessionTokens.verifyToken(goldenDsToken, FIXED_NOW_MS);
    expect(verified).toMatchObject({
      sid: "sid-golden-1",
      userId: "adm-1",
      kind: "admin",
      adminLevel: 2,
      subject: "admin:adm-1",
    });

    // Tampered signature rejected
    expect(sessionTokens.verifyToken(`${goldenDsToken.slice(0, -1)}A`, FIXED_NOW_MS)).toBeNull();
    // Expired 1ms past 30-day TTL rejected
    expect(sessionTokens.verifyToken(goldenDsToken, FIXED_NOW_MS + 30 * 86_400_000 + 1)).toBeNull();
  });
});
