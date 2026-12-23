import { trimChar, type getPinoLogger } from "@in-and-out/domain";
import type { Context, Hono } from "hono";
import type { Db } from "mongodb";
import { z } from "zod";
import { createGiftPdfBuffer } from "../pdf/createGiftPdf.js";
import { groupGiftTreatments } from "../repositories/gifts.js";
import { listPublicTreatments } from "../repositories/treatments.js";

const giftPdfParamsSchema = z.object({
  giftId: z.string().trim().min(1).max(128).default("preview"),
});

const giftPdfQuerySchema = z.object({
  name: z.string().trim().max(120).optional(),
  credit: z.coerce.number().finite().min(0).max(5000).optional(),
  lang: z.enum(["es", "en"]).optional(),
  message: z.string().trim().max(500).optional(),
  download: z.string().trim().max(16).optional(),
});

const MAX_GIFT_CART_IDS = 50;

export interface RegisterGiftPdfRouteOptions {
  db?: Db;
  webOrigin: string;
  logger: ReturnType<typeof getPinoLogger>;
}

interface ParsedGiftPdfQuery {
  name: string;
  credit: number;
  locale: "es" | "en";
  message: string | undefined;
  download: boolean;
  cartIds: string[];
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
    .filter((id) => id.length > 0 && id.length <= 64)
    .slice(0, MAX_GIFT_CART_IDS);
}

function parseGiftPdfQuery(c: Context): ParsedGiftPdfQuery | null {
  const rawLang = c.req.query("lang");
  const parsedQuery = giftPdfQuerySchema.safeParse({
    name: c.req.query("name"),
    credit: c.req.query("credit") ?? 0,
    lang: rawLang === "en" ? "en" : "es",
    message: c.req.query("message"),
    download: c.req.query("download"),
  });
  if (!parsedQuery.success) {
    return null;
  }

  return {
    name: parsedQuery.data.name ?? "",
    credit: parsedQuery.data.credit ?? 0,
    locale: parsedQuery.data.lang ?? "es",
    message: parsedQuery.data.message || undefined,
    download: parsedQuery.data.download === "1" || parsedQuery.data.download === "true",
    cartIds: parseCartQueryValues(c.req.queries("cart")),
  };
}

async function loadGiftPdfItems(
  options: RegisterGiftPdfRouteOptions,
  cartIds: string[],
  locale: "es" | "en",
): Promise<ReturnType<typeof groupGiftTreatments>> {
  if (!options.db || cartIds.length === 0) {
    return [];
  }

  try {
    const treatments = await listPublicTreatments(options.db);
    return groupGiftTreatments(treatments, cartIds, locale, options.webOrigin);
  } catch (err) {
    options.logger.warn({ err }, "Failed to load treatments for gift PDF preview");
    return [];
  }
}

/** Registers the binary PDF preview/download endpoint for gift cards. */
export function registerGiftPdfRoute(app: Hono, options: RegisterGiftPdfRouteOptions) {
  app.get("/api/gift-pdf/:giftId", async (c) => {
    const parsedParams = giftPdfParamsSchema.safeParse({
      giftId: c.req.param("giftId") || "preview",
    });
    if (!parsedParams.success) {
      return c.json({ error: "Invalid gift ID" }, 400);
    }

    const parsedQuery = parseGiftPdfQuery(c);
    if (!parsedQuery) {
      return c.json({ error: "Invalid gift PDF query parameters" }, 400);
    }

    const items = await loadGiftPdfItems(options, parsedQuery.cartIds, parsedQuery.locale);
    const pdfBuffer = await createGiftPdfBuffer({
      giftId: parsedParams.data.giftId,
      name: parsedQuery.name,
      credit: parsedQuery.credit,
      items,
      locale: parsedQuery.locale,
      siteOrigin: options.webOrigin,
      message: parsedQuery.message,
    });

    const dispositionType = parsedQuery.download ? "attachment" : "inline";
    const filename = sanitizePdfFilename(parsedQuery.name);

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
