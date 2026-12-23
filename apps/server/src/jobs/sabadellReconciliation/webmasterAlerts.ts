import type { AuthMailer } from "../../auth/mailer.js";
import type { JobLogger } from "../dailyScheduler.js";

export interface ReconciledOrderAlertParams {
  mailer?: AuthMailer;
  webmasterEmail?: string;
  orderId: string;
  orderUserId: string;
  amountCents: number;
  customerEmail?: string;
  logger?: JobLogger;
}

export interface MismatchOrderAlertParams {
  mailer?: AuthMailer;
  webmasterEmail?: string;
  orderId: string;
  errorMessage: string;
  logger?: JobLogger;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sends a webmaster alert when the reconciliation job recovers an orphaned Sabadell payment. */
export async function sendWebmasterReconciledAlert(
  params: ReconciledOrderAlertParams,
): Promise<void> {
  const { mailer, webmasterEmail, orderId, orderUserId, amountCents, customerEmail, logger } =
    params;
  if (!mailer || !webmasterEmail) {
    return;
  }

  const eurAmount = (amountCents / 100).toFixed(2);
  const clientLink = orderUserId
    ? `https://admin.inandoutbelleza.es/admin/es/clientes/${encodeURIComponent(orderUserId)}`
    : "";
  const textLines = [
    `Order ${orderId} (€${eurAmount}) was confirmed by the Sabadell reconciliation job.`,
    customerEmail ? `Customer email: ${customerEmail}` : "",
    clientLink ? `See client: ${clientLink}` : "",
  ].filter(Boolean);
  const htmlLines = [
    `<p>Order <strong>${escapeHtml(orderId)}</strong> (€${escapeHtml(eurAmount)}) was confirmed by the Sabadell reconciliation job.</p>`,
    customerEmail ? `<p>Customer email: ${escapeHtml(customerEmail)}</p>` : "",
    clientLink
      ? `<p>See client: <a href="${escapeHtml(clientLink)}">${escapeHtml(clientLink)}</a></p>`
      : "",
  ].filter(Boolean);

  await mailer
    .sendEmail({
      to: webmasterEmail,
      subject: `[Sabadell Reconciled] Order ${orderId}`,
      text: textLines.join("\n"),
      html: htmlLines.join(""),
    })
    .catch((mailErr: unknown) => {
      logger?.warn(
        { err: mailErr, orderId },
        "Failed to send webmaster alert for reconciled Sabadell order",
      );
    });
}

/** Sends a webmaster alert when an order fails Sabadell amount/currency/terminal verification. */
export async function sendWebmasterMismatchAlert(params: MismatchOrderAlertParams): Promise<void> {
  const { mailer, webmasterEmail, orderId, errorMessage, logger } = params;
  if (!mailer || !webmasterEmail) {
    return;
  }

  await mailer
    .sendEmail({
      to: webmasterEmail,
      subject: `[Sabadell Mismatch Alert] Order ${orderId}`,
      text: `Order ${orderId} failed reconciliation integrity check: ${errorMessage}`,
      html: `<p>Order <strong>${escapeHtml(orderId)}</strong> failed reconciliation integrity check: ${escapeHtml(errorMessage)}</p>`,
    })
    .catch((mailErr: unknown) => {
      logger?.warn(
        { err: mailErr, orderId },
        "Failed to send webmaster alert for Sabadell mismatch",
      );
    });
}
