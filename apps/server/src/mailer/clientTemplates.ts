import { CANONICAL_PUBLIC_WEB_ORIGIN, formatEur } from "@in-and-out/domain";
import {
  escapeClientEmailHtml,
  htmlToPlainText,
  isSafeUrl,
  sanitizeCustomEmailHtml,
} from "./clientTemplates/htmlSanitizer.js";

export { escapeClientEmailHtml, sanitizeCustomEmailHtml };

export interface RenderedClientEmail {
  subject: string;
  html: string;
  text: string;
}

export type ClientEmailTemplateInput =
  | {
      action: "googleReview";
      clientName?: string | null;
      centerLabel: string;
      centerPlaceId?: string | null;
    }
  | {
      action: "privacyEmail";
      clientName?: string | null;
      clientEmail?: string | null;
    }
  | {
      action: "atRiskEmail";
      clientName?: string | null;
    }
  | {
      action: "customEmail";
      clientName?: string | null;
      subject: string;
      html: string;
    }
  | {
      action: "dayBill";
      clientName?: string | null;
      billNumber?: string | null;
      dateStr?: string | null;
      totalAmountEur?: number | null;
      url?: string | null;
    };

function wrapBrandedClientEmailLayout(subtitle: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#eeeeee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e5e5e5;">
      <tr>
        <td style="background:#111111;padding:22px 28px;color:#ffffff;border-bottom:4px solid #56ab29;">
          <div style="font-size:17px;font-weight:700;letter-spacing:0.05em;">IN<span style="color:#56ab29;">&amp;</span>OUT BELLEZA</div>
          <div style="font-size:12px;color:#d3edc4;margin-top:4px;">${escapeClientEmailHtml(subtitle)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="background:#fafaf9;padding:16px 28px;border-top:1px solid #ecece8;font-size:11px;color:#7d7d7d;line-height:1.5;">
          <strong style="color:#333333;">HIDIME BELLEZA S.L.</strong> · NIF B93140986 · Calle Salitre 11, 29002 Málaga<br />
          <a href="${CANONICAL_PUBLIC_WEB_ORIGIN}" target="_blank" rel="noopener noreferrer" style="color:#36671b;text-decoration:none;">www.inandoutbelleza.es</a>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function formatGreeting(clientName?: string | null): string {
  const clean = clientName?.trim();
  return clean ? `Hola ${clean}` : "Hola";
}

function buildGoogleReviewUrl(centerLabel: string, placeId?: string | null): string {
  const cleanPlaceId = placeId?.trim();
  if (cleanPlaceId) {
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(cleanPlaceId)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`In&Out Belleza ${centerLabel} Málaga`)}`;
}

function renderGoogleReviewEmail(
  input: Extract<ClientEmailTemplateInput, { action: "googleReview" }>,
  greeting: string,
): RenderedClientEmail {
  const centerLabel = input.centerLabel.trim() || "In&Out Belleza";
  const reviewUrl = buildGoogleReviewUrl(centerLabel, input.centerPlaceId);
  const safeUrl = escapeClientEmailHtml(reviewUrl);
  const safeCenter = escapeClientEmailHtml(centerLabel);

  const subject = `¿Qué tal tu experiencia en In&Out ${centerLabel}?`;
  const bodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${escapeClientEmailHtml(greeting)},</p>
        <p style="margin:0 0 14px;font-size:14px;color:#333333;line-height:1.6;">
          Muchas gracias por visitar nuestro centro <strong>In&amp;Out Belleza ${safeCenter}</strong>.
          Tu opinión nos ayuda muchísimo a seguir mejorando cada día.
        </p>
        <p style="margin:0 0 20px;font-size:14px;color:#333333;line-height:1.6;">
          Si tienes un minuto, nos encantaría que compartieras tu valoración en Google:
        </p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
            Dejar valoración en Google
          </a>
        </div>
        <p style="margin:0;font-size:12px;color:#7d7d7d;line-height:1.5;">
          ¡Gracias por confiar en nosotros! Te esperamos muy pronto.
        </p>
      `;

  const text = `${greeting},\n\nMuchas gracias por visitar nuestro centro In&Out Belleza ${centerLabel}. Tu opinión nos ayuda muchísimo a seguir mejorando.\n\nDeja tu valoración en Google aquí:\n${reviewUrl}\n\n¡Gracias por confiar en nosotros!`;

  return {
    subject,
    html: wrapBrandedClientEmailLayout(`Valoración centro ${centerLabel}`, bodyHtml),
    text,
  };
}

function renderPrivacyEmail(
  input: Extract<ClientEmailTemplateInput, { action: "privacyEmail" }>,
  greeting: string,
): RenderedClientEmail {
  const subject = "Información sobre protección de datos y privacidad · In&Out Belleza";
  const safeEmail = input.clientEmail?.trim()
    ? escapeClientEmailHtml(input.clientEmail.trim())
    : "";
  const bodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${escapeClientEmailHtml(greeting)},</p>
        <p style="margin:0 0 14px;font-size:14px;color:#333333;line-height:1.6;">
          De conformidad con el Reglamento General de Protección de Datos (RGPD) y la LOPDGDD,
          te informamos que tus datos personales${safeEmail ? ` (${safeEmail})` : ""} son tratados por
          <strong>HIDIME BELLEZA S.L.</strong> (NIF B93140986, Calle Salitre 11, 29002 Málaga) con la
          finalidad de gestionar tus citas, bonos, compras y comunicaciones relacionadas con nuestros servicios de estética.
        </p>
        <p style="margin:0 0 14px;font-size:14px;color:#333333;line-height:1.6;">
          Puedes ejercer en cualquier momento tus derechos de acceso, rectificación, supresión, oposición,
          limitación del tratamiento y portabilidad escribiéndonos a
          <a href="mailto:info@inandoutbelleza.es" style="color:#36671b;text-decoration:underline;">info@inandoutbelleza.es</a>
          o consultando nuestra política de privacidad completa en nuestra web.
        </p>
        <div style="text-align:center;margin:22px 0;">
          <a href="${CANONICAL_PUBLIC_WEB_ORIGIN}/es/privacidad" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:11px 22px;border-radius:12px;">
            Consultar política de privacidad
          </a>
        </div>
      `;

  const text = `${greeting},\n\nDe conformidad con el RGPD y la LOPDGDD, te informamos que tus datos personales son tratados por HIDIME BELLEZA S.L. (NIF B93140986, Calle Salitre 11, 29002 Málaga) para la gestión de tus citas, bonos y compras.\n\nPuedes ejercer tus derechos escribiendo a info@inandoutbelleza.es o consultar nuestra política completa en ${CANONICAL_PUBLIC_WEB_ORIGIN}/es/privacidad`;

  return {
    subject,
    html: wrapBrandedClientEmailLayout("Información de privacidad · RGPD", bodyHtml),
    text,
  };
}

function renderAtRiskEmail(greeting: string): RenderedClientEmail {
  const subject = "¡Te echamos de menos en In&Out Belleza!";
  const bookingUrl = `${CANONICAL_PUBLIC_WEB_ORIGIN}/es/reservar`;
  const bodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${escapeClientEmailHtml(greeting)},</p>
        <p style="margin:0 0 14px;font-size:14px;color:#333333;line-height:1.6;">
          Hace tiempo que no te vemos por nuestros centros <strong>In&amp;Out Belleza</strong> y queríamos
          saludarte y recordarte que estamos aquí para cuidar de ti cuando lo necesites.
        </p>
        <p style="margin:0 0 20px;font-size:14px;color:#333333;line-height:1.6;">
          Si te apetece dedicarte un momento, puedes reservar tu próxima cita online en solo unos segundos
          o llamarnos cuando prefieras.
        </p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${bookingUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
            Reservar mi próxima cita
          </a>
        </div>
        <p style="margin:0;font-size:12px;color:#7d7d7d;line-height:1.5;">
          ¡Será un placer volver a verte muy pronto!<br />
          El equipo de In&amp;Out Belleza
        </p>
      `;

  const text = `${greeting},\n\nHace tiempo que no te vemos por nuestros centros In&Out Belleza y queríamos saludarte y recordarte que estamos aquí para cuidar de ti cuando lo necesites.\n\nReserva tu próxima cita online aquí:\n${bookingUrl}\n\n¡Será un placer volver a verte muy pronto!`;

  return {
    subject,
    html: wrapBrandedClientEmailLayout("¡Te echamos de menos!", bodyHtml),
    text,
  };
}

function renderCustomEmail(
  input: Extract<ClientEmailTemplateInput, { action: "customEmail" }>,
): RenderedClientEmail {
  const subject = input.subject.trim();
  const sanitizedBody = sanitizeCustomEmailHtml(input.html);
  const bodyHtml = `
        <div style="font-size:14px;line-height:1.6;color:#222222;">
          ${sanitizedBody}
        </div>
      `;
  const text = htmlToPlainText(sanitizedBody);

  return {
    subject,
    html: wrapBrandedClientEmailLayout(subject, bodyHtml),
    text,
  };
}

function formatBillDate(dateStr?: string | null): string {
  const trimmed = (dateStr ?? "").trim();
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  return dateMatch ? `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]}` : trimmed;
}

function formatBillAmountClause(totalAmountEur?: number | null): string {
  if (typeof totalAmountEur !== "number" || !Number.isFinite(totalAmountEur)) return "";
  return ` por un importe total de <strong>${escapeClientEmailHtml(formatEur(totalAmountEur))}</strong>`;
}

function buildBillDownloadButton(url?: string | null): string {
  if (!url || !isSafeUrl(url)) return "";
  const safeUrl = escapeClientEmailHtml(url);
  return `<div style="text-align:center;margin:24px 0;">
                 <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
                   Descargar factura (PDF)
                 </a>
               </div>`;
}

function renderDayBillEmail(
  input: Extract<ClientEmailTemplateInput, { action: "dayBill" }>,
  greeting: string,
): RenderedClientEmail {
  const billNumber = input.billNumber?.trim() || "";
  const formattedDate = formatBillDate(input.dateStr);
  const subject = billNumber
    ? `Tu factura ${billNumber} · In&Out Belleza`
    : "Tu factura · In&Out Belleza";

  const billNumberHtml = billNumber
    ? ` <strong>Nº ${escapeClientEmailHtml(billNumber)}</strong>`
    : "";
  const dateHtml = formattedDate
    ? ` correspondiente al <strong>${escapeClientEmailHtml(formattedDate)}</strong>`
    : "";
  const amountHtml = formatBillAmountClause(input.totalAmountEur);
  const downloadHtml = buildBillDownloadButton(input.url);

  const bodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${escapeClientEmailHtml(greeting)},</p>
        <p style="margin:0 0 14px;font-size:14px;color:#333333;line-height:1.6;">
          Ya tienes disponible tu factura${billNumberHtml}${dateHtml}${amountHtml}.
        </p>
        ${downloadHtml}
      `;

  const billSuffix = billNumber ? ` Nº ${billNumber}` : "";
  const dateSuffix = formattedDate ? ` (${formattedDate})` : "";
  const urlSuffix = input.url ? `\n\nDescargar PDF: ${input.url}` : "";
  const text = `${greeting},\n\nYa tienes disponible tu factura${billSuffix}${dateSuffix}.${urlSuffix}`;

  return {
    subject,
    html: wrapBrandedClientEmailLayout(
      billNumber ? `Factura Nº ${billNumber}` : "Factura",
      bodyHtml,
    ),
    text,
  };
}

/** Renders one of the branded client communication templates (`googleReview`, `privacyEmail`, `atRiskEmail`, `customEmail`, `dayBill`). */
export function renderClientCommunicationTemplate(
  input: ClientEmailTemplateInput,
): RenderedClientEmail {
  const greeting = formatGreeting(input.clientName);

  switch (input.action) {
    case "googleReview":
      return renderGoogleReviewEmail(input, greeting);
    case "privacyEmail":
      return renderPrivacyEmail(input, greeting);
    case "atRiskEmail":
      return renderAtRiskEmail(greeting);
    case "customEmail":
      return renderCustomEmail(input);
    case "dayBill":
      return renderDayBillEmail(input, greeting);
  }
}
