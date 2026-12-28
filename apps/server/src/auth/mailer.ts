import nodemailer from "nodemailer";
import type { AuthMailer, CreateAuthMailerOptions } from "./mailer/contracts.js";

export type {
  AuthMailer,
  CreateAuthMailerOptions,
  EmailAttachment,
  OtpEmailType,
  SendEmailPayload,
} from "./mailer/contracts.js";
export {
  buildAccountDeletedEmailMessage,
  buildDesktopAdminOtpEmailMessage,
  buildOtpEmailMessage,
  buildResetPasswordEmailMessage,
} from "./mailer/authEmails.js";
export {
  buildBookingConfirmationEmailMessage,
  buildBookingReminderEmailMessage,
} from "./mailer/bookingEmails.js";
export { buildCareersApplicationEmails } from "./mailer/careersEmails.js";
export {
  buildDayBillEmailMessage,
  buildOrderConfirmationEmailMessage,
} from "./mailer/orderAndBillingEmails.js";
export {
  buildNewsletterConfirmEmailMessage,
  buildNewsletterUnsubscribeEmailMessage,
  buildNewsletterWelcomeEmailMessage,
} from "./mailer/newsletterEmails.js";
export {
  buildWorkerDocumentEmailMessage,
  buildWorkerHolidayRequestEmailMessage,
  buildWorkerHolidayStatusEmailMessage,
} from "./mailer/workerEmails.js";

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
        if (process.env.NODE_ENV !== "production") {
          console.info(
            `[auth-mailer] (dev fallback) To: ${payload.to} | Subject: ${payload.subject}`,
          );
          console.info(`[auth-mailer] Text:\n${payload.text}`);
        }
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
