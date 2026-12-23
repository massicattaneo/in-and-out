import { assertNever, type AuthSessionUser, type getPinoLogger } from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import { ObjectId, type Db, type Document } from "mongodb";
import QRCode from "qrcode";
import { z } from "zod";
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

const orderPdfParamsSchema = z.object({
  orderId: z.string().trim().min(1).max(64),
});

const orderPdfQuerySchema = z.object({
  token: z.string().trim().max(256).optional(),
  lang: z.enum(["es", "en"]).optional(),
  download: z.string().trim().max(16).optional(),
});

const qrCodeParamsSchema = z.object({
  id: z.string().trim().regex(VALID_QR_ID_RE),
});

const qrCodeQuerySchema = z.object({
  token: z.string().trim().max(256).optional(),
});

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
  logger: ReturnType<typeof getPinoLogger>,
): Promise<AuthSessionUser | null> {
  if (!auth) return null;
  try {
    const session = await auth.api.getSession({ headers });
    if (!session?.user) return null;
    return await resolveAuthenticatedCustomer(db, session.user);
  } catch (err) {
    logger.warn({ err }, "Failed to resolve customer session for order PDF/QR request");
    return null;
  }
}

function customerOwnsOrder(customer: AuthSessionUser, orderDoc: Document): boolean {
  switch (customer.role) {
    case "admin":
    case "worker":
      return true;
    case "customer": {
      if (!customer.emailVerified) return false;
      const orderEmail = typeof orderDoc.email === "string" ? normalizeEmail(orderDoc.email) : "";
      const orderUserId = orderDoc.userId ? String(orderDoc.userId) : "";
      if (orderEmail && customer.email === orderEmail) return true;
      if (customer.legacyUserId && orderUserId && customer.legacyUserId === orderUserId) {
        return true;
      }
      return false;
    }
    default:
      return assertNever(customer.role, "customerOwnsOrder");
  }
}

function isStaffRole(role: AuthSessionUser["role"]): boolean {
  switch (role) {
    case "admin":
    case "worker":
      return true;
    case "customer":
      return false;
    default:
      return assertNever(role, "isStaffRole");
  }
}

function hasValidSignedToken(
  subjectId: string,
  token: string,
  options: Pick<RegisterOrderPdfRoutesOptions, "orderReceiptTokens" | "sabadell">,
): boolean {
  if (!token) return false;
  return (
    options.orderReceiptTokens.verifyToken(subjectId, token) ||
    Boolean(options.sabadell?.verifyReturnToken(subjectId, token))
  );
}

function parseOrderPdfQuery(c: Context) {
  const rawLang = c.req.query("lang");
  const parsed = orderPdfQuerySchema.safeParse({
    token: c.req.query("token"),
    lang: rawLang === "es" || rawLang === "en" ? rawLang : undefined,
    download: c.req.query("download"),
  });
  return parsed.success ? parsed.data : {};
}

function resolvePdfLocale(queryLang: "es" | "en" | undefined, orderDoc: Document): "es" | "en" {
  if (queryLang) return queryLang;
  return orderDoc.locale === "en" ? "en" : "es";
}

type OrderPdfAccessResult =
  { ok: true; orderDoc: Document } | { ok: false; error: string; status: 401 | 403 | 404 };

async function authorizeOrderPdfAccess(params: {
  c: Context;
  orderId: string;
  token: string;
  db: Db;
  options: RegisterOrderPdfRoutesOptions;
}): Promise<OrderPdfAccessResult> {
  const { c, orderId, token, db, options } = params;
  if (hasValidSignedToken(orderId, token, options)) {
    const orderDoc = await db.collection("orders").findOne(buildOrderIdFilter(orderId));
    return orderDoc ? { ok: true, orderDoc } : { ok: false, error: "Order not found", status: 404 };
  }

  const customer = await resolveSessionCustomer(
    options.auth,
    db,
    c.req.raw.headers,
    options.logger,
  );
  if (!customer) {
    return token
      ? { ok: false, error: "Invalid receipt token", status: 403 }
      : { ok: false, error: "Authentication required", status: 401 };
  }

  const orderDoc = await db.collection("orders").findOne(buildOrderIdFilter(orderId));
  if (!orderDoc) {
    return { ok: false, error: "Order not found", status: 404 };
  }

  if (!customerOwnsOrder(customer, orderDoc)) {
    return { ok: false, error: "Forbidden", status: 403 };
  }

  return { ok: true, orderDoc };
}

