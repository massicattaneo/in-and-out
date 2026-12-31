import type { SendEmailPayload } from "./contracts.js";
import { escapeHtml, formatIsoDateDdMmYyyy, wrapEmailLayout } from "./emailLayout.js";

function formatHolidayDateRange(fromDate: string, toDate: string): string {
  const fromFormatted = formatIsoDateDdMmYyyy(fromDate);
  const toFormatted = formatIsoDateDdMmYyyy(toDate);
  return fromFormatted === toFormatted ? fromFormatted : `${fromFormatted} – ${toFormatted}`;
}

/** Builds a notification email sent to a worker when their holiday request is approved or rejected. */
export function buildWorkerHolidayStatusEmailMessage(params: {
  email: string;
  workerName: string;
  status: "accepted" | "rejected";
  fromDate: string;
  toDate: string;
}): SendEmailPayload {
  const dateRange = formatHolidayDateRange(params.fromDate, params.toDate);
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
  const dateRange = formatHolidayDateRange(params.fromDate, params.toDate);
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

/** Builds a reminder email asking a worker to mark/confirm their pending worked hours. */
export function buildWorkerWorktimeReminderEmailMessage(params: {
  email: string;
  subject: string;
  bodyText: string;
  replyTo?: string;
}): SendEmailPayload {
  const paragraphs = params.bodyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 14px;font-size:14px;color:#222222;line-height:1.6;">${escapeHtml(block).replace(/\n/g, "<br />")}</p>`,
    )
    .join("");

  const html = wrapEmailLayout("Recordatorio de registro de horas", paragraphs);

  return {
    to: params.email,
    ...(params.replyTo ? { replyTo: params.replyTo } : {}),
    subject: params.subject,
    text: params.bodyText,
    html,
  };
}
