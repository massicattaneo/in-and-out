import type { SendEmailPayload } from "./contracts.js";
import { escapeHtml, wrapEmailLayout } from "./emailLayout.js";

/** Builds a localized double-opt-in confirmation email for newsletter subscriptions. */
export function buildNewsletterConfirmEmailMessage(params: {
  email: string;
  locale: "es" | "en";
  confirmUrl: string;
}): SendEmailPayload {
  const isEn = params.locale === "en";
  const safeUrl = escapeHtml(params.confirmUrl);
  const subject = isEn
    ? "Confirm your subscription · In&Out Belleza"
    : "Confirma tu suscripción · In&Out Belleza";

  const text = isEn
    ? `Hi,\n\nPlease confirm your subscription to In&Out Belleza private offers and studio news by opening this link (valid for 48 hours):\n${params.confirmUrl}`
    : `Hola,\n\nConfirma tu suscripción a las novedades y promociones privadas de In&Out Belleza haciendo clic en este enlace (válido durante 48 horas):\n${params.confirmUrl}`;

  const html = wrapEmailLayout(
    isEn ? "Newsletter · Confirm subscription" : "Newsletter · Confirma tu suscripción",
    isEn
      ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Thanks for joining <strong>In&amp;Out Belleza Málaga</strong>.</p>
         <p style="margin:0 0 22px;font-size:14px;color:#555555;line-height:1.6;">Click below to confirm your email address and receive seasonal launches and private offers (link valid for 48 hours).</p>
         <div style="text-align:center;margin:24px 0;">
           <a href="${safeUrl}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
             Confirm subscription
           </a>
         </div>`
      : `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Gracias por suscribirte a <strong>In&amp;Out Belleza Málaga</strong>.</p>
         <p style="margin:0 0 22px;font-size:14px;color:#555555;line-height:1.6;">Haz clic en el siguiente botón para confirmar tu correo y recibir lanzamientos de temporada y promociones privadas (enlace válido durante 48 horas).</p>
         <div style="text-align:center;margin:24px 0;">
           <a href="${safeUrl}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
             Confirmar suscripción
           </a>
         </div>`,
    { locale: params.locale },
  );

  return {
    to: params.email,
    subject,
    text,
    html,
  };
}

/** Builds a localized confirmation email for guest newsletter unsubscription requests. */
export function buildNewsletterUnsubscribeEmailMessage(params: {
  email: string;
  locale: "es" | "en";
  unsubscribeUrl: string;
  oneClickUnsubscribeUrl: string;
}): SendEmailPayload {
  const isEn = params.locale === "en";
  const safeUrl = escapeHtml(params.unsubscribeUrl);
  const subject = isEn
    ? "Confirm newsletter unsubscription · In&Out Belleza"
    : "Confirma tu baja de la newsletter · In&Out Belleza";

  const text = isEn
    ? `Hi,\n\nWe received a request to unsubscribe ${params.email} from In&Out Belleza promotional emails. Confirm here:\n${params.unsubscribeUrl}`
    : `Hola,\n\nHemos recibido una solicitud para dar de baja ${params.email} de los correos promocionales de In&Out Belleza. Confirma aquí:\n${params.unsubscribeUrl}`;

  const html = wrapEmailLayout(
    isEn ? "Newsletter · Unsubscribe" : "Newsletter · Baja de suscripción",
    isEn
      ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">We received a request to unsubscribe <strong>${escapeHtml(params.email)}</strong> from our promotional emails.</p>
         <p style="margin:0 0 22px;font-size:14px;color:#555555;line-height:1.6;">Click below to confirm that you no longer wish to receive studio offers and news.</p>
         <div style="text-align:center;margin:24px 0;">
           <a href="${safeUrl}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
             Confirm unsubscription
           </a>
         </div>`
      : `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hemos recibido una solicitud para dar de baja el correo <strong>${escapeHtml(params.email)}</strong> de nuestros avisos promocionales.</p>
         <p style="margin:0 0 22px;font-size:14px;color:#555555;line-height:1.6;">Haz clic abajo para confirmar que ya no deseas recibir novedades ni promociones.</p>
         <div style="text-align:center;margin:24px 0;">
           <a href="${safeUrl}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
             Confirmar baja
           </a>
         </div>`,
    { locale: params.locale },
  );

  return {
    to: params.email,
    subject,
    text,
    html,
    headers: {
      "List-Unsubscribe": `<${params.oneClickUnsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

/** Builds a localized welcome email sent once a newsletter subscription becomes active, including RFC 8058 unsubscribe headers. */
export function buildNewsletterWelcomeEmailMessage(params: {
  email: string;
  locale: "es" | "en";
  unsubscribeUrl: string;
  oneClickUnsubscribeUrl: string;
}): SendEmailPayload {
  const isEn = params.locale === "en";
  const safeUnsubscribeUrl = escapeHtml(params.unsubscribeUrl);
  const subject = isEn
    ? "Welcome to In&Out Belleza studio news"
    : "¡Bienvenida a las novedades de In&Out Belleza!";

  const text = isEn
    ? `Hi,\n\nYour subscription to In&Out Belleza Málaga is now active. You'll receive seasonal launches and private studio promotions.\n\nUnsubscribe anytime: ${params.unsubscribeUrl}`
    : `Hola,\n\nTu suscripción a In&Out Belleza Málaga ya está activa. Recibirás lanzamientos de temporada y promociones privadas.\n\nPuedes darte de baja cuando quieras: ${params.unsubscribeUrl}`;

  const html = wrapEmailLayout(
    isEn ? "Newsletter active" : "Suscripción activa",
    isEn
      ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Your subscription to <strong>In&amp;Out Belleza Málaga</strong> is now active.</p>
         <p style="margin:0 0 18px;font-size:14px;color:#555555;line-height:1.6;">You'll receive seasonal launches, beauty events, and early access to curated promotions across our 3 Málaga studios.</p>
         <p style="margin:20px 0 0;font-size:12px;color:#7d7d7d;line-height:1.5;">
           Changed your mind? <a href="${safeUnsubscribeUrl}" style="color:#36671b;text-decoration:underline;">Unsubscribe here</a>.
         </p>`
      : `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Tu suscripción a <strong>In&amp;Out Belleza Málaga</strong> ya está activa.</p>
         <p style="margin:0 0 18px;font-size:14px;color:#555555;line-height:1.6;">Recibirás lanzamientos de temporada, eventos y acceso anticipado a promociones privadas de nuestros 3 centros en Málaga.</p>
         <p style="margin:20px 0 0;font-size:12px;color:#7d7d7d;line-height:1.5;">
           ¿Prefieres no recibir más promociones? <a href="${safeUnsubscribeUrl}" style="color:#36671b;text-decoration:underline;">Date de baja aquí</a>.
         </p>`,
    { locale: params.locale },
  );

  return {
    to: params.email,
    subject,
    text,
    html,
    headers: {
      "List-Unsubscribe": `<${params.oneClickUnsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
