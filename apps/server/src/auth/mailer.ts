import { formatEur, stripTrailingSlashes } from "@in-and-out/domain";
import nodemailer from "nodemailer";

export type OtpEmailType = "sign-in" | "email-verification" | "forget-password" | "change-email";

export interface EmailAttachment {
  filename: string;
  content: string | Buffer;
  contentType?: string;
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: EmailAttachment[];
  headers?: Record<string, string>;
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
        ...(payload.headers ? { headers: payload.headers } : {}),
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

/** Builds a bilingual (ES/EN) next-day appointment reminder email with center details, manage link, and `.ics` invite. */
export function buildBookingReminderEmailMessage(params: {
  bookingId: string;
  email: string;
  clientName: string;
  summary: string;
  centerLabel: string;
  centerAddress: string;
  centerPhone?: string;
  startMs: number;
  endMs: number;
  timeLabel: string;
  endTimeLabel: string;
  webOrigin?: string;
  locale?: "es" | "en" | null;
}): SendEmailPayload {
  const safeClientName = params.clientName.trim() || "Cliente";
  const safeSummary = params.summary.trim() || "Cita en In&Out Belleza";
  const dateFormatter = new Intl.DateTimeFormat(params.locale === "en" ? "en-GB" : "es-ES", {
    timeZone: "Europe/Madrid",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const formattedDate = dateFormatter.format(new Date(params.startMs));
  const manageUrl = params.webOrigin
    ? `${stripTrailingSlashes(params.webOrigin)}${params.locale === "en" ? "/en/account" : "/es/mi-cuenta"}`
    : undefined;
  const phoneLine = params.centerPhone?.trim() ? ` · Tel. ${params.centerPhone.trim()}` : "";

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
    `SUMMARY:${safeSummary}`,
    `LOCATION:In&Out Belleza - ${params.centerAddress}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const textLines = [
    `Hola ${safeClientName},`,
    "",
    "Te recordamos que MAÑANA tienes una cita en In&Out Belleza:",
    `- Tratamientos: ${safeSummary}`,
    `- Fecha: ${formattedDate}`,
    `- Horario: ${params.timeLabel} - ${params.endTimeLabel}`,
    `- Centro: ${params.centerLabel} (${params.centerAddress}${phoneLine})`,
    "",
    "Si no puedes acudir, por favor anúlala con antelación.",
    ...(manageUrl ? [`Gestiona tu cita: ${manageUrl}`] : []),
    "",
    "---",
    `Hi ${safeClientName}, reminder: your appointment at In&Out Belleza is tomorrow (${params.timeLabel} - ${params.endTimeLabel}).`,
  ];

  const html = wrapEmailLayout(
    `Mañana a las ${params.timeLabel} · Appointment reminder`,
    `
      <p style="margin:0 0 10px;font-size:15px;line-height:1.6;">Hola <strong>${escapeHtml(safeClientName)}</strong>, te recordamos que <strong>MAÑANA</strong> tienes una cita en In&amp;Out Belleza:</p>
      <p style="margin:0 0 18px;font-size:13px;color:#555555;line-height:1.5;">Just a friendly reminder that you have an appointment tomorrow.</p>
      <div style="margin:18px 0;padding:18px;border-radius:14px;background:#f5f9f2;border:1px solid #d3edc4;">
        <div style="font-size:15px;font-weight:700;color:#111111;">${escapeHtml(safeSummary)}</div>
        <div style="margin-top:8px;font-size:14px;color:#36671b;"><strong>${escapeHtml(formattedDate)}</strong> · <strong>${escapeHtml(params.timeLabel)} – ${escapeHtml(params.endTimeLabel)}</strong></div>
        <div style="margin-top:6px;font-size:13px;color:#555555;">${escapeHtml(params.centerLabel)} · ${escapeHtml(params.centerAddress)}${escapeHtml(phoneLine)}</div>
      </div>
      <p style="margin:0 0 18px;font-size:14px;color:#333333;line-height:1.6;">No olvides anularla si no puedes acudir.</p>
      ${
        manageUrl
          ? `<div style="margin:0 0 8px;">
              <a href="${escapeHtml(manageUrl)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#56ab29;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;">Gestionar mi cita</a>
            </div>`
          : ""
      }
    `,
  );

  return {
    to: params.email,
    subject: `Mañana a las ${params.timeLabel} · Recordatorio de cita In&Out`,
    text: textLines.join("\n"),
    html,
    attachments: [{ filename: "Cita.ics", content: icsContent, contentType: "text/calendar" }],
  };
}

/** Builds the internal HR notification email (with CV attached) and candidate confirmation email. */
export function buildCareersApplicationEmails(params: {
  applicationId: string;
  careersEmail: string;
  name: string;
  email: string;
  phone: string;
  role?: string;
  centerLabel?: string;
  message?: string;
  fileName: string;
  fileSize: number;
  fileBuffer: Buffer;
  contentType: string;
  locale?: "es" | "en";
}): { studioEmail: SendEmailPayload; candidateEmail: SendEmailPayload } {
  const sizeLabel =
    params.fileSize >= 1024 * 1024
      ? `${(params.fileSize / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(params.fileSize / 1024))} KB`;

  const roleLine = params.role || "No especificado";
  const centerLine = params.centerLabel || "Cualquier centro";

  const studioText = [
    `Nueva candidatura recibida (${params.applicationId})`,
    `Nombre: ${params.name}`,
    `Email: ${params.email}`,
    `Teléfono: ${params.phone}`,
    `Puesto / especialidad: ${roleLine}`,
    `Centro de preferencia: ${centerLine}`,
    `CV adjunto: ${params.fileName} (${sizeLabel})`,
    params.message ? `\nMensaje:\n${params.message}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const studioHtml = wrapEmailLayout(
    "Nueva candidatura · Trabaja con nosotros",
    `
      <p style="margin:0 0 14px;font-size:15px;font-weight:700;">Nueva candidatura recibida</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px;">
        <tr><td style="padding:6px 0;color:#7d7d7d;width:150px;">Nombre</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(params.name)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Email</td><td style="padding:6px 0;">${escapeHtml(params.email)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Teléfono</td><td style="padding:6px 0;">${escapeHtml(params.phone)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Especialidad</td><td style="padding:6px 0;">${escapeHtml(roleLine)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Centro</td><td style="padding:6px 0;">${escapeHtml(centerLine)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">CV adjunto</td><td style="padding:6px 0;">${escapeHtml(params.fileName)} (${escapeHtml(sizeLabel)})</td></tr>
      </table>
      ${
        params.message
          ? `<div style="margin-top:16px;padding:14px;border-radius:12px;background:#f7f7f6;border:1px solid #e5e5e5;font-size:13px;line-height:1.5;white-space:pre-line;">${escapeHtml(params.message)}</div>`
          : ""
      }
    `,
  );

  const isEn = params.locale === "en";
  const candidateSubject = isEn
    ? "We received your application | In&Out Belleza"
    : "Hemos recibido tu candidatura | In&Out Belleza";

  const candidateText = isEn
    ? `Hi ${params.name},\n\nThank you for applying to join In&Out Belleza Málaga. We have received your CV (${params.fileName}) and our team will review it shortly.\n\nWarm regards,\nIn&Out Belleza`
    : `Hola ${params.name},\n\nGracias por enviarnos tu candidatura para formar parte de In&Out Belleza Málaga. Hemos recibido correctamente tu CV (${params.fileName}) y nuestro equipo lo revisará muy pronto.\n\nUn saludo,\nIn&Out Belleza`;

  const candidateHtml = wrapEmailLayout(
    isEn ? "Application received" : "Candidatura recibida",
    isEn
      ? `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hi <strong>${escapeHtml(params.name)}</strong>,</p>
         <p style="margin:0 0 14px;font-size:14px;color:#555555;line-height:1.6;">Thank you for applying to join <strong>In&amp;Out Belleza Málaga</strong>. We received your CV (<strong>${escapeHtml(params.fileName)}</strong>) and will be in touch if your profile fits an upcoming opening.</p>`
      : `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hola <strong>${escapeHtml(params.name)}</strong>,</p>
         <p style="margin:0 0 14px;font-size:14px;color:#555555;line-height:1.6;">Gracias por querer formar parte de <strong>In&amp;Out Belleza Málaga</strong>. Hemos recibido tu currículum (<strong>${escapeHtml(params.fileName)}</strong>) y nos pondremos en contacto contigo si tu perfil encaja con nuestras próximas vacantes.</p>`,
  );

  return {
    studioEmail: {
      to: params.careersEmail,
      subject: `Nueva candidatura: ${params.name} (${roleLine})`,
      text: studioText,
      html: studioHtml,
      attachments: [
        {
          filename: params.fileName,
          content: params.fileBuffer,
          contentType: params.contentType,
        },
      ],
    },
    candidateEmail: {
      to: params.email,
      subject: candidateSubject,
      text: candidateText,
      html: candidateHtml,
    },
  };
}

function formatEurFromCents(cents: number): string {
  return formatEur(cents / 100, { decimals: "auto" });
}

/** Builds a bilingual order confirmation email with itemized summary, gift links, and PDF attachments. */
export function buildOrderConfirmationEmailMessage(params: {
  orderId: string;
  email: string;
  locale: "es" | "en";
  totalCents: number;
  webOrigin: string;
  items: Array<{ title: string; quantity: number; lineTotalCents?: number }>;
  gifts: Array<{ id: string; name: string; amountEur: number }>;
  sendTo?: {
    name?: string;
    address?: string;
    city?: string;
    cap?: string;
    tel?: string;
    isGift?: number;
  };
  orderPdfUrl?: string;
  attachments?: EmailAttachment[];
}): SendEmailPayload {
  const isEn = params.locale === "en";
  const shortId = params.orderId.slice(-8).toUpperCase();
  const normalizedOrigin = stripTrailingSlashes(params.webOrigin);

  const itemsText = params.items.map((item) => `- ${item.quantity}x ${item.title}`).join("\n");
  const giftsText = params.gifts
    .map((gift) => {
      const cardPath = isEn ? `/en/my-gift-card/${gift.id}` : `/es/mi-tarjeta-regalo/${gift.id}`;
      return `- ${isEn ? "Gift Card for" : "Tarjeta Regalo para"} ${gift.name} (${formatEur(gift.amountEur)}): ${normalizedOrigin}${cardPath}`;
    })
    .join("\n");

  const totalLabel = formatEurFromCents(params.totalCents);
  const textLines = [
    isEn
      ? `Thank you for your purchase at In&Out Belleza! Order #${shortId}`
      : `¡Gracias por tu compra en In&Out Belleza! Pedido #${shortId}`,
    "",
    itemsText,
    giftsText,
    "",
    `${isEn ? "Total paid" : "Total pagado"}: ${totalLabel}`,
    ...(params.orderPdfUrl
      ? [
          "",
          `${isEn ? "Download your PDF receipt" : "Descarga tu recibo en PDF"}: ${params.orderPdfUrl}`,
        ]
      : []),
  ].filter(Boolean);

  const itemRowsHtml = params.items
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

  const giftRowsHtml = params.gifts
    .map((gift) => {
      const cardUrl = `${normalizedOrigin}${isEn ? "/en/my-gift-card/" : "/es/mi-tarjeta-regalo/"}${encodeURIComponent(gift.id)}`;
      return `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #ecece8;font-size:13px;color:#111111;">
          <strong>${isEn ? "Gift Card" : "Tarjeta Regalo"}:</strong> ${escapeHtml(gift.name)}<br />
          <a href="${escapeHtml(cardUrl)}" style="font-size:12px;color:#36671b;text-decoration:underline;">
            ${isEn ? "Open digital gift card" : "Abrir tarjeta regalo digital"} →
          </a>
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #ecece8;font-size:13px;font-weight:600;color:#111111;text-align:right;white-space:nowrap;">
          ${escapeHtml(formatEur(gift.amountEur))}
        </td>
      </tr>`;
    })
    .join("");

  const shippingHtml =
    params.sendTo?.address && params.sendTo?.city
      ? `<div style="margin-top:18px;padding:14px;border-radius:12px;background:#f7f7f6;border:1px solid #e5e5e5;font-size:13px;line-height:1.5;">
          <div style="font-weight:700;margin-bottom:4px;">${isEn ? "Shipping address" : "Dirección de envío"}</div>
          <div>${escapeHtml(params.sendTo.name ?? "")}</div>
          <div>${escapeHtml(params.sendTo.address)}</div>
          <div>${escapeHtml(`${params.sendTo.cap ?? ""} ${params.sendTo.city}`.trim())}</div>
          ${params.sendTo.tel ? `<div>Tel: ${escapeHtml(params.sendTo.tel)}</div>` : ""}
        </div>`
      : "";

  const html = wrapEmailLayout(
    isEn ? `Order confirmed · #${shortId}` : `Pedido confirmado · #${shortId}`,
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">
        ${
          isEn
            ? `Thank you for your purchase! Your payment via Banco Sabadell for order <strong>#${escapeHtml(shortId)}</strong> has been confirmed.`
            : `¡Gracias por tu compra! Tu pago con Banco Sabadell para el pedido <strong>#${escapeHtml(shortId)}</strong> ha sido confirmado.`
        }
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:14px;">
        ${itemRowsHtml}
        ${giftRowsHtml}
        <tr>
          <td style="padding:12px 0 0;font-size:14px;font-weight:700;color:#111111;">
            ${isEn ? "Total paid" : "Total pagado"}
          </td>
          <td style="padding:12px 0 0;font-size:16px;font-weight:700;color:#36671b;text-align:right;">
            ${escapeHtml(totalLabel)}
          </td>
        </tr>
      </table>
      ${shippingHtml}
      ${
        params.orderPdfUrl
          ? `<div style="margin-top:20px;text-align:center;">
               <a href="${escapeHtml(params.orderPdfUrl)}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:11px 22px;border-radius:12px;">
                 ${isEn ? "Download order receipt PDF →" : "Descargar recibo en PDF →"}
               </a>
             </div>`
          : ""
      }
      <p style="margin:18px 0 0;font-size:13px;color:#36671b;line-height:1.5;">
        ${
          params.gifts.length > 0
            ? isEn
              ? "Your order receipt and personalized Gift Card PDF(s) are attached to this email."
              : "Adjuntamos en este correo el recibo de tu pedido en PDF junto con tu(s) tarjeta(s) regalo."
            : isEn
              ? "Your order receipt PDF (with studio check-in QR code) is attached to this email."
              : "Adjuntamos en este correo el recibo de tu pedido en PDF con su código QR."
        }
      </p>
    `,
  );

  return {
    to: params.email,
    subject: isEn
      ? `Order confirmed #${shortId} · In&Out Belleza`
      : `Pedido confirmado #${shortId} · In&Out Belleza`,
    text: textLines.join("\n"),
    html,
    ...(params.attachments && params.attachments.length > 0
      ? { attachments: params.attachments }
      : {}),
  };
}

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
  );

  return {
    to: params.email,
    subject,
    text,
    html,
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
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(params.dateStr.trim());
  const formattedDate = match ? `${match[3]}/${match[2]}/${match[1]}` : params.dateStr;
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

/** Builds a notification email sent to a worker when their holiday request is approved or rejected. */
export function buildWorkerHolidayStatusEmailMessage(params: {
  email: string;
  workerName: string;
  status: "accepted" | "rejected";
  fromDate: string;
  toDate: string;
}): SendEmailPayload {
  const formatDate = (dateStr: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : dateStr;
  };
  const fromFormatted = formatDate(params.fromDate);
  const toFormatted = formatDate(params.toDate);
  const dateRange =
    fromFormatted === toFormatted ? fromFormatted : `${fromFormatted} – ${toFormatted}`;
  const approved = params.status === "accepted";

  const subject = approved
    ? "Vacaciones aprobadas · In&Out Belleza"
    : "Vacaciones rechazadas · In&Out Belleza";

  const statusText = approved
    ? `Tus vacaciones solicitadas para el periodo ${dateRange} han sido aprobadas.`
    : `Tu solicitud de vacaciones para el periodo ${dateRange} ha sido rechazada.`;

  const text = `Hola ${params.workerName},\n\n${statusText}\n\nUn saludo,\nIn&Out Belleza`;
  const html = wrapEmailLayout(
    approved ? "Vacaciones aprobadas" : "Vacaciones rechazadas",
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hola <strong>${escapeHtml(params.workerName)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#333333;line-height:1.6;">${escapeHtml(statusText)}</p>
      <div style="margin:18px 0;padding:14px 16px;border-radius:12px;background:${approved ? "#f5f9f2" : "#fef2f2"};border:1px solid ${approved ? "#d3edc4" : "#fecaca"};">
        <div style="font-size:12px;color:#555555;">Periodo</div>
        <div style="margin-top:4px;font-size:15px;font-weight:700;color:${approved ? "#36671b" : "#b91c1c"};">${escapeHtml(dateRange)}</div>
      </div>
    `,
  );

  return {
    to: params.email,
    subject,
    text,
    html,
  };
}

/** Builds a notification email sent to studio management when a worker submits a holiday request. */
export function buildWorkerHolidayRequestEmailMessage(params: {
  to: string;
  workerName: string;
  fromDate: string;
  toDate: string;
  workingDays: number;
}): SendEmailPayload {
  const formatDate = (dateStr: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    return match ? `${match[3]}/${match[2]}/${match[1]}` : dateStr;
  };
  const fromFormatted = formatDate(params.fromDate);
  const toFormatted = formatDate(params.toDate);
  const dateRange =
    fromFormatted === toFormatted ? fromFormatted : `${fromFormatted} – ${toFormatted}`;
  const daysLabel = params.workingDays === 1 ? "1 día" : `${params.workingDays} días`;

  const subject = `Solicitud de vacaciones · ${params.workerName}`;
  const text = `Hola,\n\n${params.workerName} ha solicitado vacaciones para el periodo ${dateRange} (${daysLabel}).\n\nPuedes aprobar o rechazar la solicitud desde el panel de administración.\n\nIn&Out Belleza`;
  const html = wrapEmailLayout(
    "Nueva solicitud de vacaciones",
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hola,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#333333;line-height:1.6;">
        <strong>${escapeHtml(params.workerName)}</strong> ha solicitado vacaciones.
      </p>
      <div style="margin:18px 0;padding:14px 16px;border-radius:12px;background:#f5f9f2;border:1px solid #d3edc4;">
        <div style="font-size:12px;color:#555555;">Periodo solicitado</div>
        <div style="margin-top:4px;font-size:15px;font-weight:700;color:#36671b;">${escapeHtml(dateRange)}</div>
        <div style="margin-top:4px;font-size:13px;color:#555555;">Duración estimada: <strong>${escapeHtml(daysLabel)}</strong></div>
      </div>
      <p style="margin:0;font-size:13px;color:#555555;line-height:1.5;">
        Puedes revisar y gestionar esta solicitud desde el panel de administración en <strong>Empleados → Vacaciones y Bajas</strong>.
      </p>
    `,
  );

  return {
    to: params.to,
    subject,
    text,
    html,
  };
}

/** Builds an email sent to a worker with their matched PDF document(s) attached (e.g. payroll / nómina). */
export function buildWorkerDocumentEmailMessage(params: {
  email: string;
  workerName: string;
  subject: string;
  filename: string;
  pdfBuffer: Buffer;
}): SendEmailPayload {
  const safeName = escapeHtml(params.workerName);
  const safeSubject = escapeHtml(params.subject);

  const text = `Hola ${params.workerName},\n\nAdjuntamos tu documento "${params.subject}" en formato PDF.\n\nUn saludo,\nIn&Out Belleza`;
  const html = wrapEmailLayout(
    params.subject,
    `
      <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">Hola <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;color:#333333;line-height:1.6;">
        Adjuntamos en este correo tu documento <strong>${safeSubject}</strong> en formato PDF.
      </p>
      <p style="margin:0;font-size:13px;color:#555555;">Un saludo,<br /><strong>In&amp;Out Belleza</strong></p>
    `,
  );

  return {
    to: params.email,
    subject: params.subject,
    text,
    html,
    attachments: [
      {
        filename: params.filename,
        content: params.pdfBuffer,
        contentType: "application/pdf",
      },
    ],
  };
}
