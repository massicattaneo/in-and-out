import { canonicalizePublicWebOrigin, formatEur } from "@in-and-out/domain";
import type { EmailAttachment, SendEmailPayload } from "./contracts.js";
import { escapeHtml, formatIsoDateDdMmYyyy, wrapEmailLayout } from "./emailLayout.js";

interface OrderLineItem {
  title: string;
  quantity: number;
  lineTotalCents?: number;
}

interface OrderGiftCardItem {
  id: string;
  name: string;
  amountEur: number;
}

interface OrderShippingAddress {
  name?: string;
  address?: string;
  city?: string;
  cap?: string;
  tel?: string;
  isGift?: number;
}

interface OrderConfirmationRenderContext {
  isEn: boolean;
  shortId: string;
  normalizedOrigin: string;
  totalLabel: string;
  items: OrderLineItem[];
  gifts: OrderGiftCardItem[];
  sendTo?: OrderShippingAddress;
  orderPdfUrl?: string;
}

function formatEurFromCents(cents: number): string {
  return formatEur(cents / 100, { decimals: "auto" });
}

function buildOrderConfirmationText(context: OrderConfirmationRenderContext): string {
  const itemsText = context.items.map((item) => `- ${item.quantity}x ${item.title}`).join("\n");
  const giftsText = context.gifts
    .map((gift) => {
      const cardPath = context.isEn
        ? `/en/my-gift-card/${gift.id}`
        : `/es/mi-tarjeta-regalo/${gift.id}`;
      const prefix = context.isEn ? "Gift Card for" : "Tarjeta Regalo para";
      return `- ${prefix} ${gift.name} (${formatEur(gift.amountEur)}): ${context.normalizedOrigin}${cardPath}`;
    })
    .join("\n");

  const receiptLines = context.orderPdfUrl
    ? [
        "",
        `${context.isEn ? "Download your PDF receipt" : "Descarga tu recibo en PDF"}: ${context.orderPdfUrl}`,
      ]
    : [];

  return [
    context.isEn
      ? `Thank you for your purchase at In&Out Belleza! Order #${context.shortId}`
      : `¡Gracias por tu compra en In&Out Belleza! Pedido #${context.shortId}`,
    "",
    itemsText,
    giftsText,
    "",
    `${context.isEn ? "Total paid" : "Total pagado"}: ${context.totalLabel}`,
    ...receiptLines,
  ]
    .filter(Boolean)
    .join("\n");
}

