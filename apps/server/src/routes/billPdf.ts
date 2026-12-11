import type { getPinoLogger } from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import type { Db } from "mongodb";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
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

const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function extractBearerToken(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

/**
 * Registers client invoice PDF routes:
 * - `GET /api/bills/cash/:clientId/:dateStr` (center bearer auth or signed token)
 * - `GET /api/pdf/bill/:clientId/:dateStr` (signed token for emails/iframes or center bearer auth)
 */
export function registerBillPdfRoutes(app: Hono, options: RegisterBillPdfRoutesOptions) {
  const handleBillPdfRequest = async (c: Context) => {
    const clientId = (c.req.param("clientId") ?? "").trim();
    const dateStr = (c.req.param("dateStr") ?? "").trim();

    if (!clientId || clientId.length > 64 || !VALID_DATE_RE.test(dateStr)) {
      return c.json({ error: "Invalid client ID or date" }, 400);
    }

    if (!options.db) {
      return c.json({ error: "Database connection unavailable" }, 503);
    }

    const signedToken = (c.req.query("token") ?? "").trim();
    const hasValidSignedToken = Boolean(
      signedToken && options.billTokens.verifyToken(clientId, dateStr, signedToken),
    );

    if (!hasValidSignedToken) {
      const bearer = extractBearerToken(c.req.raw.headers);
      const desktopSession = bearer ? options.desktopSessionTokens.verifyToken(bearer) : null;

      if (!desktopSession) {
        return c.json(
          { error: signedToken ? "Invalid invoice token" : "Authentication required" },
          signedToken ? 403 : 401,
        );
      }

      if (desktopSession.kind === "worker") {
        return c.json({ error: "Forbidden" }, 403);
      }

      const activeUser = await resolveActiveDesktopSessionUser(options.db, desktopSession, {
        webmasterEmail: options.webmasterEmail,
      });
      if (!activeUser || activeUser.kind === "worker") {
        return c.json({ error: "Forbidden" }, 403);
      }
    }

    const billData = await fetchDesktopClientBillPdfData(options.db, clientId, dateStr);
    if (!billData) {
      return c.json({ error: "Invoice not found or incomplete" }, 404);
    }

    try {
      const pdfBuffer = await createBillPdfBuffer({
        billNumber: billData.billNumber,
        dateStr: billData.dateStr,
        billInfo: billData.billInfo,
        items: billData.items,
      });

      const download = c.req.query("download") === "1" || c.req.query("download") === "true";
      const dispositionType = download ? "attachment" : "inline";
      const safeFilePart = billData.billNumber.replace(/[^A-Za-z0-9_-]/g, "") || dateStr;

      return new Response(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `${dispositionType}; filename="factura-${safeFilePart}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (err) {
      options.logger.error({ err, clientId, dateStr }, "Failed to generate client bill PDF");
      return c.json({ error: "Failed to generate invoice PDF" }, 500);
    }
  };

  app.get("/api/bills/cash/:clientId/:dateStr", handleBillPdfRequest);
  app.get("/api/pdf/bill/:clientId/:dateStr", handleBillPdfRequest);
}
