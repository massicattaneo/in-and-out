import { formatEur, stripHtmlTags } from "@in-and-out/domain";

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

const SAFE_HTML_TAGS = new Set([
  "p",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "a",
  "h1",
  "h2",
  "h3",
  "h4",
  "div",
  "span",
  "blockquote",
  "hr",
]);

const VOID_SAFE_TAGS = new Set(["br", "hr"]);

const STRIP_WITH_CONTENT_RE =
  /<(script|style|iframe|object|embed|svg|form|noscript|template|head|title)[^>]*>[\s\S]*?<\/\1>/gi;

const STRIP_SINGLE_DANGEROUS_RE =
  /<\/?(script|style|iframe|object|embed|svg|form|input|button|textarea|select|option|meta|link|base|noscript|template|head|title)\b[^>]*>/gi;

export function escapeClientEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

function extractSafeHref(rawAttrs: string): string | null {
  const match = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(rawAttrs);
  const candidate = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
  if (!candidate) return null;
  const decoded = candidate
    .replace(/&amp;/gi, "&")
    .replace(/&#x2f;/gi, "/")
    .replace(/&#47;/gi, "/");
  return isSafeUrl(decoded) ? decoded : null;
}

/**
 * Sanitizes user-supplied HTML or plain text for `customEmail` templates:
 * removes dangerous elements, event handlers, and non-HTTP(S)/mailto links while
 * preserving basic formatting tags. Plain text inputs have entities escaped and line breaks preserved.
 */
export function sanitizeCustomEmailHtml(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const hasHtmlTags = /<[a-z!/][^>]*>/i.test(trimmed);
  if (!hasHtmlTags) {
    const paragraphs = trimmed.split(/\r?\n\s*\r?\n/).map((para) => {
      const lines = para
        .split(/\r?\n/)
        .map((line) => escapeClientEmailHtml(line))
        .join("<br />");
      return `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#222222;">${lines}</p>`;
    });
    return paragraphs.join("\n");
  }

  let cleaned = trimmed
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(STRIP_WITH_CONTENT_RE, "")
    .replace(STRIP_SINGLE_DANGEROUS_RE, "");

  cleaned = sanitizeAllowedHtmlTags(cleaned);

  return cleaned.trim();
}

function sanitizeAllowedHtmlTags(html: string): string {
  let result = "";
  let cursor = 0;
  while (cursor < html.length) {
    const open = html.indexOf("<", cursor);
    if (open === -1) {
      result += html.slice(cursor);
      break;
    }
    const close = html.indexOf(">", open + 1);
    if (close === -1) {
      result += html.slice(cursor);
      break;
    }
    result += html.slice(cursor, open);
    const inner = html.slice(open + 1, close);
    const tagMatch = /^(\/?)([a-z][a-z0-9]*)/i.exec(inner);
    if (!tagMatch) {
      result += "<";
      cursor = open + 1;
      continue;
    }
    const slash = tagMatch[1] ?? "";
    const tag = (tagMatch[2] ?? "").toLowerCase();
    const attrs = inner.slice(tagMatch[0].length);
    if (SAFE_HTML_TAGS.has(tag)) {
      if (slash) {
        if (!VOID_SAFE_TAGS.has(tag)) {
          result += `</${tag}>`;
        }
      } else if (VOID_SAFE_TAGS.has(tag)) {
        result += `<${tag} />`;
      } else if (tag === "a") {
        const safeHref = extractSafeHref(attrs);
        result += safeHref
          ? `<a href="${escapeClientEmailHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="color:#36671b;text-decoration:underline;">`
          : "<a>";
      } else {
        result += `<${tag}>`;
      }
    }
    cursor = close + 1;
  }
  return result;
}

function htmlToPlainText(html: string): string {
  const withNewlines = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-4]|blockquote)>/gi, "\n");
  return stripHtmlTags(withNewlines, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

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
          <a href="https://inandoutbelleza.es" target="_blank" rel="noopener noreferrer" style="color:#36671b;text-decoration:none;">inandoutbelleza.es</a>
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

/** Renders one of the 4 branded client communication templates (`googleReview`, `privacyEmail`, `customEmail`, `dayBill`). */
export function renderClientCommunicationTemplate(
  input: ClientEmailTemplateInput,
): RenderedClientEmail {
  const greeting = formatGreeting(input.clientName);

  switch (input.action) {
    case "googleReview": {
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

    case "privacyEmail": {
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
          <a href="https://inandoutbelleza.es/es/privacidad" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:11px 22px;border-radius:12px;">
            Consultar política de privacidad
          </a>
        </div>
      `;

      const text = `${greeting},\n\nDe conformidad con el RGPD y la LOPDGDD, te informamos que tus datos personales son tratados por HIDIME BELLEZA S.L. (NIF B93140986, Calle Salitre 11, 29002 Málaga) para la gestión de tus citas, bonos y compras.\n\nPuedes ejercer tus derechos escribiendo a info@inandoutbelleza.es o consultar nuestra política completa en https://inandoutbelleza.es/es/privacidad`;

      return {
        subject,
        html: wrapBrandedClientEmailLayout("Información de privacidad · RGPD", bodyHtml),
        text,
      };
    }

    case "customEmail": {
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

    case "dayBill": {
      const billNumber = input.billNumber?.trim() || "";
      const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((input.dateStr ?? "").trim());
      const formattedDate = dateMatch
        ? `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]}`
        : (input.dateStr ?? "").trim();
      const safeUrl = input.url && isSafeUrl(input.url) ? escapeClientEmailHtml(input.url) : "";
      const subject = billNumber
        ? `Tu factura ${billNumber} · In&Out Belleza`
        : "Tu factura · In&Out Belleza";

      const amountPart =
        typeof input.totalAmountEur === "number" && Number.isFinite(input.totalAmountEur)
          ? ` por un importe total de <strong>${escapeClientEmailHtml(
              formatEur(input.totalAmountEur),
            )}</strong>`
          : "";

      const bodyHtml = `
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${escapeClientEmailHtml(greeting)},</p>
        <p style="margin:0 0 14px;font-size:14px;color:#333333;line-height:1.6;">
          Ya tienes disponible tu factura${
            billNumber ? ` <strong>Nº ${escapeClientEmailHtml(billNumber)}</strong>` : ""
          }${formattedDate ? ` correspondiente al <strong>${escapeClientEmailHtml(formattedDate)}</strong>` : ""}${amountPart}.
        </p>
        ${
          safeUrl
            ? `<div style="text-align:center;margin:24px 0;">
                 <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
                   Descargar factura (PDF)
                 </a>
               </div>`
            : ""
        }
      `;

      const text = `${greeting},\n\nYa tienes disponible tu factura${billNumber ? ` Nº ${billNumber}` : ""}${formattedDate ? ` (${formattedDate})` : ""}.${input.url ? `\n\nDescargar PDF: ${input.url}` : ""}`;

      return {
        subject,
        html: wrapBrandedClientEmailLayout(
          billNumber ? `Factura Nº ${billNumber}` : "Factura",
          bodyHtml,
        ),
        text,
      };
    }
  }
}
