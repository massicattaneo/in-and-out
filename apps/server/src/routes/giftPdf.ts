import { trimChar, type getPinoLogger } from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db } from "mongodb";
import { createGiftPdfBuffer } from "../pdf/createGiftPdf.js";
import { groupGiftTreatments } from "../repositories/gifts.js";
import { listPublicTreatments } from "../repositories/treatments.js";

export interface RegisterGiftPdfRouteOptions {
  db?: Db;
  webOrigin: string;
  logger: ReturnType<typeof getPinoLogger>;
}

function sanitizePdfFilename(rawName: string): string {
  const clean = trimChar(
    rawName
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
  return clean ? `regalo-${clean}.pdf` : "tarjeta-regalo-inandout.pdf";
}

function parseCartQueryValues(values: string[] | undefined): string[] {
  if (!values || values.length === 0) return [];
  return values
    .flatMap((entry) => entry.split(","))
    .map((id) => id.trim())
    .filter(Boolean);
}

/** Registers the binary PDF preview/download endpoint for gift cards. */
export function registerGiftPdfRoute(app: Hono, options: RegisterGiftPdfRouteOptions) {
  app.get("/api/gift-pdf/:giftId", async (c) => {
    const giftId = c.req.param("giftId") || "preview";
    const name = c.req.query("name")?.trim() ?? "";
    const parsedCredit = Number(c.req.query("credit") ?? "0");
    const credit = Number.isFinite(parsedCredit) && parsedCredit > 0 ? parsedCredit : 0;
    const locale = c.req.query("lang") === "en" ? "en" : "es";
    const message = c.req.query("message")?.trim() || undefined;
    const download = c.req.query("download") === "1" || c.req.query("download") === "true";
    const cartIds = parseCartQueryValues(c.req.queries("cart"));

    let items: ReturnType<typeof groupGiftTreatments> = [];
    if (options.db && cartIds.length > 0) {
      try {
        const treatments = await listPublicTreatments(options.db);
        items = groupGiftTreatments(treatments, cartIds, locale, options.webOrigin);
      } catch (err) {
        options.logger.warn({ err }, "Failed to load treatments for gift PDF preview");
      }
    }

    const pdfBuffer = await createGiftPdfBuffer({
      giftId,
      name,
      credit,
      items,
      locale,
      siteOrigin: options.webOrigin,
      message,
    });

    const dispositionType = download ? "attachment" : "inline";
    const filename = sanitizePdfFilename(name);

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${dispositionType}; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
