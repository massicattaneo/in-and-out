import { canonicalizePublicWebOrigin } from "@in-and-out/domain";
import type { EmailAttachment, SendEmailPayload } from "./contracts.js";
import { escapeHtml, wrapEmailLayout } from "./emailLayout.js";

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

function formatBookingDateLabel(startMs: number, locale?: "es" | "en" | null): string {
  const dateFormatter = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
    timeZone: "Europe/Madrid",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return dateFormatter.format(new Date(startMs));
}

function buildBookingIcsAttachment(params: {
  bookingId: string;
  summary: string;
  centerAddress: string;
  startMs: number;
  endMs: number;
}): EmailAttachment {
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

  return { filename: "Cita.ics", content: icsContent, contentType: "text/calendar" };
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
  const formattedDate = formatBookingDateLabel(params.startMs, params.locale);
  const icsAttachment = buildBookingIcsAttachment({
    bookingId: params.bookingId,
    summary: params.summary,
    centerAddress: params.centerAddress,
    startMs: params.startMs,
    endMs: params.endMs,
  });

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
    { locale: params.locale === "en" ? "en" : "es" },
  );

  return {
    to: params.email,
    subject: "Cita confirmada con In&Out Belleza",
    text,
    html,
    attachments: [icsAttachment],
  };
}

interface BookingReminderRenderContext {
  clientName: string;
  summary: string;
  formattedDate: string;
  timeLabel: string;
  endTimeLabel: string;
  centerLabel: string;
  centerAddress: string;
  phoneLine: string;
  manageUrl?: string;
  webOrigin?: string;
  locale?: "es" | "en";
}

function buildBookingReminderText(context: BookingReminderRenderContext): string {
  const textLines = [
    `Hola ${context.clientName},`,
    "",
    "Te recordamos que MAÑANA tienes una cita en In&Out Belleza:",
    `- Tratamientos: ${context.summary}`,
    `- Fecha: ${context.formattedDate}`,
    `- Horario: ${context.timeLabel} - ${context.endTimeLabel}`,
    `- Centro: ${context.centerLabel} (${context.centerAddress}${context.phoneLine})`,
    "",
    "Si no puedes acudir, por favor anúlala con antelación.",
    ...(context.manageUrl ? [`Gestiona tu cita: ${context.manageUrl}`] : []),
    "",
    "---",
    `Hi ${context.clientName}, reminder: your appointment at In&Out Belleza is tomorrow (${context.timeLabel} - ${context.endTimeLabel}).`,
  ];
  return textLines.join("\n");
}

function buildBookingReminderHtml(context: BookingReminderRenderContext): string {
  const manageButtonHtml = context.manageUrl
    ? `<div style="margin:0 0 8px;">
              <a href="${escapeHtml(context.manageUrl)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#56ab29;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;">Gestionar mi cita</a>
            </div>`
    : "";

  return wrapEmailLayout(
    `Mañana a las ${context.timeLabel} · Appointment reminder`,
    `
      <p style="margin:0 0 10px;font-size:15px;line-height:1.6;">Hola <strong>${escapeHtml(context.clientName)}</strong>, te recordamos que <strong>MAÑANA</strong> tienes una cita en In&amp;Out Belleza:</p>
      <p style="margin:0 0 18px;font-size:13px;color:#555555;line-height:1.5;">Just a friendly reminder that you have an appointment tomorrow.</p>
      <div style="margin:18px 0;padding:18px;border-radius:14px;background:#f5f9f2;border:1px solid #d3edc4;">
        <div style="font-size:15px;font-weight:700;color:#111111;">${escapeHtml(context.summary)}</div>
        <div style="margin-top:8px;font-size:14px;color:#36671b;"><strong>${escapeHtml(context.formattedDate)}</strong> · <strong>${escapeHtml(context.timeLabel)} – ${escapeHtml(context.endTimeLabel)}</strong></div>
        <div style="margin-top:6px;font-size:13px;color:#555555;">${escapeHtml(context.centerLabel)} · ${escapeHtml(context.centerAddress)}${escapeHtml(context.phoneLine)}</div>
      </div>
      <p style="margin:0 0 18px;font-size:14px;color:#333333;line-height:1.6;">No olvides anularla si no puedes acudir.</p>
      ${manageButtonHtml}
    `,
    { webOrigin: context.webOrigin, locale: context.locale },
  );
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
  const formattedDate = formatBookingDateLabel(params.startMs, params.locale);
  const manageUrl = params.webOrigin
    ? `${canonicalizePublicWebOrigin(params.webOrigin)}${params.locale === "en" ? "/en/account" : "/es/mi-cuenta"}`
    : undefined;
  const phoneLine = params.centerPhone?.trim() ? ` · Tel. ${params.centerPhone.trim()}` : "";

  const icsAttachment = buildBookingIcsAttachment({
    bookingId: params.bookingId,
    summary: safeSummary,
    centerAddress: params.centerAddress,
    startMs: params.startMs,
    endMs: params.endMs,
  });

  const renderContext: BookingReminderRenderContext = {
    clientName: safeClientName,
    summary: safeSummary,
    formattedDate,
    timeLabel: params.timeLabel,
    endTimeLabel: params.endTimeLabel,
    centerLabel: params.centerLabel,
    centerAddress: params.centerAddress,
    phoneLine,
    manageUrl,
    webOrigin: params.webOrigin,
    locale: params.locale === "en" ? "en" : "es",
  };

  return {
    to: params.email,
    subject: `Mañana a las ${params.timeLabel} · Recordatorio de cita In&Out`,
    text: buildBookingReminderText(renderContext),
    html: buildBookingReminderHtml(renderContext),
    attachments: [icsAttachment],
  };
}
