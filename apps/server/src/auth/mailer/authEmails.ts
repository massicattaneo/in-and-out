import type { OtpEmailType, SendEmailPayload } from "./contracts.js";
import { escapeHtml, wrapEmailLayout } from "./emailLayout.js";

/** Builds a bilingual (ES/EN) verification OTP email payload. */
export function buildOtpEmailMessage(params: {
  email: string;
  otp: string;
  type: OtpEmailType;
}): SendEmailPayload {
  const safeOtp = escapeHtml(params.otp);
  const titleMap: Record<OtpEmailType, { subject: string; es: string; en: string }> = {
    "sign-in": {
      subject: `Tu código de acceso In&Out Belleza: ${params.otp}`,
      es: "Usa este código de un solo uso para acceder a tu cuenta (válido durante 10 minutos):",
      en: "Use this one-time code to sign in to your account (valid for 10 minutes):",
    },
    "email-verification": {
      subject: `Verifica tu email en In&Out Belleza: ${params.otp}`,
      es: "Introduce este código para verificar tu dirección de correo electrónico:",
      en: "Enter this code to verify your email address:",
    },
    "forget-password": {
      subject: `Restablece tu contraseña In&Out Belleza: ${params.otp}`,
      es: "Introduce este código para elegir una nueva contraseña (válido durante 10 minutos):",
      en: "Enter this code to set a new password (valid for 10 minutes):",
    },
    "change-email": {
      subject: `Confirma tu cambio de email en In&Out Belleza: ${params.otp}`,
      es: "Introduce este código para confirmar el cambio de correo electrónico:",
      en: "Enter this code to confirm your email change:",
    },
  };

  const copy = titleMap[params.type];
  const text = `${copy.es}\n\n${params.otp}\n\n---\n${copy.en}\n${params.otp}`;
  const html = wrapEmailLayout(
    "Acceso de clientas · Client access",
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">${escapeHtml(copy.es)}</p>
      <p style="margin:0 0 20px;font-size:13px;color:#555555;line-height:1.5;">${escapeHtml(copy.en)}</p>
      <div style="margin:20px 0;padding:18px;border-radius:14px;background:#f5f9f2;border:1px solid #d3edc4;text-align:center;">
        <span style="font-size:30px;font-weight:700;letter-spacing:0.28em;color:#36671b;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${safeOtp}</span>
      </div>
    `,
  );

  return {
    to: params.email,
    subject: copy.subject,
    text,
    html,
  };
}

/** Builds the desktop staff OTP email matching the legacy `adminLoginTemplate` flow. */
export function buildDesktopAdminOtpEmailMessage(params: {
  to: string;
  adminUserName: string;
  otp: string;
}): SendEmailPayload {
  const safeOtp = escapeHtml(params.otp);
  const safeName = escapeHtml(params.adminUserName);
  const text = `Hola,\n\n"${params.adminUserName}" ha pedido acceso a IN&OUT.\nCódigo de acceso: ${params.otp}`;
  const html = wrapEmailLayout(
    "Acceso a In&Out · Desktop",
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hola,</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">
        "<strong>${safeName}</strong>" ha pedido acceso a <strong>IN&amp;OUT</strong>.
      </p>
      <p style="margin:0 0 12px;font-size:14px;color:#555555;">Código de acceso:</p>
      <div style="margin:20px 0;padding:18px;border-radius:14px;background:#f5f9f2;border:1px solid #d3edc4;text-align:center;">
        <span style="font-size:30px;font-weight:700;letter-spacing:0.28em;color:#36671b;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${safeOtp}</span>
      </div>
    `,
  );

  return {
    to: params.to,
    subject: `Acceso a In&Out · ${params.adminUserName}`,
    text,
    html,
  };
}

/** Builds a bilingual (ES/EN) password reset link email payload. */
export function buildResetPasswordEmailMessage(params: {
  email: string;
  name?: string | null;
  url: string;
}): SendEmailPayload {
  const greeting = params.name ? `Hola ${params.name}` : "Hola";
  const safeUrl = escapeHtml(params.url);
  const text = `${greeting},\n\nHaz clic en el siguiente enlace para restablecer tu contraseña en In&Out Belleza:\n${params.url}\n\nIf you requested a password reset, open the link above.`;
  const html = wrapEmailLayout(
    "Restablecer contraseña · Reset password",
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">${escapeHtml(greeting)},</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
        Haz clic en el botón para crear o restablecer tu contraseña de In&amp;Out Belleza.
      </p>
      <p style="margin:0 0 22px;font-size:13px;color:#555555;line-height:1.5;">
        Click below to set or reset your In&amp;Out Belleza password.
      </p>
      <div style="text-align:center;margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:12px;">
          Restablecer contraseña / Reset password
        </a>
      </div>
    `,
  );

  return {
    to: params.email,
    subject: "Restablece tu contraseña · In&Out Belleza",
    text,
    html,
  };
}

/** Builds a localized GDPR confirmation email sent after a customer deletes their account. */
export function buildAccountDeletedEmailMessage(params: {
  email: string;
  name?: string | null;
  locale: "es" | "en";
}): SendEmailPayload {
  const isEn = params.locale === "en";
  const greetingName = params.name?.trim() || (isEn ? "there" : "");
  const subject = isEn ? "Account deleted · In&Out Belleza" : "Cuenta eliminada · In&Out Belleza";

  const text = isEn
    ? `Hi${greetingName ? ` ${greetingName}` : ""},\n\nWe confirm that your In&Out Belleza account, saved personal profile details, and newsletter preferences have been deleted/anonymized in accordance with GDPR.\n\nIf you decide to visit us again in the future, you are welcome to create a new account at any time.`
    : `Hola${greetingName ? ` ${greetingName}` : ""},\n\nTe confirmamos que tu cuenta de In&Out Belleza, tus datos personales de perfil y tu suscripción a la newsletter han sido eliminados o anonimizados conforme al RGPD.\n\nSi en el futuro deseas volver a reservar con nosotros, podrás crear una nueva cuenta cuando quieras.`;

  const html = wrapEmailLayout(
    isEn ? "Account deleted · GDPR confirmation" : "Cuenta eliminada · Confirmación RGPD",
    isEn
      ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hi${greetingName ? ` <strong>${escapeHtml(greetingName)}</strong>` : ""},</p>
         <p style="margin:0 0 14px;font-size:14px;color:#555555;line-height:1.6;">We confirm that your <strong>In&amp;Out Belleza Málaga</strong> account, saved personal profile data, active sessions, and newsletter subscription have been permanently deleted or anonymized.</p>
         <p style="margin:0;font-size:13px;color:#7d7d7d;line-height:1.5;">You are always welcome to create a new account whenever you wish to visit us again.</p>`
      : `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Hola${greetingName ? ` <strong>${escapeHtml(greetingName)}</strong>` : ""},</p>
         <p style="margin:0 0 14px;font-size:14px;color:#555555;line-height:1.6;">Te confirmamos que tu cuenta en <strong>In&amp;Out Belleza Málaga</strong>, tus datos personales de perfil, sesiones activas y suscripción a la newsletter han sido eliminados o anonimizados de forma permanente.</p>
         <p style="margin:0;font-size:13px;color:#7d7d7d;line-height:1.5;">Siempre que desees volver a visitarnos podrás crear una nueva cuenta en cualquier momento.</p>`,
    { locale: params.locale },
  );

  return {
    to: params.email,
    subject,
    text,
    html,
  };
}