async function handleOrderPdfRequest(c: Context, options: RegisterOrderPdfRoutesOptions) {
  const parsedParams = orderPdfParamsSchema.safeParse({ orderId: c.req.param("orderId") });
  if (!parsedParams.success) {
    return c.json({ error: "Invalid order ID" }, 400);
  }
  if (!options.db) {
    return c.json({ error: "Database connection unavailable" }, 503);
  }

  const { orderId } = parsedParams.data;
  const query = parseOrderPdfQuery(c);
  const access = await authorizeOrderPdfAccess({
    c,
    orderId,
    token: query.token ?? "",
    db: options.db,
    options,
  });
  if (!access.ok) {
    return c.json({ error: access.error }, access.status);
  }

  const locale = resolvePdfLocale(query.lang, access.orderDoc);
  const download = query.download === "1" || query.download === "true";
  const payload = await buildOrderPdfPayloadFromDoc(options.db, access.orderDoc, {
    locale,
    webOrigin: options.webOrigin,
    logger: options.logger,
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
}

type QrAccessResult = { ok: true } | { ok: false; error: string; status: 401 | 403 };

async function canCustomerAccessQrTarget(
  db: Db,
  customer: AuthSessionUser,
  id: string,
): Promise<boolean> {
  if (isStaffRole(customer.role)) return true;
  const isSelfCustomer =
    id === customer.id || Boolean(customer.legacyUserId && id === customer.legacyUserId);
  if (isSelfCustomer) return true;
  const ownedOrder = await db.collection("orders").findOne(buildOrderIdFilter(id));
  return Boolean(ownedOrder && customerOwnsOrder(customer, ownedOrder));
}

async function authorizeQrCodeAccess(params: {
  c: Context;
  id: string;
  token: string;
  options: RegisterOrderPdfRoutesOptions;
}): Promise<QrAccessResult> {
  const { c, id, token, options } = params;
  if (hasValidSignedToken(id, token, options)) {
    return { ok: true };
  }
  if (!options.db) {
    return { ok: false, error: "Authentication required", status: 401 };
  }

  const customer = await resolveSessionCustomer(
    options.auth,
    options.db,
    c.req.raw.headers,
    options.logger,
  );
  if (!customer) {
    return token
      ? { ok: false, error: "Invalid QR token", status: 403 }
      : { ok: false, error: "Authentication required", status: 401 };
  }

  const allowed = await canCustomerAccessQrTarget(options.db, customer, id);
  return allowed ? { ok: true } : { ok: false, error: "Forbidden", status: 403 };
}

async function handleQrCodeRequest(c: Context, options: RegisterOrderPdfRoutesOptions) {
  const parsedParams = qrCodeParamsSchema.safeParse({ id: c.req.param("id") });
  if (!parsedParams.success) {
    return c.json({ error: "Invalid QR identifier" }, 400);
  }
  const { id } = parsedParams.data;
  const parsedQuery = qrCodeQuerySchema.safeParse({ token: c.req.query("token") });
  const token = parsedQuery.success ? (parsedQuery.data.token ?? "") : "";

  const access = await authorizeQrCodeAccess({ c, id, token, options });
  if (!access.ok) {
    return c.json({ error: access.error }, access.status);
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
}

/** Registers authenticated/signed PDF order receipt download endpoints and client/order QR code generation. */
export function registerOrderPdfRoutes(app: Hono, options: RegisterOrderPdfRoutesOptions) {
  const onOrderPdf = (c: Context) => handleOrderPdfRequest(c, options);
  app.get("/api/order-pdf/:orderId", onOrderPdf);
  app.get("/api/pdf/:orderId", onOrderPdf);
  app.get("/api/qr-code/:id", (c) => handleQrCodeRequest(c, options));
}
