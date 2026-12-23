import type { SendEmailPayload } from "./contracts.js";
import { escapeHtml, wrapEmailLayout } from "./emailLayout.js";

interface CareersApplicationParams {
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
}

function formatAttachmentSizeLabel(fileSize: number): string {
  return fileSize >= 1024 * 1024
    ? `${(fileSize / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(fileSize / 1024))} KB`;
}

function buildCareersStudioEmail(
  params: CareersApplicationParams,
  details: { roleLine: string; centerLine: string; sizeLabel: string },
): SendEmailPayload {
  const studioText = [
    `Nueva candidatura recibida (${params.applicationId})`,
    `Nombre: ${params.name}`,
    `Email: ${params.email}`,
    `Teléfono: ${params.phone}`,
    `Puesto / especialidad: ${details.roleLine}`,
    `Centro de preferencia: ${details.centerLine}`,
    `CV adjunto: ${params.fileName} (${details.sizeLabel})`,
    params.message ? `\nMensaje:\n${params.message}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const messageBlockHtml = params.message
    ? `<div style="margin-top:16px;padding:14px;border-radius:12px;background:#f7f7f6;border:1px solid #e5e5e5;font-size:13px;line-height:1.5;white-space:pre-line;">${escapeHtml(params.message)}</div>`
    : "";

  const studioHtml = wrapEmailLayout(
    "Nueva candidatura · Trabaja con nosotros",
    `
      <p style="margin:0 0 14px;font-size:15px;font-weight:700;">Nueva candidatura recibida</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px;">
        <tr><td style="padding:6px 0;color:#7d7d7d;width:150px;">Nombre</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(params.name)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Email</td><td style="padding:6px 0;">${escapeHtml(params.email)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Teléfono</td><td style="padding:6px 0;">${escapeHtml(params.phone)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Especialidad</td><td style="padding:6px 0;">${escapeHtml(details.roleLine)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">Centro</td><td style="padding:6px 0;">${escapeHtml(details.centerLine)}</td></tr>
        <tr><td style="padding:6px 0;color:#7d7d7d;">CV adjunto</td><td style="padding:6px 0;">${escapeHtml(params.fileName)} (${escapeHtml(details.sizeLabel)})</td></tr>
      </table>
      ${messageBlockHtml}
    `,
  );

  return {
    to: params.careersEmail,
    subject: `Nueva candidatura: ${params.name} (${details.roleLine})`,
    text: studioText,
    html: studioHtml,
    attachments: [
      {
        filename: params.fileName,
        content: params.fileBuffer,
        contentType: params.contentType,
      },
    ],
  };
}

function buildCareersCandidateEmail(params: CareersApplicationParams): SendEmailPayload {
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
    to: params.email,
    subject: candidateSubject,
    text: candidateText,
    html: candidateHtml,
  };
}

/** Builds the internal HR notification email (with CV attached) and candidate confirmation email. */
export function buildCareersApplicationEmails(params: CareersApplicationParams): {
  studioEmail: SendEmailPayload;
  candidateEmail: SendEmailPayload;
} {
  const details = {
    sizeLabel: formatAttachmentSizeLabel(params.fileSize),
    roleLine: params.role || "No especificado",
    centerLine: params.centerLabel || "Cualquier centro",
  };

  return {
    studioEmail: buildCareersStudioEmail(params, details),
    candidateEmail: buildCareersCandidateEmail(params),
  };
}
