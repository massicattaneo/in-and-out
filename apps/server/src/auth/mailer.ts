import nodemailer from "nodemailer";

export type OtpEmailType = "sign-in" | "email-verification" | "forget-password" | "change-email";

export interface EmailAttachment {
  filename: string;
  content: string;
  contentType?: string;
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: EmailAttachment[];
}

export interface AuthMailer {
  readonly isConfigured: boolean;
  sendEmail: (payload: SendEmailPayload) => Promise<void>;
}

export interface CreateAuthMailerOptions {
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  pass?: string;
  from?: string;
  onDevLog?: (payload: SendEmailPayload) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Creates an SMTP mailer via Nodemailer, falling back to structured dev logging when SMTP is unconfigured. */
export function createAuthMailer(options: CreateAuthMailerOptions = {}): AuthMailer {
  const host = options.host?.trim();
  const from = options.from?.trim() || "In&Out Belleza <no-reply@inandoutbelleza.es>";

  if (!host) {
    return {
      isConfigured: false,
      async sendEmail(payload) {
        if (options.onDevLog) {
          options.onDevLog(payload);
          return;
        }
        console.info(
          `[auth-mailer] (dev fallback) To: ${payload.to} | Subject: ${payload.subject}`,
        );
        console.info(`[auth-mailer] Text:\n${payload.text}`);
      },
    };
  }

  const transporter = nodemailer.createTransport({
    host,
    port: options.port ?? 587,
    secure: options.secure ?? false,
    ...(options.user
      ? {
          auth: {
            user: options.user,
            pass: options.pass ?? "",
          },
        }
      : {}),
  });

  return {
    isConfigured: true,
    async sendEmail(payload) {
      await transporter.sendMail({
        from,
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        ...(payload.attachments ? { attachments: payload.attachments } : {}),
      });
    },
  };
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#eeeeee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e5e5e5;">
      <tr>
        <td style="background:#111111;padding:20px 28px;color:#ffffff;">
          <div style="font-size:16px;font-weight:700;letter-spacing:0.04em;">IN&amp;OUT BELLEZA</div>
          <div style="font-size:12px;color:#d3edc4;margin-top:4px;">${escapeHtml(title)}</div>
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
    </table>
  </body>
</html>`;
}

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

function formatIcsMadridDate(timestampMs: number): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date(timestampMs));
  const lookup = new Map(parts.map((p) => [p.type, p.value]));
  const hour = lookup.get("hour") === "24" ? "00" : (lookup.get("hour") ?? "00");
  return `${lookup.get("year")}${lookup.get("month")}${lookup.get("day")}T${hour}${lookup.get("minute")}${lookup.get("second")}`;
}

/** Builds a bilingual (ES/EN) appointment confirmation email with an inline `.ics` calendar invite. */
export function buildBookingConfirmationEmailMessage(params: {
  bookingId: string;
  email: string;
  clientName: string;
  summary: string;
  centerLabel: string;
  centerAddress: string;
  startMs: number;
  endMs: number;
  timeLabel: string;
  endTimeLabel: string;
  locale?: "es" | "en" | null;
}): SendEmailPayload {
  const dateFormatter = new Intl.DateTimeFormat(params.locale === "en" ? "en-GB" : "es-ES", {
    timeZone: "Europe/Madrid",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const formattedDate = dateFormatter.format(new Date(params.startMs));
  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "METHOD:PUBLISH",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `DTSTART;TZID=Europe/Madrid:${formatIcsMadridDate(params.startMs)}`,
    `DTEND;TZID=Europe/Madrid:${formatIcsMadridDate(params.endMs)}`,
    `UID:${params.bookingId}`,
    "ORGANIZER;CN=InAndOut:MAILTO:info@inandoutbelleza.es",
    `SUMMARY:${params.summary}`,
    `LOCATION:In&Out Belleza - ${params.centerAddress}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const text = `Hola ${params.clientName},\n\nTu cita en In&Out Belleza ha sido confirmada:\n- Tratamientos: ${params.summary}\n- Centro: ${params.centerLabel} (${params.centerAddress})\n- Fecha: ${formattedDate}\n- Horario: ${params.timeLabel} - ${params.endTimeLabel}\n\n---\nHi ${params.clientName}, your appointment is confirmed!`;
  const html = wrapEmailLayout(
    "Cita confirmada · Appointment confirmed",
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hola <strong>${escapeHtml(params.clientName)}</strong>, tu cita ha sido confirmada.</p>
      <p style="margin:0 0 18px;font-size:13px;color:#555555;line-height:1.5;">Your appointment at In&amp;Out Belleza is confirmed.</p>
      <div style="margin:18px 0;padding:18px;border-radius:14px;background:#f5f9f2;border:1px solid #d3edc4;">
        <div style="font-size:15px;font-weight:700;color:#111111;">${escapeHtml(params.summary)}</div>
        <div style="margin-top:8px;font-size:13px;color:#36671b;"><strong>${escapeHtml(formattedDate)}</strong> · ${escapeHtml(params.timeLabel)} – ${escapeHtml(params.endTimeLabel)}</div>
        <div style="margin-top:4px;font-size:13px;color:#555555;">${escapeHtml(params.centerLabel)} · ${escapeHtml(params.centerAddress)}</div>
      </div>
    `,
  );

  return {
    to: params.email,
    subject: "Cita confirmada con In&Out Belleza",
    text,
    html,
    attachments: [{ filename: "Cita.ics", content: icsContent, contentType: "text/calendar" }],
  };
}
