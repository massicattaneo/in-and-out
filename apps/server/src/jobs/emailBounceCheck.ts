import type { Db } from "mongodb";
import type { ImapMailboxConfig } from "../config/env.js";
import { fetchEmailsFromImap, type ImapEmailFetcher } from "../repositories/emailInvoiceSync.js";
import type { JobLogger } from "./dailyScheduler.js";
import { extractHardBouncesFromEmail } from "./emailBounceCheck/bounceParser.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_LOOKBACK_DAYS = 3;

export interface RunEmailBounceCheckOptions {
  db: Db;
  infoMailbox?: ImapMailboxConfig;
  logger?: JobLogger;
  nowMs?: number;
  lookbackDays?: number;
  imapFetcher?: ImapEmailFetcher;
}

export interface EmailBounceCheckResult {
  skipped: boolean;
  scannedEmails: number;
  hardBouncesDetected: number;
  usersMarkedBounced: number;
  subscribersUnsubscribed: number;
  bouncedEmails: string[];
}

function escapeEmailRegex(email: string): string {
  return email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function markClientEmailBounced(
  db: Db,
  email: string,
  reason: string,
  nowMs: number,
): Promise<{ usersUpdated: number; subscribersUpdated: number }> {
  const normalized = email.trim().toLowerCase();
  const caseInsensitive = new RegExp(`^${escapeEmailRegex(normalized)}$`, "i");

  const [userRes, subRes] = await Promise.all([
    db.collection("users").updateMany(
      {
        deleted: { $ne: true },
        emailBounced: { $ne: true },
        $or: [{ email: normalized }, { email: caseInsensitive }],
      },
      {
        $set: {
          emailBounced: true,
          emailBouncedAt: nowMs,
          emailBounceReason: reason,
          "notifications.promotions": "none",
          "notifications.bookReminder": "none",
        },
      },
    ),
    db.collection("newsletter_subscribers").updateMany(
      {
        $or: [{ email: normalized }, { email: caseInsensitive }],
        status: { $ne: "unsubscribed" },
      },
      {
        $set: {
          status: "unsubscribed",
          unsubscribedAt: nowMs,
          emailBounced: true,
          emailBounceReason: reason,
        },
      },
    ),
  ]);

  return {
    usersUpdated: userRes.modifiedCount ?? 0,
    subscribersUpdated: subRes.modifiedCount ?? 0,
  };
}

/**
 * Daily 03:00 Madrid job that inspects recent emails in `info@inandoutbelleza.com` (read-only)
 * for permanent hard bounces (`bad recipient` / 550 / 5.1.1), flags matching clients with
 * `emailBounced: true`, and disables automated email deliveries (newsletter + reminders).
 */
export async function runEmailBounceCheck(
  options: RunEmailBounceCheckOptions,
): Promise<EmailBounceCheckResult> {
  const { db, infoMailbox, logger } = options;
  if (!infoMailbox) {
    return {
      skipped: true,
      scannedEmails: 0,
      hardBouncesDetected: 0,
      usersMarkedBounced: 0,
      subscribersUnsubscribed: 0,
      bouncedEmails: [],
    };
  }

  const nowMs = options.nowMs ?? Date.now();
  const lookbackDays = Math.max(1, Math.trunc(options.lookbackDays ?? DEFAULT_LOOKBACK_DAYS));
  const fetcher = options.imapFetcher ?? fetchEmailsFromImap;
  const messages = await fetcher(infoMailbox, {
    sinceDate: new Date(nowMs - lookbackDays * DAY_MS),
    beforeDate: new Date(nowMs + DAY_MS),
  });

  const bounceReasonByEmail = new Map<string, string>();
  for (const msg of messages) {
    for (const bounce of extractHardBouncesFromEmail(msg)) {
      if (!bounceReasonByEmail.has(bounce.email)) {
        bounceReasonByEmail.set(bounce.email, bounce.reason);
      }
    }
  }

  let usersMarkedBounced = 0;
  let subscribersUnsubscribed = 0;
  for (const [email, reason] of bounceReasonByEmail.entries()) {
    const updated = await markClientEmailBounced(db, email, reason, nowMs);
    usersMarkedBounced += updated.usersUpdated;
    subscribersUnsubscribed += updated.subscribersUpdated;
  }

  const bouncedEmails = Array.from(bounceReasonByEmail.keys());
  logger?.info(
    {
      scannedEmails: messages.length,
      hardBouncesDetected: bouncedEmails.length,
      usersMarkedBounced,
      subscribersUnsubscribed,
    },
    "Completed email bounce check on info@ mailbox",
  );

  return {
    skipped: false,
    scannedEmails: messages.length,
    hardBouncesDetected: bouncedEmails.length,
    usersMarkedBounced,
    subscribersUnsubscribed,
    bouncedEmails,
  };
}
