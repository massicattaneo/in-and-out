import type { AuthSessionUser, getPinoLogger } from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import { ObjectId, type Db, type Document } from "mongodb";
import QRCode from "qrcode";
import type { AuthInstance } from "../auth/auth.js";
import type { SabadellClient } from "../payments/sabadell.js";
import { createOrderPdfBuffer } from "../pdf/createOrderPdf.js";
import type { OrderReceiptTokenService } from "../pdf/orderReceiptToken.js";
import { buildOrderPdfPayloadFromDoc } from "../repositories/checkout.js";
import { normalizeEmail, resolveAuthenticatedCustomer } from "../repositories/customerAccount.js";

export interface RegisterOrderPdfRoutesOptions {
  db?: Db;
  auth?: AuthInstance;
  sabadell?: SabadellClient;
  orderReceiptTokens: OrderReceiptTokenService;
  webOrigin: string;
  logger: ReturnType<typeof getPinoLogger>;
}

const VALID_QR_ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/;

function buildOrderIdFilter(orderId: string): Record<string, unknown> {
  const clean = orderId.trim();
  if (ObjectId.isValid(clean)) {
    return { $or: [{ _id: new ObjectId(clean) }, { _id: clean as unknown as ObjectId }] };
  }
  return { _id: clean as unknown as ObjectId };
}

async function resolveSessionCustomer(
  auth: AuthInstance | undefined,
  db: Db,
  headers: Headers,
): Promise<AuthSessionUser | null> {
  if (!auth) return null;
  try {
    const session = await auth.api.getSession({ headers });
    if (!session?.user) return null;
    return await resolveAuthenticatedCustomer(db, session.user);
  } catch {
    return null;
  }
}

function customerOwnsOrder(customer: AuthSessionUser, orderDoc: Document): boolean {
  if (customer.role === "admin" || customer.role === "worker") return true;
  if (!customer.emailVerified) return false;
  const orderEmail = typeof orderDoc.email === "string" ? normalizeEmail(orderDoc.email) : "";
  const orderUserId = orderDoc.userId ? String(orderDoc.userId) : "";
  if (orderEmail && customer.email === orderEmail) return true;
  if (customer.legacyUserId && orderUserId && customer.legacyUserId === orderUserId) return true;
  return false;
}

/** Registers authenticated/signed PDF order receipt download endpoints and client/order QR code generation. */
export function registerOrderPdfRoutes(app: Hono, options: RegisterOrderPdfRoutesOptions) {
  const handleOrderPdfRequest = async (c: Context) => {
    const orderId = (c.req.param("orderId") ?? "").trim();
    if (!orderId || orderId.length > 64) {
      return c.json({ error: "Invalid order ID" }, 400);
    }

    if (!options.db) {
      return c.json({ error: "Database connection unavailable" }, 503);
    }

    const token = (c.req.query("token") ?? "").trim();
    const hasSignedToken = Boolean(
      token &&
      (options.orderReceiptTokens.verifyToken(orderId, token) ||
        options.sabadell?.verifyReturnToken(orderId, token)),
    );

    const customer = hasSignedToken
      ? null
      : await resolveSessionCustomer(options.auth, options.db, c.req.raw.headers);

    if (!hasSignedToken && !customer) {
      return c.json(
        { error: token ? "Invalid receipt token" : "Authentication required" },
        token ? 403 : 401,
      );
    }

    const orderDoc = await options.db.collection("orders").findOne(buildOrderIdFilter(orderId));

    if (!orderDoc) {
      return c.json({ error: "Order not found" }, 404);
    }

    if (!hasSignedToken && customer && !customerOwnsOrder(customer, orderDoc)) {
      return c.json({ error: "Forbidden" }, 403);
    }

    const locale: "es" | "en" =
      c.req.query("lang") === "en" || (c.req.query("lang") !== "es" && orderDoc.locale === "en")
        ? "en"
        : "es";
    const download = c.req.query("download") === "1" || c.req.query("download") === "true";

    const payload = await buildOrderPdfPayloadFromDoc(options.db, orderDoc, {
      locale,
      webOrigin: options.webOrigin,
    });
    const pdfBuffer = await createOrderPdfBuffer(payload);

    const shortId = orderId.slice(-8).toLowerCase() || "pedido";
    const dispositionType = download ? "attachment" : "inline";

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${dispositionType}; filename="pedido-${shortId}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  };

  app.get("/api/order-pdf/:orderId", handleOrderPdfRequest);
  app.get("/api/pdf/:orderId", handleOrderPdfRequest);

  app.get("/api/qr-code/:id", async (c) => {
    const id = (c.req.param("id") ?? "").trim();
    if (!VALID_QR_ID_RE.test(id)) {
      return c.json({ error: "Invalid QR identifier" }, 400);
    }

    const token = (c.req.query("token") ?? "").trim();
    const hasSignedToken = Boolean(
      token &&
      (options.orderReceiptTokens.verifyToken(id, token) ||
        options.sabadell?.verifyReturnToken(id, token)),
    );

    if (!hasSignedToken) {
      if (!options.db) {
        return c.json({ error: "Authentication required" }, 401);
      }
      const customer = await resolveSessionCustomer(options.auth, options.db, c.req.raw.headers);
      if (!customer) {
        return c.json(
          { error: token ? "Invalid QR token" : "Authentication required" },
          token ? 403 : 401,
        );
      }

      const isSelfCustomer =
        id === customer.id || (customer.legacyUserId && id === customer.legacyUserId);
      if (customer.role === "customer" && !isSelfCustomer) {
        const ownedOrder = await options.db.collection("orders").findOne(buildOrderIdFilter(id));
        if (!ownedOrder || !customerOwnsOrder(customer, ownedOrder)) {
          return c.json({ error: "Forbidden" }, 403);
        }
      }
    }

    try {
      const pngBuffer = await QRCode.toBuffer(id, {
        width: 280,
        margin: 1,
        color: {
          dark: "#111111",
          light: "#ffffff",
        },
      });

      return new Response(new Uint8Array(pngBuffer), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "private, max-age=3600",
        },
      });
    } catch (err) {
      options.logger.warn({ err, id }, "Failed to render QR code PNG");
      return c.json({ error: "Failed to generate QR code" }, 500);
    }
  });
}
