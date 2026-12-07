import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import {
  createSabadellClient,
  validateChallengeUrl,
  verifyPaycometNotificationSignature,
  type SabadellClient,
} from "../payments/sabadell.js";
import {
  CheckoutError,
  computeAuthoritativeOrderQuote,
  confirmSabadellOrder,
  createPendingSabadellOrder,
} from "./checkout.js";

function createCheckoutTestDb(
  initialDocs: {
    orders?: Array<Record<string, unknown>>;
    cash?: Array<Record<string, unknown>>;
    users?: Array<Record<string, unknown>>;
  } = {},
) {
  const orders = [...(initialDocs.orders ?? [])];
  const cash = [...(initialDocs.cash ?? [])];
  const users = [...(initialDocs.users ?? [])];

  const treatments = [
    {
      _id: "641f447ae6e56816dae57001",
      id: "TRT-101",
      type: "Faciales",
      title: "Higiene Facial",
      price: 50,
      position: 1,
      photo: "",
      description: "Limpieza facial",
      canBookOnline: true,
      creation: 1511391600000,
      active: true,
      averageDuration: 60,
      equipments: [],
      needRoom: true,
      deleted: false,
    },
  ];

  const products = [
    {
      _id: "641f447ae6e56816dae57002",
      id: "PRD-201",
      created: 1511391600000,
      brand: "Natura Bissé",
      category: "Limpieza",
      position: 1,
      title: "Gel Limpiador",
      quantity: "200ml",
      price: 40,
      description: "Limpiador suave",
      photo: "",
      available: true,
      color: "",
      online: true,
      launchDate: 0,
      visibility: true,
      deleted: false,
    },
    {
      _id: "641f447ae6e56816dae57003",
      id: "PRD-202",
      created: 1511391600000,
      brand: "Biologique Recherche",
      category: "Lociones",
      position: 2,
      title: "Lotion P50",
      quantity: "150ml",
      price: 75,
      description: "Loción exfoliante",
      photo: "",
      available: true,
      color: "",
      online: true,
      launchDate: 0,
      visibility: true,
      deleted: false,
    },
  ];

  const bonusCards = [
    {
      _id: "641f447ae6e56816dae57004",
      id: "TAR-301",
      position: 1,
      title: "Bono 3 Higiene Facial",
      description: "Pack 3 sesiones",
      price: 120,
      from: 0,
      to: Date.now() + 86_400_000,
      credit: 0,
      treatments: [{ id: "TRT-101", quantity: 3 }],
      deleted: false,
    },
  ];

  const beautyParties = [
    {
      _id: "641f447ae6e56816dae57005",
      id: "BEA-401",
      photo: "",
      price: 180,
      title: "Beauty Party Privada",
      description: "Para grupos",
      deleted: false,
      created: 1511391600000,
    },
  ];

  const matchesId = (doc: Record<string, unknown>, filter: Record<string, unknown>): boolean => {
    if ("checkoutNonce" in filter) {
      const tsCond = filter.timestamp as { $gte?: number } | undefined;
      return (
        doc.checkoutNonce === filter.checkoutNonce &&
        (!tsCond?.$gte || Number(doc.timestamp ?? 0) >= tsCond.$gte)
      );
    }
    if ("orderId" in filter) {
      return doc.orderId === filter.orderId;
    }
    if ("$or" in filter && Array.isArray(filter.$or)) {
      const wantPaid = "payed" in filter ? filter.payed : undefined;
      if (wantPaid !== undefined && doc.payed !== wantPaid) return false;
      return filter.$or.some(
        (clause: Record<string, unknown>) => String(doc._id) === String(clause._id),
      );
    }
    if ("_id" in filter) {
      const wantPaid = "payed" in filter ? filter.payed : undefined;
      if (wantPaid !== undefined && doc.payed !== wantPaid) return false;
      return String(doc._id) === String(filter._id);
    }
    if ("email" in filter) {
      return String(doc.email).toLowerCase() === String(filter.email).toLowerCase();
    }
    return false;
  };

  const makeCursor = <T>(rows: T[]) => ({
    toArray: async () => rows,
    sort: () => makeCursor(rows),
    limit: () => makeCursor(rows),
    next: async () => rows[0] ?? null,
  });

  const db = {
    collection(name: string) {
      if (name === "treatments") return { find: () => makeCursor(treatments) };
      if (name === "products") return { find: () => makeCursor(products) };
      if (name === "bonusCards") return { find: () => makeCursor(bonusCards) };
      if (name === "beautyParties") return { find: () => makeCursor(beautyParties) };
      if (name === "promotions") return { find: () => makeCursor([]) };
      if (name === "settings") {
        return {
          findOne: async () => ({
            _id: "settings-1",
            freeChargeLimit: 60,
            sendingCharge: 6,
            bookingOnlineEnabled: true,
            cashAdjustments: {},
            minDaysHolidayRequest: 15,
          }),
        };
      }
      if (name === "users") {
        return {
          findOne: async (filter: Record<string, unknown>) => {
            if ("$or" in filter && Array.isArray(filter.$or)) {
              for (const clause of filter.$or) {
                const emailVal = (clause as { email?: unknown }).email;
                if (typeof emailVal === "string") {
                  const found = users.find(
                    (u) => String(u.email).toLowerCase() === emailVal.toLowerCase(),
                  );
                  if (found) return found;
                }
              }
              return null;
            }
            return users.find((u) => matchesId(u, filter)) ?? null;
          },
          insertOne: async (doc: Record<string, unknown>) => {
            users.push(doc);
            return { insertedId: doc._id };
          },
          updateOne: async (
            filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown> },
          ) => {
            const target = users.find((u) => matchesId(u, filter));
            if (target && update.$set) {
              Object.assign(target, update.$set);
            }
            return { matchedCount: target ? 1 : 0, modifiedCount: target ? 1 : 0 };
          },
        };
      }
      if (name === "orders") {
        return {
          findOne: async (filter: Record<string, unknown>) =>
            orders.find((o) => matchesId(o, filter)) ?? null,
          insertOne: async (doc: Record<string, unknown>) => {
            orders.push(doc);
            return { insertedId: doc._id };
          },
          updateOne: async (
            filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown> },
          ) => {
            const target = orders.find((o) => matchesId(o, filter));
            if (target && update.$set) {
              Object.assign(target, update.$set);
            }
            return { matchedCount: target ? 1 : 0, modifiedCount: target ? 1 : 0 };
          },
          findOneAndUpdate: async (
            filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown> },
          ) => {
            const target = orders.find((o) => matchesId(o, filter));
            if (!target) return null;
            if (update.$set) {
              Object.assign(target, update.$set);
            }
            return target;
          },
        };
      }
      if (name === "cash") {
        return {
          findOne: async (filter: Record<string, unknown>) =>
            cash.find((c) => matchesId(c, filter)) ?? null,
          insertOne: async (doc: Record<string, unknown>) => {
            cash.push(doc);
            return { insertedId: doc._id };
          },
        };
      }
      if (name === "centers") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [],
            }),
          }),
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;

  return { db, orders, cash, users };
}