function renderOrderItemRowsHtml(items: OrderLineItem[]): string {
  return items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #ecece8;font-size:13px;color:#111111;">
          <strong>${item.quantity}×</strong> ${escapeHtml(item.title)}
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #ecece8;font-size:13px;font-weight:600;color:#111111;text-align:right;white-space:nowrap;">
          ${item.lineTotalCents !== undefined ? escapeHtml(formatEurFromCents(item.lineTotalCents)) : ""}
        </td>
      </tr>`,
    )
    .join("");
}

function renderOrderGiftRowsHtml(
  gifts: OrderGiftCardItem[],
  normalizedOrigin: string,
  isEn: boolean,
): string {
  const cardPrefix = isEn ? "/en/my-gift-card/" : "/es/mi-tarjeta-regalo/";
  const giftLabel = isEn ? "Gift Card" : "Tarjeta Regalo";
  const openLabel = isEn ? "Open digital gift card" : "Abrir tarjeta regalo digital";

  return gifts
    .map((gift) => {
      const cardUrl = `${normalizedOrigin}${cardPrefix}${encodeURIComponent(gift.id)}`;
      return `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #ecece8;font-size:13px;color:#111111;">
          <strong>${giftLabel}:</strong> ${escapeHtml(gift.name)}<br />
          <a href="${escapeHtml(cardUrl)}" style="font-size:12px;color:#36671b;text-decoration:underline;">
            ${openLabel} →
          </a>
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #ecece8;font-size:13px;font-weight:600;color:#111111;text-align:right;white-space:nowrap;">
          ${escapeHtml(formatEur(gift.amountEur))}
        </td>
      </tr>`;
    })
    .join("");
}

function renderOrderShippingHtml(sendTo: OrderShippingAddress | undefined, isEn: boolean): string {
  if (!sendTo?.address || !sendTo?.city) {
    return "";
  }
  const heading = isEn ? "Shipping address" : "Dirección de envío";
  const telRow = sendTo.tel ? `<div>Tel: ${escapeHtml(sendTo.tel)}</div>` : "";
  return `<div style="margin-top:18px;padding:14px;border-radius:12px;background:#f7f7f6;border:1px solid #e5e5e5;font-size:13px;line-height:1.5;">
          <div style="font-weight:700;margin-bottom:4px;">${heading}</div>
          <div>${escapeHtml(sendTo.name ?? "")}</div>
          <div>${escapeHtml(sendTo.address)}</div>
          <div>${escapeHtml(`${sendTo.cap ?? ""} ${sendTo.city}`.trim())}</div>
          ${telRow}
        </div>`;
}

function renderOrderReceiptButtonHtml(orderPdfUrl: string | undefined, isEn: boolean): string {
  if (!orderPdfUrl) {
    return "";
  }
  const label = isEn ? "Download order receipt PDF →" : "Descargar recibo en PDF →";
  return `<div style="margin-top:20px;text-align:center;">
               <a href="${escapeHtml(orderPdfUrl)}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:11px 22px;border-radius:12px;">
                 ${label}
               </a>
             </div>`;
}

function resolveOrderAttachmentsNote(hasGifts: boolean, isEn: boolean): string {
  if (hasGifts) {
    return isEn
      ? "Your order receipt and personalized Gift Card PDF(s) are attached to this email."
      : "Adjuntamos en este correo el recibo de tu pedido en PDF junto con tu(s) tarjeta(s) regalo.";
  }
  return isEn
    ? "Your order receipt PDF (with studio check-in QR code) is attached to this email."
    : "Adjuntamos en este correo el recibo de tu pedido en PDF con su código QR.";
}

function buildOrderConfirmationHtml(context: OrderConfirmationRenderContext): string {
  const { isEn, shortId } = context;
  const introHtml = isEn
    ? `Thank you for your purchase! Your payment via Banco Sabadell for order <strong>#${escapeHtml(shortId)}</strong> has been confirmed.`
    : `¡Gracias por tu compra! Tu pago con Banco Sabadell para el pedido <strong>#${escapeHtml(shortId)}</strong> ha sido confirmado.`;
  const itemRowsHtml = renderOrderItemRowsHtml(context.items);
  const giftRowsHtml = renderOrderGiftRowsHtml(context.gifts, context.normalizedOrigin, isEn);
  const shippingHtml = renderOrderShippingHtml(context.sendTo, isEn);
  const receiptButtonHtml = renderOrderReceiptButtonHtml(context.orderPdfUrl, isEn);
  const attachmentsNote = resolveOrderAttachmentsNote(context.gifts.length > 0, isEn);

  return wrapEmailLayout(
    isEn ? `Order confirmed · #${shortId}` : `Pedido confirmado · #${shortId}`,
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">
        ${introHtml}
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:14px;">
        ${itemRowsHtml}
        ${giftRowsHtml}
        <tr>
          <td style="padding:12px 0 0;font-size:14px;font-weight:700;color:#111111;">
            ${isEn ? "Total paid" : "Total pagado"}
          </td>
          <td style="padding:12px 0 0;font-size:16px;font-weight:700;color:#36671b;text-align:right;">
            ${escapeHtml(context.totalLabel)}
          </td>
        </tr>
      </table>
      ${shippingHtml}
      ${receiptButtonHtml}
      <p style="margin:18px 0 0;font-size:13px;color:#36671b;line-height:1.5;">
        ${attachmentsNote}
      </p>
    `,
    { webOrigin: context.normalizedOrigin, locale: isEn ? "en" : "es" },
  );
}

/** Builds a bilingual order confirmation email with itemized summary, gift links, and PDF attachments. */
export function buildOrderConfirmationEmailMessage(params: {
  orderId: string;
  email: string;
  locale: "es" | "en";
  totalCents: number;
  webOrigin: string;
  items: OrderLineItem[];
  gifts: OrderGiftCardItem[];
  sendTo?: OrderShippingAddress;
  orderPdfUrl?: string;
  attachments?: EmailAttachment[];
}): SendEmailPayload {
  const isEn = params.locale === "en";
  const shortId = params.orderId.slice(-8).toUpperCase();
  const renderContext: OrderConfirmationRenderContext = {
    isEn,
    shortId,
    normalizedOrigin: canonicalizePublicWebOrigin(params.webOrigin),
    totalLabel: formatEurFromCents(params.totalCents),
    items: params.items,
    gifts: params.gifts,
    sendTo: params.sendTo,
    orderPdfUrl: params.orderPdfUrl,
  };

  return {
    to: params.email,
    subject: isEn
      ? `Order confirmed #${shortId} · In&Out Belleza`
      : `Pedido confirmado #${shortId} · In&Out Belleza`,
    text: buildOrderConfirmationText(renderContext),
    html: buildOrderConfirmationHtml(renderContext),
    ...(params.attachments && params.attachments.length > 0
      ? { attachments: params.attachments }
      : {}),
  };
}

/** Builds the `dayBill` email sent to a client with a signed download link to their invoice PDF. */
export function buildDayBillEmailMessage(params: {
  email: string;
  name?: string | null;
  billNumber: string;
  dateStr: string;
  totalAmountEur: number;
  pdfUrl: string;
}): SendEmailPayload {
  const greetingName = params.name?.trim();
  const greeting = greetingName ? `Hola ${greetingName}` : "Hola";
  const formattedDate = formatIsoDateDdMmYyyy(params.dateStr);
  const formattedAmount = formatEur(params.totalAmountEur);
  const safeUrl = escapeHtml(params.pdfUrl);
  const safeBillNumber = escapeHtml(params.billNumber);

  const subject = `Tu factura ${params.billNumber} · In&Out Belleza`;
  const text = `${greeting},\n\nYa tienes disponible tu factura Nº ${params.billNumber} correspondiente al ${formattedDate} por importe de ${formattedAmount}.\n\nDescarga tu factura en PDF aquí:\n${params.pdfUrl}\n\nMuchas gracias por confiar en In&Out Belleza.`;
  const html = wrapEmailLayout(
    `Factura Nº ${params.billNumber}`,
    `
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${escapeHtml(greeting)},</p>
      <p style="margin:0 0 14px;font-size:14px;color:#333333;line-height:1.6;">
        Ya tienes disponible tu factura <strong>Nº ${safeBillNumber}</strong> correspondiente al
        <strong>${escapeHtml(formattedDate)}</strong> por un importe total de
        <strong>${escapeHtml(formattedAmount)}</strong>.
      </p>
      <div style="text-align:center;margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
          Descargar factura (PDF)
        </a>
      </div>
      <p style="margin:0;font-size:12px;color:#7d7d7d;line-height:1.5;">
        Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
        <a href="${safeUrl}" style="color:#36671b;word-break:break-all;">${safeUrl}</a>
      </p>
    `,
  );

  return {
    to: params.email,
    subject,
    text,
    html,
  };
}
