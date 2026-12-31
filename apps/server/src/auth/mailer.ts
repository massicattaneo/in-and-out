import nodemailer from "nodemailer";
import type { AuthMailer, CreateAuthMailerOptions, SendEmailPayload } from "./mailer/contracts.js";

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
  buildWorkerAppGuideEmailMessage,
  buildWorkerDocumentEmailMessage,
  buildWorkerHolidayRequestEmailMessage,
  buildWorkerHolidayStatusEmailMessage,
  buildWorkerWorktimeReminderEmailMessage,
} from "./mailer/workerEmails.js";

/** Redirects an outgoing email to a single dev inbox outside production while preserving the original recipient in the subject and header. */
export function applyDevEmailRedirect(
  payload: SendEmailPayload,
  devRedirectTo?: string,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): SendEmailPayload {
  const target = devRedirectTo?.trim();
  if (!target || nodeEnv === "production") return payload;
  return {
    ...payload,
    to: target,
    subject: `[DEV -> ${payload.to}] ${payload.subject}`,
    headers: {
      ...payload.headers,
      "X-InOut-Original-To": payload.to,
    },
  };
}

/** Creates an SMTP mailer via Nodemailer, falling back to structured dev logging when SMTP is unconfigured. */
export function createAuthMailer(options: CreateAuthMailerOptions = {}): AuthMailer {
  const host = options.host?.trim();
  const from = options.from?.trim() || "In&Out Belleza <no-reply@inandoutbelleza.es>";
  const devRedirectTo = options.devRedirectTo?.trim();

  if (!host) {
    return {
      isConfigured: false,
      async sendEmail(rawPayload) {
        const payload = applyDevEmailRedirect(rawPayload, devRedirectTo);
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
    async sendEmail(rawPayload) {
      const payload = applyDevEmailRedirect(rawPayload, devRedirectTo);
      if (payload.to !== rawPayload.to) {
        console.info(
          `[auth-mailer] (dev redirect) Original To: ${rawPayload.to} -> ${payload.to} | Subject: ${payload.subject}`,
        );
      }
      await transporter.sendMail({
        from: payload.from ?? from,
        to: payload.to,
        ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        ...(payload.attachments ? { attachments: payload.attachments } : {}),
        ...(payload.headers ? { headers: payload.headers } : {}),
      });
    },
  };
}
