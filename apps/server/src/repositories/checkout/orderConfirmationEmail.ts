import {
  centsToEur,
  stripTrailingSlashes,
  type CheckoutOrderConfirmation,
} from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import {
  buildOrderConfirmationEmailMessage,
  type AuthMailer,
  type EmailAttachment,
} from "../../auth/mailer.js";
import { createGiftPdfBuffer } from "../../pdf/createGiftPdf.js";
import { createOrderPdfBuffer } from "../../pdf/createOrderPdf.js";
import { groupGiftTreatments } from "../gifts.js";
import { listPublicTreatments } from "../treatments.js";
import { buildOrderPdfPayloadFromDoc, sanitizePdfAttachmentName } from "./orderReceiptPdf.js";

export interface DispatchOrderConfirmationEmailParams {
  db: Db;
  finalizedDoc: Document;
  orderId: string;
  confirmation: CheckoutOrderConfirmation;
  mailer: AuthMailer;
  webOrigin: string;
  apiOrigin?: string;
  receiptToken?: string;
  logger?: { warn: (obj: Record<string, unknown>, msg: string) => void };
}

interface RawOrderGiftDocument {
  id?: string;
  name?: string;
  message?: string;
  cart?: Array<{ id?: string }>;
  credit?: { amount?: number };
}

async function buildOrderReceiptAttachment(
  params: DispatchOrderConfirmationEmailParams,
  locale: "es" | "en",
): Promise<EmailAttachment> {
  const shortId = params.orderId.slice(-8).toUpperCase();
  const orderPdfPayload = await buildOrderPdfPayloadFromDoc(params.db, params.finalizedDoc, {
    locale,
    webOrigin: params.webOrigin,
    totalEurOverride: centsToEur(params.confirmation.amountCents),
    logger: params.logger,
  });
  const orderPdfBuffer = await createOrderPdfBuffer(orderPdfPayload);

  return {
    filename: `pedido-${shortId.toLowerCase()}.pdf`,
    content: orderPdfBuffer,
    contentType: "application/pdf",
  };
}

function extractGiftCartIds(rawGift: RawOrderGiftDocument): string[] {
  if (!Array.isArray(rawGift.cart)) return [];
  return rawGift.cart.map((entry) => entry.id).filter((id): id is string => typeof id === "string");
}

async function buildGiftPdfAttachments(
  params: DispatchOrderConfirmationEmailParams,
  locale: "es" | "en",
): Promise<EmailAttachment[]> {
  if (!Array.isArray(params.finalizedDoc.gifts) || params.finalizedDoc.gifts.length === 0) {
    return [];
  }

  const publicTreatments = await listPublicTreatments(params.db);
  const attachments: EmailAttachment[] = [];

  for (const [index, entry] of params.finalizedDoc.gifts.entries()) {
    const rawGift = entry as RawOrderGiftDocument;
    const giftId = rawGift.id || `${params.orderId}-${index}`;
    const giftName = rawGift.name || "";
    const credit = typeof rawGift.credit?.amount === "number" ? rawGift.credit.amount : 0;
    const groupedItems = groupGiftTreatments(
      publicTreatments,
      extractGiftCartIds(rawGift),
      locale,
      params.webOrigin,
    );

    const pdfBuffer = await createGiftPdfBuffer({
      giftId,
      name: giftName,
      credit,
      items: groupedItems,
      locale,
      siteOrigin: params.webOrigin,
      message: rawGift.message,
    });

    attachments.push({
      filename: sanitizePdfAttachmentName(giftName),
      content: pdfBuffer,
      contentType: "application/pdf",
    });
  }

  return attachments;
}

export async function dispatchOrderConfirmationEmail(
  params: DispatchOrderConfirmationEmailParams,
): Promise<void> {
  try {
    const locale: "es" | "en" = params.finalizedDoc.locale === "en" ? "en" : "es";
    const orderAttachment = await buildOrderReceiptAttachment(params, locale);
    const giftAttachments = await buildGiftPdfAttachments(params, locale);
    const attachments = [orderAttachment, ...giftAttachments];

    const apiOrigin = stripTrailingSlashes(params.apiOrigin ?? params.webOrigin);
    const orderPdfUrl = params.receiptToken
      ? `${apiOrigin}/api/order-pdf/${encodeURIComponent(params.orderId)}?lang=${locale}&download=1&token=${encodeURIComponent(params.receiptToken)}`
      : undefined;

    const emailPayload = buildOrderConfirmationEmailMessage({
      orderId: params.orderId,
      email: params.confirmation.email,
      locale,
      totalCents: params.confirmation.amountCents,
      webOrigin: params.webOrigin,
      items: params.confirmation.items,
      gifts: params.confirmation.gifts.map((gift) => ({
        id: gift.id,
        name: gift.name,
        amountEur: gift.amountEur,
      })),
      sendTo: params.confirmation.sendTo,
      orderPdfUrl,
      attachments,
    });

    await params.mailer.sendEmail(emailPayload);
  } catch (err) {
    params.logger?.warn(
      { err, orderId: params.orderId },
      "Order confirmed but confirmation email dispatch failed",
    );
  }
}