function createMockSabadell(overrides: Partial<SabadellClient> = {}): SabadellClient {
  const real = createSabadellClient({
    apiKey: "test-api-key",
    terminal: 58952,
    jetId: "test-jet-id",
    merchantCode: "MERCHANT01",
    password: "secret-password",
    testMode: true,
    tokenSecret: "unit-test-hmac-secret-32-chars!!",
  });

  return {
    ...real,
    addUser: vi.fn(async () => ({ errorCode: 0, idUser: 999111, tokenUser: "tok_user_1" })),
    executePurchase: vi.fn(async (input) => ({
      errorCode: 0,
      order: input.orderId,
      amount: input.amountCents,
      currency: "EUR",
      authCode: "AUTH01",
      idUser: input.idUser,
      tokenUser: input.tokenUser,
    })),
    orderInfo: vi.fn(async (orderId) => ({
      errorCode: 0,
      payment: {
        order: orderId,
        state: 1,
        stateName: "Completado",
        response: "OK",
        terminal: 58952,
        amount: "4600",
        currency: "EUR",
        authCode: "AUTH01",
      },
    })),
    ...overrides,
  };
}

describe("Sabadell checkout security and pricing", () => {
  it("computes authoritative prices, bundle discounts, gift totals, and shipping on the server", async () => {
    const { db } = createCheckoutTestDb();

    // 1x PRD-201 (40€ < 60€ -> +6€ shipping = 46€) + 3x TRT-101 (150€ - 30€ bonus TAR-301 = 120€)
    const quote = await computeAuthoritativeOrderQuote(
      db,
      {
        items: [
          { id: "PRD-201", kind: "product", quantity: 1 },
          { id: "TRT-101", kind: "treatment", quantity: 3 },
        ],
        gifts: [{ name: "Lucia", treatmentIds: ["TRT-101"], credit: 30 }],
      },
      { authenticated: false },
    );

    expect(quote.hasProducts).toBe(true);
    expect(quote.requiresAuth).toBe(false);
    expect(quote.productsSubtotalCents).toBe(4000);
    expect(quote.bundleDiscountCents).toBe(3000);
    expect(quote.shippingCents).toBe(600);
    expect(quote.gifts[0]?.totalCents).toBe(8000);
    expect(quote.totalCents).toBe(4000 + 15000 + 8000 - 3000 + 600);
  });

  it("requires authentication when cart contains restricted Biologique Recherche products", async () => {
    const { db } = createCheckoutTestDb();

    const guestQuote = await computeAuthoritativeOrderQuote(
      db,
      { items: [{ id: "PRD-202", kind: "product", quantity: 1 }], gifts: [] },
      { authenticated: false },
    );
    expect(guestQuote.requiresAuth).toBe(true);

    await expect(
      createPendingSabadellOrder(
        db,
        {
          email: "guest@example.com",
          items: [{ id: "PRD-202", kind: "product", quantity: 1 }],
          gifts: [],
          sendTo: {
            name: "Lucia",
            address: "Calle Salitre 11",
            city: "Malaga",
            cap: "29002",
            tel: "611223344",
          },
          acceptTerms: true,
          expectedTotalCents: 7500,
          locale: "es",
        },
        { authenticatedCustomer: null },
      ),
    ).rejects.toMatchObject({ code: "AUTH_REQUIRED" });
  });

  it("rejects tampered expectedTotalCents, invalid Spanish postal codes, and duplicate nonces", async () => {
    const { db } = createCheckoutTestDb();

    await expect(
      createPendingSabadellOrder(db, {
        email: "lucia@example.com",
        items: [{ id: "PRD-201", kind: "product", quantity: 1 }],
        gifts: [],
        sendTo: {
          name: "Lucia",
          address: "Calle Salitre 11",
          city: "Malaga",
          cap: "29002",
          tel: "611223344",
        },
        acceptTerms: true,
        expectedTotalCents: 100, // tampered! real total is 4600
        locale: "es",
      }),
    ).rejects.toMatchObject({ code: "PRICE_CHANGED" });

    await expect(
      createPendingSabadellOrder(db, {
        email: "lucia@example.com",
        items: [{ id: "PRD-201", kind: "product", quantity: 1 }],
        gifts: [],
        sendTo: {
          name: "Lucia",
          address: "Calle Salitre 11",
          city: "Malaga",
          cap: "99999", // invalid Spanish postal code
          tel: "611223344",
        },
        acceptTerms: true,
        expectedTotalCents: 4600,
        locale: "es",
      }),
    ).rejects.toMatchObject({ code: "INVALID_SHIPPING" });

    const created = await createPendingSabadellOrder(db, {
      email: "lucia@example.com",
      items: [{ id: "PRD-201", kind: "product", quantity: 1 }],
      gifts: [],
      sendTo: {
        name: "Lucia",
        address: "Calle Salitre 11",
        city: "Malaga",
        cap: "29002",
        tel: "611223344",
      },
      acceptTerms: true,
      expectedTotalCents: 4600,
      locale: "es",
      checkoutNonce: "nonce-12345678",
    });
    expect(created.quote.totalCents).toBe(4600);

    await expect(
      createPendingSabadellOrder(db, {
        email: "lucia@example.com",
        items: [{ id: "PRD-201", kind: "product", quantity: 1 }],
        gifts: [],
        sendTo: {
          name: "Lucia",
          address: "Calle Salitre 11",
          city: "Malaga",
          cap: "29002",
          tel: "611223344",
        },
        acceptTerms: true,
        expectedTotalCents: 4600,
        locale: "es",
        checkoutNonce: "nonce-12345678",
      }),
    ).rejects.toMatchObject({ code: "DUPLICATE_SUBMISSION" });
  });

  it("validates 3DS challenge URLs and PAYCOMET SHA-512 notification signatures", () => {
    expect(validateChallengeUrl("https://acs.bank.example/3ds?tx=1")).toBe(
      "https://acs.bank.example/3ds?tx=1",
    );
    expect(validateChallengeUrl("http://insecure.example/3ds")).toBeNull();
    expect(validateChallengeUrl("javascript:alert(1)")).toBeNull();

    const md5Pass = createHash("md5").update("secret-password", "utf8").digest("hex");
    const sig = createHash("sha512")
      .update(`MERCHANT01589521ord-1234600EUR${md5Pass}`, "utf8")
      .digest("hex");

    expect(
      verifyPaycometNotificationSignature({
        merchantCode: "MERCHANT01",
        password: "secret-password",
        terminal: "58952",
        transactionType: "1",
        order: "ord-123",
        amount: "4600",
        currency: "EUR",
        signature: sig,
      }),
    ).toBe(true);

    expect(
      verifyPaycometNotificationSignature({
        merchantCode: "MERCHANT01",
        password: "secret-password",
        terminal: "58952",
        transactionType: "1",
        order: "ord-123",
        amount: "100", // tampered amount
        currency: "EUR",
        signature: sig,
      }),
    ).toBe(false);
  });

  it("enforces Origin CSRF, executes Sabadell purchase, confirms atomically once, and sends Gift PDF email", async () => {
    const { db, orders, cash } = createCheckoutTestDb();
    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
      },
    };

    let dynamicOrderAmount = "12000";
    const sabadell = createMockSabadell({
      executePurchase: vi.fn(async (input) => {
        dynamicOrderAmount = String(input.amountCents);
        return {
          errorCode: 0,
          order: input.orderId,
          amount: input.amountCents,
          currency: "EUR",
          challengeUrl: "https://acs.sabadell.example/challenge?id=1",
          idUser: input.idUser,
          tokenUser: input.tokenUser,
        };
      }),
      orderInfo: vi.fn(async (orderId) => ({
        errorCode: 0,
        payment: {
          order: orderId,
          state: 1,
          stateName: "Completado",
          response: "OK",
          terminal: 58952,
          amount: dynamicOrderAmount,
          currency: "EUR",
          authCode: "AUTH99",
        },
      })),
    });

    const app = createApp({
      db,
      sabadell,
      mailer,
      webOrigin: "http://localhost:3000",
      corsOrigins: ["http://localhost:3000"],
    });

    // 1. Cross-origin CSRF POST is blocked with 403
    const csrfRes = await app.request("/api/sabadell/checkout", {
      method: "POST",
      headers: {
        Origin: "https://evil-attacker.example",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ paytpvToken: "tok_12345678", checkoutPayload: "{}" }),
    });
    expect(csrfRes.status).toBe(403);

    // 2. Valid Sabadell checkout creates order and redirects to 3DS challengeUrl
    const checkoutPayload = JSON.stringify({
      email: "lucia@example.com",
      items: [],
      gifts: [{ name: "Ana", treatmentIds: ["TRT-101"], credit: 70, message: "Feliz cumple" }],
      acceptTerms: true,
      expectedTotalCents: 12000,
      locale: "es",
      checkoutNonce: "nonce-gift-001",
    });

    const payRes = await app.request("/api/sabadell/checkout", {
      method: "POST",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        paytpvToken: "jet_tok_valid_123456",
        checkoutPayload,
        locale: "es",
      }),
    });
    expect(payRes.status).toBe(303);
    expect(payRes.headers.get("location")).toBe("https://acs.sabadell.example/challenge?id=1");
    expect(orders).toHaveLength(1);
    expect(orders[0]?.payed).toBe(false);
    const createdOrderId = String(orders[0]?._id);

    // 3. Unauthenticated confirm without valid HMAC return token is blocked (IDOR protection)
    const badConfirmRes = await app.request("/api/sabadell/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: createdOrderId,
        token: "forged.00000000000000000000000000000000",
      }),
    });
    expect(badConfirmRes.status).toBe(403);

    // 4. Confirm with valid HMAC return token completes payment, records cash once, and sends Gift PDF email
    const validToken = sabadell.signReturnToken(createdOrderId);
    const confirmRes = await app.request("/api/sabadell/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: createdOrderId, token: validToken }),
    });
    expect(confirmRes.status).toBe(200);
    const confirmedJson = (await confirmRes.json()) as {
      orderId: string;
      payed: boolean;
      amountCents: number;
      gifts: Array<{ id: string }>;
    };
    expect(confirmedJson.orderId).toBe(createdOrderId);
    expect(confirmedJson.payed).toBe(true);
    expect(confirmedJson.amountCents).toBe(12000);
    expect(confirmedJson.gifts[0]?.id).toBe(`${createdOrderId}-0`);
    expect(cash).toHaveLength(1);
    expect(cash[0]).toMatchObject({ type: "sabadell", amount: 120, orderId: createdOrderId });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.attachments).toHaveLength(2);
    expect(sentEmails[0]?.attachments?.[0]?.filename).toMatch(/^pedido-.*\.pdf$/);
    expect(sentEmails[0]?.attachments?.[0]?.contentType).toBe("application/pdf");
    expect(sentEmails[0]?.attachments?.[1]?.filename).toBe("regalo-ana.pdf");
    expect(sentEmails[0]?.attachments?.[1]?.contentType).toBe("application/pdf");

    // 5. Repeat confirmation is idempotent (no duplicate cash, no duplicate email)
    const repeatRes = await app.request("/api/sabadell/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: createdOrderId, token: validToken }),
    });
    expect(repeatRes.status).toBe(200);
    expect(cash).toHaveLength(1);
    expect(sentEmails).toHaveLength(1);
  });

  it("rejects confirmation if PAYCOMET orderInfo reports a mismatched amount", async () => {
    const { db, orders } = createCheckoutTestDb({
      orders: [
        {
          _id: "641f447ae6e56816dae57999",
          amount: 4600,
          cart: [{ id: "PRD-201", used: false }],
          created: "2026-12-07T10:00:00.000Z",
          timestamp: Date.now(),
          email: "lucia@example.com",
          payed: false,
          userId: "user-1",
          gifts: [],
        },
      ],
    });
    const sabadell = createMockSabadell({
      orderInfo: vi.fn(async (orderId) => ({
        errorCode: 0,
        payment: {
          order: orderId,
          state: 1,
          response: "OK",
          terminal: 58952,
          amount: "100", // tampered amount at gateway!
          currency: "EUR",
        },
      })),
    });

    await expect(
      confirmSabadellOrder(db, sabadell, {
        orderId: "641f447ae6e56816dae57999",
        trustedWebhook: true,
        webOrigin: "http://localhost:3000",
      }),
    ).rejects.toBeInstanceOf(CheckoutError);
    expect(orders[0]?.payed).toBe(false);
  });
});
