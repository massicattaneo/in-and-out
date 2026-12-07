import type { AuthSessionUser } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { createNewsletterTokenService } from "../newsletter/tokens.js";
import {
  confirmNewsletterSubscription,
  fetchAuthenticatedNewsletterStatus,
  requestNewsletterUnsubscribe,
  subscribeToNewsletter,
  syncNewsletterSubscriberFromProfile,
  unsubscribeNewsletterWithToken,
} from "./newsletter.js";

function createInMemoryNewsletterDb(seedUsers: Array<Record<string, unknown>> = []) {
  const subscribers = new Map<string, Record<string, unknown>>();
  const users = seedUsers.map((doc) => ({ ...doc }));

  const db = {
    collection(name: string) {
      if (name === "newsletter_subscribers") {
        return {
          findOne: async (filter: { email?: string }) => {
            if (!filter.email) return null;
            return subscribers.get(filter.email) ?? null;
          },
          updateOne: async (
            filter: { email: string },
            update: { $set?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> },
            opts?: { upsert?: boolean },
          ) => {
            const existing = subscribers.get(filter.email);
            if (!existing) {
              if (!opts?.upsert) return { matchedCount: 0, modifiedCount: 0 };
              const nextDoc = {
                _id: `sub-${subscribers.size + 1}`,
                email: filter.email,
                ...(update.$setOnInsert ?? {}),
                ...(update.$set ?? {}),
              };
              subscribers.set(filter.email, nextDoc);
              return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
            }
            subscribers.set(filter.email, {
              ...existing,
              ...(update.$set ?? {}),
            });
            return { matchedCount: 1, modifiedCount: 1 };
          },
        };
      }

      if (name === "users") {
        const matchesUser = (doc: Record<string, unknown>, filter: Record<string, unknown>) => {
          if (filter.deleted && doc.deleted === true) return false;
          const clauses = filter.$or as Array<Record<string, unknown>> | undefined;
          if (!clauses) return true;
          return clauses.some((clause) => {
            if (clause.email instanceof RegExp) {
              return typeof doc.email === "string" && clause.email.test(doc.email);
            }
            if (typeof clause.email === "string") {
              return doc.email === clause.email;
            }
            if (typeof clause._email === "string") {
              return doc._email === clause._email;
            }
            return false;
          });
        };

        return {
          findOne: async (filter: Record<string, unknown>) =>
            users.find((doc) => matchesUser(doc, filter)) ?? null,
          updateMany: async (
            filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown> },
          ) => {
            let modifiedCount = 0;
            for (const doc of users) {
              if (!matchesUser(doc, filter)) continue;
              const set = update.$set ?? {};
              for (const [key, value] of Object.entries(set)) {
                if (key === "notifications.promotions") {
                  doc.notifications = {
                    ...((doc.notifications as Record<string, unknown> | undefined) ?? {}),
                    promotions: value,
                  };
                } else if (key === "notifications.news") {
                  doc.notifications = {
                    ...((doc.notifications as Record<string, unknown> | undefined) ?? {}),
                    news: value,
                  };
                } else {
                  doc[key] = value;
                }
              }
              modifiedCount += 1;
            }
            return { modifiedCount };
          },
        };
      }

      if (name === "user") {
        return {
          findOne: async () => null,
          updateOne: async () => ({ modifiedCount: 0 }),
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;

  return { db, subscribers, users };
}

function createFakeMailer() {
  const sent: SendEmailPayload[] = [];
  const mailer: AuthMailer = {
    isConfigured: true,
    sendEmail: async (payload) => {
      sent.push(payload);
    },
  };
  return { mailer, sent };
}

function extractTokenFromHtml(html: string): string {
  const match = html.match(/token=([A-Za-z0-9._-]+)/);
  if (!match?.[1]) {
    throw new Error(`Token not found in HTML: ${html}`);
  }
  return decodeURIComponent(match[1]);
}

const verifiedCustomer: AuthSessionUser = {
  id: "ba-lucia",
  email: "lucia@example.com",
  name: "Lucia",
  surname: "Gomez",
  phone: "600111222",
  role: "customer",
  preferredLocale: "es",
  emailVerified: true,
  legacyUserId: "legacy-1",
  notifications: {
    bookReminder: "email",
    promotions: "none",
  },
};

describe("newsletter token service & repository", () => {
  it("signs, verifies, and rejects invalid, wrong-purpose, or expired tokens", () => {
    const tokens = createNewsletterTokenService("test-secret-key-123");
    const now = 1_700_000_000_000;

    const confirmToken = tokens.signConfirmToken("Test@Example.com", "en", now);
    expect(tokens.verifyToken(confirmToken, "confirm", now + 1000)).toEqual({
      action: "confirm",
      email: "test@example.com",
      locale: "en",
      exp: now + 48 * 60 * 60 * 1000,
    });

    // Reject wrong purpose
    expect(tokens.verifyToken(confirmToken, "unsubscribe", now + 1000)).toBeNull();
    // Reject tampered signature
    expect(tokens.verifyToken(`${confirmToken.slice(0, -2)}xx`, "confirm", now + 1000)).toBeNull();
    // Reject expired token (after 48h)
    expect(tokens.verifyToken(confirmToken, "confirm", now + 49 * 60 * 60 * 1000)).toBeNull();
  });

  it("runs full double opt-in for guests and sends welcome email with RFC 8058 headers", async () => {
    const { db, subscribers, users } = createInMemoryNewsletterDb([
      {
        _id: "legacy-1",
        email: "guest@example.com",
        notifications: { bookReminder: "email", promotions: "none" },
      },
    ]);
    const { mailer, sent } = createFakeMailer();
    const tokenService = createNewsletterTokenService("secret-1");

    const subRes = await subscribeToNewsletter(
      db,
      { email: "Guest@Example.com", locale: "es", source: "footer" },
      {
        mailer,
        tokenService,
        webOrigin: "https://inandoutbelleza.es",
        apiOrigin: "https://api.inandoutbelleza.es",
      },
    );

    expect(subRes.isOk()).toBe(true);
    expect(subRes._unsafeUnwrap()).toEqual({
      status: "pending_confirmation",
    });
    expect(subscribers.get("guest@example.com")?.status).toBe("pending");
    // Must not activate legacy promotions before confirmation click
    expect((users[0]?.notifications as Record<string, unknown>)?.promotions).toBe("none");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toContain("Confirma");

    const confirmToken = extractTokenFromHtml(sent[0]!.html);
    const confirmRes = await confirmNewsletterSubscription(db, confirmToken, {
      mailer,
      tokenService,
      webOrigin: "https://inandoutbelleza.es",
      apiOrigin: "https://api.inandoutbelleza.es",
    });

    expect(confirmRes.isOk()).toBe(true);
    expect(confirmRes._unsafeUnwrap()).toEqual({
      status: "subscribed",
      email: "guest@example.com",
    });
    expect(subscribers.get("guest@example.com")?.status).toBe("subscribed");
    expect((users[0]?.notifications as Record<string, unknown>)?.promotions).toBe("email");
    expect(sent).toHaveLength(2);
    expect(sent[1]?.headers?.["List-Unsubscribe"]).toContain(
      "https://api.inandoutbelleza.es/api/newsletter/one-click-unsubscribe?token=",
    );
    expect(sent[1]?.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  });

  it("subscribes authenticated verified customer immediately on matching email, but uses double opt-in for another email", async () => {
    const { db, subscribers, users } = createInMemoryNewsletterDb([
      {
        _id: "legacy-1",
        email: "lucia@example.com",
        notifications: { bookReminder: "email", promotions: "none" },
      },
    ]);
    const { mailer, sent } = createFakeMailer();
    const tokenService = createNewsletterTokenService("secret-2");

    const ownRes = await subscribeToNewsletter(
      db,
      { email: "LUCIA@example.com", locale: "en", source: "newsletter-page" },
      {
        mailer,
        tokenService,
        webOrigin: "https://inandoutbelleza.es",
        authenticatedCustomer: verifiedCustomer,
      },
    );

    expect(ownRes.isOk()).toBe(true);
    expect(ownRes._unsafeUnwrap().status).toBe("subscribed");
    expect(subscribers.get("lucia@example.com")?.status).toBe("subscribed");
    expect((users[0]?.notifications as Record<string, unknown>)?.promotions).toBe("email");
    expect(sent).toHaveLength(1);

    const otherRes = await subscribeToNewsletter(
      db,
      { email: "friend@example.com", locale: "en", source: "footer" },
      {
        mailer,
        tokenService,
        webOrigin: "https://inandoutbelleza.es",
        authenticatedCustomer: verifiedCustomer,
      },
    );

    expect(otherRes.isOk()).toBe(true);
    expect(otherRes._unsafeUnwrap().status).toBe("pending_confirmation");
    expect(sent).toHaveLength(2);
  });

  it("prevents email enumeration on guest unsubscribe requests while unsubscribing valid tokens", async () => {
    const { db, subscribers, users } = createInMemoryNewsletterDb([
      {
        _id: "legacy-1",
        email: "lucia@example.com",
        notifications: { bookReminder: "email", promotions: "email" },
      },
    ]);
    const { mailer, sent } = createFakeMailer();
    const tokenService = createNewsletterTokenService("secret-3");

    // Seed active subscriber
    await syncNewsletterSubscriberFromProfile(db, {
      email: "lucia@example.com",
      promotionsPref: "email",
      locale: "es",
      legacyUserId: "legacy-1",
    });

    const unknownRes = await requestNewsletterUnsubscribe(
      db,
      { email: "nobody@example.com", locale: "es" },
      { mailer, tokenService, webOrigin: "https://inandoutbelleza.es" },
    );
    expect(unknownRes.isOk()).toBe(true);
    expect(unknownRes._unsafeUnwrap()).toEqual({ status: "confirmation_sent" });
    expect(sent).toHaveLength(0);

    const knownRes = await requestNewsletterUnsubscribe(
      db,
      { email: "lucia@example.com", locale: "es" },
      { mailer, tokenService, webOrigin: "https://inandoutbelleza.es" },
    );
    expect(knownRes.isOk()).toBe(true);
    expect(knownRes._unsafeUnwrap()).toEqual({ status: "confirmation_sent" });
    expect(sent).toHaveLength(1);

    const unsubToken = extractTokenFromHtml(sent[0]!.html);
    const applyRes = await unsubscribeNewsletterWithToken(db, unsubToken, { tokenService });
    expect(applyRes.isOk()).toBe(true);
    expect(applyRes._unsafeUnwrap()).toEqual({
      status: "unsubscribed",
      email: "lucia@example.com",
    });
    expect(subscribers.get("lucia@example.com")?.status).toBe("unsubscribed");
    expect((users[0]?.notifications as Record<string, unknown>)?.promotions).toBe("none");

    const invalidTokenRes = await unsubscribeNewsletterWithToken(db, "tampered", { tokenService });
    expect(invalidTokenRes.isErr()).toBe(true);
  });

  it("allows immediate unsubscribe for authenticated verified customer and keeps profile status in sync", async () => {
    const { db, subscribers, users } = createInMemoryNewsletterDb([
      {
        _id: "legacy-1",
        email: "lucia@example.com",
        notifications: { bookReminder: "email", promotions: "none" },
      },
    ]);
    const { mailer } = createFakeMailer();
    const tokenService = createNewsletterTokenService("secret-4");

    await syncNewsletterSubscriberFromProfile(db, {
      email: "lucia@example.com",
      promotionsPref: "email",
      locale: "es",
      legacyUserId: "legacy-1",
    });

    const statusBefore = await fetchAuthenticatedNewsletterStatus(db, verifiedCustomer);
    expect(statusBefore).toEqual({
      subscribed: true,
      email: "lucia@example.com",
    });

    const immediateRes = await requestNewsletterUnsubscribe(
      db,
      { email: "lucia@example.com", locale: "es" },
      {
        mailer,
        tokenService,
        webOrigin: "https://inandoutbelleza.es",
        authenticatedCustomer: verifiedCustomer,
      },
    );
    expect(immediateRes.isOk()).toBe(true);
    expect(immediateRes._unsafeUnwrap()).toEqual({ status: "unsubscribed" });
    expect(subscribers.get("lucia@example.com")?.status).toBe("unsubscribed");
    expect((users[0]?.notifications as Record<string, unknown>)?.promotions).toBe("none");

    const statusAfter = await fetchAuthenticatedNewsletterStatus(db, verifiedCustomer);
    expect(statusAfter).toEqual({
      subscribed: false,
      email: "lucia@example.com",
    });
  });
});
