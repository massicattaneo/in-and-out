import { CANONICAL_PUBLIC_WEB_ORIGIN, canonicalizePublicWebOrigin } from "@in-and-out/domain";

const DEFAULT_EMAIL_WEB_ORIGIN = CANONICAL_PUBLIC_WEB_ORIGIN;
const CONTACT_EMAIL = "info@inandoutbelleza.es";

const STUDIO_FOOTER_LINES = [
  "Málaga · C/ Salitre, 11 · Tel: 951 131 460 · Móvil: 633 909 103",
  "Málaga · C/ Puerta de Buenaventura, 4 · Tel: 951 387 919 · Móvil: 695 685 291",
  "Málaga · C/ Muro de Puerta Nueva, 1 · Tel: 951 394 352 · Móvil: 640 976 658",
] as const;

export interface EmailFooterOptions {
  webOrigin?: string;
  locale?: "es" | "en";
  /** Optional signed unsubscribe link (defaults to `${webOrigin}/${locale}/newsletter`). */
  unsubscribeUrl?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatIsoDateDdMmYyyy(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  return match ? `${match[3]}/${match[2]}/${match[1]}` : dateStr;
}

function buildFooterLinksHtml(origin: string, isEn: boolean): string {
  const accountHref = escapeHtml(`${origin}/${isEn ? "en/account" : "es/mi-cuenta"}`);
  const promosHref = escapeHtml(`${origin}/${isEn ? "en" : "es"}#promotions`);
  const treatmentsHref = escapeHtml(`${origin}/${isEn ? "en/treatments" : "es/tratamientos"}`);
  const privacyHref = escapeHtml(`${origin}/${isEn ? "en/privacy" : "es/privacidad"}`);
  const linkStyle = "color:#111111;font-weight:700;text-decoration:none;";

  return [
    `<a href="${accountHref}" target="_blank" style="${linkStyle}">${isEn ? "My account" : "Mi cuenta"}</a>`,
    `<a href="${promosHref}" target="_blank" style="${linkStyle}">${isEn ? "Promotions" : "Promociones"}</a>`,
    `<a href="${treatmentsHref}" target="_blank" style="${linkStyle}">${isEn ? "Treatments" : "Tratamientos"}</a>`,
    `<a href="${privacyHref}" target="_blank" style="${linkStyle}">${isEn ? "Privacy" : "Privacidad"}</a>`,
  ].join(` <span style="color:#a8a29e;">·</span> `);
}

function buildLegalNoticeHtml(params: {
  privacyHref: string;
  unsubscribeHref: string;
  isEn: boolean;
}): string {
  const { privacyHref, unsubscribeHref, isEn } = params;
  const linksLead = isEn
    ? `Read our <a href="${privacyHref}" target="_blank" style="color:#36671b;font-weight:700;text-decoration:underline;">Privacy Policy</a> · <a href="${unsubscribeHref}" target="_blank" style="color:#36671b;font-weight:700;text-decoration:underline;">Unsubscribe from newsletter</a>.`
    : `Consulta nuestra <a href="${privacyHref}" target="_blank" style="color:#36671b;font-weight:700;text-decoration:underline;">Política de Privacidad</a> · <a href="${unsubscribeHref}" target="_blank" style="color:#36671b;font-weight:700;text-decoration:underline;">Darse de baja de la newsletter</a>.`;

  return `
    <p style="margin:0 0 10px;font-size:11px;color:#57534e;line-height:1.5;">${linksLead}</p>
    <p style="margin:0;font-size:10px;color:#78716c;line-height:1.55;">
      Este mensaje y sus archivos adjuntos son confidenciales y únicamente podrán ser usados por la persona o entidad a la que van dirigidos. Si ha recibido este mensaje por error, notifíqueselo inmediatamente al remitente. Le informamos que sus datos personales son tratados por HIDIME BELLEZA S.L. con la finalidad de gestionar y mantener la relación profesional o comercial con usted, conservándose durante los plazos legales aplicables. Puede ejercer sus derechos de acceso, rectificación, supresión, oposición, portabilidad y limitación dirigiéndose a HIDIME BELLEZA S.L., C/ Salitre nº 11, Bajo, 29002 Málaga, o a <a href="mailto:${CONTACT_EMAIL}" style="color:#36671b;text-decoration:underline;">${CONTACT_EMAIL}</a>, así como reclamar ante la Agencia Española de Protección de Datos (AEPD).
    </p>`;
}

const EMAIL_BRAND_FONT_STACK =
  "'HelveticaNeue','Arial Narrow','Roboto Condensed','Helvetica Neue',Arial,sans-serif";

/** Renders optional `@font-face` style for email clients that support webfonts (Apple Mail / iOS Mail). */
export function renderEmailFontFaceStyle(origin: string): string {
  const fontUrl = escapeHtml(`${origin}/assets/fonts/HelveticaNeueLTStd-MdCn.woff2`);
  return `<style>@font-face{font-family:'HelveticaNeue';src:url('${fontUrl}') format('woff2');font-weight:400 600;font-style:normal;}</style>`;
}

/** Renders the shared In&Out Centro Belleza brand mark (green apple + condensed wordmark) for HTML emails. */
export function renderEmailBrandLogoHtml(params: {
  origin: string;
  tone?: "light" | "dark";
  size?: "sm" | "md";
}): string {
  const tone = params.tone ?? "light";
  const isSm = params.size === "sm";
  const appleUrl = escapeHtml(`${params.origin}/assets/images/manzana.png`);
  const appleW = isSm ? 22 : 28;
  const appleH = isSm ? 25 : 32;
  const wordPx = isSm ? 20 : 25;
  const subPx = isSm ? 9.5 : 11;
  const wordColor = tone === "light" ? "#eeeeee" : "#111111";
  const subColor = tone === "light" ? "#a8a29e" : "#7d7d7d";

  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td valign="middle" style="padding-right:${isSm ? 6 : 8}px;">
                <img src="${appleUrl}" alt="" width="${appleW}" height="${appleH}" style="display:block;width:${appleW}px;height:${appleH}px;border:0;" />
              </td>
              <td valign="middle" style="font-family:${EMAIL_BRAND_FONT_STACK};padding-top:2px;">
                <div style="font-size:${wordPx}px;font-weight:600;line-height:0.84;letter-spacing:-0.01em;color:${wordColor};">In<span style="color:#56ab29;">&amp;</span>Out</div>
                <div style="font-size:${subPx}px;font-weight:600;line-height:1.05;margin-top:${isSm ? 1 : 2}px;color:${subColor};">Centro Belleza</div>
              </td>
            </tr>
          </table>`;
}

/** Renders the shared branded In&Out Belleza email footer rows (quick links, help callout, 3 studios, GDPR notice). */
export function renderCustomerEmailFooterRows(options: EmailFooterOptions = {}): string {
  const isEn = options.locale === "en";
  const origin = canonicalizePublicWebOrigin(options.webOrigin?.trim() || DEFAULT_EMAIL_WEB_ORIGIN);
  const centersHref = escapeHtml(`${origin}/${isEn ? "en" : "es"}#centers`);
  const privacyHref = escapeHtml(`${origin}/${isEn ? "en/privacy" : "es/privacidad"}`);
  const unsubscribeHref = escapeHtml(
    options.unsubscribeUrl?.trim() || `${origin}/${isEn ? "en" : "es"}/newsletter`,
  );
  const studiosHtml = STUDIO_FOOTER_LINES.map(
    (line) =>
      `<div style="font-size:11px;color:#57534e;line-height:1.6;">${escapeHtml(line)}</div>`,
  ).join("");

  return `
      <tr>
        <td style="background:#fafaf9;border-top:1px solid #e7e5e4;padding:22px 28px 18px;">
          <div style="text-align:center;font-size:12px;line-height:1.8;margin-bottom:16px;">
            ${buildFooterLinksHtml(origin, isEn)}
          </div>
          <div style="background:#f2f8ef;border:1px solid #d3edc4;border-radius:12px;padding:14px 18px;text-align:center;margin-bottom:18px;">
            <div style="font-size:14px;font-weight:700;color:#142010;">${isEn ? "Need help?" : "¿Necesitas ayuda?"}</div>
            <div style="margin-top:4px;font-size:12px;">
              <a href="${centersHref}" target="_blank" style="color:#36671b;font-weight:700;text-decoration:underline;">${isEn ? "Call us or view our studios" : "Llámanos o consulta nuestros centros"}</a>
            </div>
          </div>
          <div style="margin-bottom:14px;">
            ${renderEmailBrandLogoHtml({ origin, tone: "dark", size: "sm" })}
            <div style="margin-top:8px;">
              ${studiosHtml}
            </div>
          </div>
          ${buildLegalNoticeHtml({ privacyHref, unsubscribeHref, isEn })}
        </td>
      </tr>`;
}

export function wrapEmailLayout(
  title: string,
  bodyHtml: string,
  options: EmailFooterOptions = {},
): string {
  const origin = canonicalizePublicWebOrigin(options.webOrigin?.trim() || DEFAULT_EMAIL_WEB_ORIGIN);

  return `<!DOCTYPE html>
<html lang="${options.locale === "en" ? "en" : "es"}">
  <head>
    <meta charset="UTF-8" />
    ${renderEmailFontFaceStyle(origin)}
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#eeeeee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e5e5e5;">
      <tr>
        <td style="background:#111111;padding:18px 28px;color:#ffffff;">
          ${renderEmailBrandLogoHtml({ origin, tone: "light", size: "md" })}
          <div style="font-size:12px;color:#d3edc4;margin-top:10px;">${escapeHtml(title)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          ${bodyHtml}
          <p style="margin:24px 0 0;font-size:12px;color:#7d7d7d;line-height:1.5;">
            Si no solicitaste este correo, puedes ignorarlo de forma segura.<br />
            If you did not request this email, you can safely ignore it.
          </p>
        </td>
      </tr>
      ${renderCustomerEmailFooterRows(options)}
    </table>
  </body>
</html>`;
}
