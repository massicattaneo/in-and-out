import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import type { ImapMailboxConfig } from "../config/env.js";
import type { ParsedSyncEmail } from "../repositories/emailInvoiceSync.js";
import { runEmailBounceCheck } from "./emailBounceCheck.js";
import { extractHardBouncesFromEmail } from "./emailBounceCheck/bounceParser.js";

const INFO_MAILBOX: ImapMailboxConfig = {
  host: "imap.example.com",
  port: 993,
  secure: true,
  user: "info@inandoutbelleza.com",
  pass: "secret",
};

function makeEmail(overrides: Partial<ParsedSyncEmail> = {}): ParsedSyncEmail {
  return {
    uid: 1,
    messageId: "<bounce-1@mail.example.com>",
    dateMs: Date.UTC(2026, 11, 28, 1, 0, 0),
    fromName: "Mail Delivery System",
    fromEmail: "mailer-daemon@mail.example.com",
    subject: "Undelivered Mail Returned to Sender",
    textBody: "",
    htmlBody: "",
    attachments: [],
    ...overrides,
  };
}

function createFakeDb(
  users: Record<string, unknown>[],
  subscribers: Record<string, unknown>[] = [],
): Db {
  const matchOrEmail = (doc: Record<string, unknown>, filter: Record<string, unknown>) => {
    if (!Array.isArray(filter.$or)) return false;
    const docEmail = String(doc.email ?? "");
    return filter.$or.some((clause: Record<string, unknown>) => {
      if (typeof clause.email === "string") return docEmail === clause.email;
      if (clause.email instanceof RegExp) return clause.email.test(docEmail);
      return false;
    });
  };

  const applySet = (doc: Record<string, unknown>, setFields: Record<string, unknown>) => {
    for (const [key, val] of Object.entries(setFields)) {
      if (key.includes(".")) {
        const [parent, child] = key.split(".");
        if (!doc[parent!] || typeof doc[parent!] !== "object") doc[parent!] = {};
        (doc[parent!] as Record<string, unknown>)[child!] = val;
      } else {
        doc[key] = val;
      }
    }
  };

  return {
    collection(name: string) {
      if (name === "users") {
        return {
          updateMany: async (
            filter: Record<string, unknown>,
            update: { $set: Record<string, unknown> },
          ) => {
            let modifiedCount = 0;
            for (const doc of users) {
              if (doc.deleted === true || doc.emailBounced === true) continue;
              if (!matchOrEmail(doc, filter)) continue;
              applySet(doc, update.$set);
              modifiedCount += 1;
            }
            return { modifiedCount };
          },
        };
      }
      if (name === "newsletter_subscribers") {
        return {
          updateMany: async (
            filter: Record<string, unknown>,
            update: { $set: Record<string, unknown> },
          ) => {
            let modifiedCount = 0;
            for (const doc of subscribers) {
              if (doc.status === "unsubscribed") continue;
              if (!matchOrEmail(doc, filter)) continue;
              applySet(doc, update.$set);
              modifiedCount += 1;
            }
            return { modifiedCount };
          },
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("emailBounceCheck", () => {
  it("extracts permanent bad-recipient hard bounces from DSN attachments and Postfix bodies", () => {
    const dsnEmail = makeEmail({
      textBody: "This is the mail system at host smtp.example.com.",
      attachments: [
        {
          filename: "delivery-status",
          contentType: "message/delivery-status",
          contentDisposition: "inline",
          size: 120,
          content: Buffer.from(
            [
              "Final-Recipient: rfc822; maria@gamil.com",
              "Action: failed",
              "Status: 5.1.1",
              "Diagnostic-Code: smtp; 550 5.1.1 <maria@gamil.com>: Bad recipient address rejected",
            ].join("\r\n"),
          ),
        },
      ],
    });

    expect(extractHardBouncesFromEmail(dsnEmail)).toEqual([
      {
        email: "maria@gamil.com",
        reason: "550 5.1.1 <maria@gamil.com>: Bad recipient address rejected",
      },
    ]);

    const bodyOnlyBounce = makeEmail({
      textBody:
        "<typo.client@hotmal.com>: host mx.hotmal.com said: 550 User unknown in virtual mailbox table",
    });
    expect(extractHardBouncesFromEmail(bodyOnlyBounce)).toEqual([
      {
        email: "typo.client@hotmal.com",
        reason:
          "<typo.client@hotmal.com>: host mx.hotmal.com said: 550 User unknown in virtual mailbox table",
      },
    ]);
  });

  it("ignores temporary soft bounces (mailbox full) and normal non-bounce emails", () => {
    const softBounce = makeEmail({
      textBody: [
        "Final-Recipient: rfc822; fullbox@example.com",
        "Status: 4.2.2",
        "Diagnostic-Code: smtp; 452 Mailbox full - quota exceeded, try again later",
      ].join("\n"),
    });
    expect(extractHardBouncesFromEmail(softBounce)).toEqual([]);

    const normalEmail = makeEmail({
      fromName: "Laura",
      fromEmail: "laura@example.com",
      subject: "Consulta cita",
      textBody: "Hola, quería cambiar mi cita.",
    });
    expect(extractHardBouncesFromEmail(normalEmail)).toEqual([]);
  });

  it("flags bounced clients without deleting email, disables automated emails, and unsubscribes newsletter", async () => {
    const nowMs = Date.UTC(2026, 11, 28, 2, 0, 0);
    const users: Record<string, unknown>[] = [
      {
        _id: "u1",
        email: "Maria@gamil.com",
        name: "María",
        notifications: { promotions: "email", bookReminder: "email" },
      },
      {
        _id: "u2",
        email: "ok@example.com",
        name: "Ana",
        notifications: { promotions: "email", bookReminder: "email" },
      },
    ];
    const subscribers: Record<string, unknown>[] = [
      { email: "maria@gamil.com", status: "subscribed", locale: "es" },
    ];
    const db = createFakeDb(users, subscribers);

    const res = await runEmailBounceCheck({
      db,
      infoMailbox: INFO_MAILBOX,
      nowMs,
      imapFetcher: async () => [
        makeEmail({
          textBody:
            "Final-Recipient: rfc822; maria@gamil.com\nStatus: 5.1.1\nDiagnostic-Code: smtp; 550 Bad recipient",
        }),
      ],
    });

    expect(res).toMatchObject({
      skipped: false,
      scannedEmails: 1,
      hardBouncesDetected: 1,
      usersMarkedBounced: 1,
      subscribersUnsubscribed: 1,
      bouncedEmails: ["maria@gamil.com"],
    });
    // Keeps original email for receptionist to fix typo, disables automated emails
    expect(users[0]?.email).toBe("Maria@gamil.com");
    expect(users[0]?.emailBounced).toBe(true);
    expect(users[0]?.emailBouncedAt).toBe(nowMs);
    expect(users[0]?.emailBounceReason).toBe("550 Bad recipient");
    expect(users[0]?.notifications).toEqual({ promotions: "none", bookReminder: "none" });
    expect(subscribers[0]?.status).toBe("unsubscribed");
    expect(users[1]?.emailBounced).toBeUndefined();
  });
});
