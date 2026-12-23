import type { getPinoLogger } from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import type { Db } from "mongodb";
import { z } from "zod";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { resolveDesktopSessionFromRequest } from "../auth/desktopSessionCookie.js";
import type { BillTokenService } from "../pdf/billToken.js";
import { createBillPdfBuffer } from "../pdf/createBillPdf.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";
import { fetchDesktopClientBillPdfData } from "../repositories/desktopBills.js";

export interface RegisterBillPdfRoutesOptions {
  db?: Db;
  billTokens: BillTokenService;
  desktopSessionTokens: DesktopSessionTokenService;
  webmasterEmail?: string;
  logger: ReturnType<typeof getPinoLogger>;
}

const billPdfParamsSchema = z.object({
  clientId: z.string().trim().min(1).max(64),
  dateStr: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/),
});

const billPdfQuerySchema = z.object({
  token: z.string().trim().max(256).optional(),
  download: z.string().trim().max(16).optional(),
});

type BillPdfAuthResult = { ok: true } | { ok: false; status: 401 | 403; error: string };

/**
 * Registers client invoice PDF routes:
 * - `GET /api/bills/cash/:clientId/:dateStr` (center bearer auth or signed token)
 * - `GET /api/pdf/bill/:clientId/:dateStr` (signed token for emails/iframes or center bearer auth)
 */
export function registerBillPdfRoutes(app: Hono, options: RegisterBillPdfRoutesOptions) {
  const routeHandler = (c: Context) => handleBillPdfRequest(c, options);
  app.get("/api/bills/cash/:clientId/:dateStr", routeHandler);
  app.get("/api/pdf/bill/:clientId/:dateStr", routeHandler);
}

async function handleBillPdfRequest(
  c: Context,
  options: RegisterBillPdfRoutesOptions,
): Promise<Response> {
  const parsedParams = parseBillPdfRouteParams(c);
  if (!parsedParams) {
    return c.json({ error: "Invalid client ID or date" }, 400);
  }
  const { clientId, dateStr } = parsedParams;

  if (!options.db) {
    return c.json({ error: "Database connection unavailable" }, 503);
  }

  const authResult = await authorizeBillPdfRequest({
    headers: c.req.raw.headers,
    signedToken: extractSignedBillToken(c),
    clientId,
    dateStr,
    db: options.db,
    options,
  });
  if (!authResult.ok) {
    return c.json({ error: authResult.error }, authResult.status);
  }

  const billRecord = await fetchDesktopClientBillPdfData(options.db, clientId, dateStr);
  if (!billRecord) {
    return c.json({ error: "Invoice not found or incomplete" }, 404);
  }

  try {
    const pdfBuffer = await createBillPdfBuffer({
      billNumber: billRecord.billNumber,
      dateStr: billRecord.dateStr,
      billInfo: billRecord.billInfo,
      items: billRecord.items,
    });
    return buildBillPdfResponse({
      pdfBuffer,
      billNumber: billRecord.billNumber,
      dateStr,
      downloadQuery: c.req.query("download"),
    });
  } catch (err) {
    options.logger.error({ err, clientId, dateStr }, "Failed to generate client bill PDF");
    return c.json({ error: "Failed to generate invoice PDF" }, 500);
  }
}

function parseBillPdfRouteParams(c: Context): { clientId: string; dateStr: string } | null {
  const parsed = billPdfParamsSchema.safeParse({
    clientId: c.req.param("clientId") ?? "",
    dateStr: c.req.param("dateStr") ?? "",
  });
  return parsed.success ? parsed.data : null;
}

function extractSignedBillToken(c: Context): string {
  const parsedQuery = billPdfQuerySchema.safeParse({
    token: c.req.query("token"),
    download: c.req.query("download"),
  });
  return parsedQuery.success ? (parsedQuery.data.token ?? "") : "";
}

async function authorizeBillPdfRequest(params: {
  headers: Headers;
  signedToken: string;
  clientId: string;
  dateStr: string;
  db: Db;
  options: RegisterBillPdfRoutesOptions;
}): Promise<BillPdfAuthResult> {
  const { headers, signedToken, clientId, dateStr, db, options } = params;
  if (signedToken && options.billTokens.verifyToken(clientId, dateStr, signedToken)) {
    return { ok: true };
  }

  const desktopSession = resolveDesktopSessionFromRequest(
    headers,
    options.desktopSessionTokens,
    "desktop",
  );
  if (!desktopSession) {
    return signedToken
      ? { ok: false, status: 403, error: "Invalid invoice token" }
      : { ok: false, status: 401, error: "Authentication required" };
  }

  if (desktopSession.kind === "worker") {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  const activeUser = await resolveActiveDesktopSessionUser(db, desktopSession, {
    webmasterEmail: options.webmasterEmail,
  });
  if (!activeUser || activeUser.kind === "worker") {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  return { ok: true };
}

function buildBillPdfResponse(params: {
  pdfBuffer: Uint8Array;
  billNumber: string;
  dateStr: string;
  downloadQuery?: string;
}): Response {
  const isDownload = params.downloadQuery === "1" || params.downloadQuery === "true";
  const dispositionType = isDownload ? "attachment" : "inline";
  const safeFilePart = params.billNumber.replace(/[^A-Za-z0-9_-]/g, "") || params.dateStr;

  return new Response(new Uint8Array(params.pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${dispositionType}; filename="factura-${safeFilePart}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
