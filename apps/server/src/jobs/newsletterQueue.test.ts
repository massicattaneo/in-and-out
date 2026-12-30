import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { createNewsletterTokenService } from "../newsletter/tokens.js";
import {
  createNewsletterCampaign,
  NEWSLETTER_CAMPAIGNS_COLLECTION,
  resolveNewsletterAudience,
  sendTestNewsletterEmail,
  type NewsletterCampaignDoc,
} from "../repositories/adminNewsletters.js";
import { madridLocalToUtcMs } from "../repositories/booking.js";
import { processNewsletterQueue } from "./newsletterQueue.js";

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  for (const [key, cond] of Object.entries(filter)) {
    const val = key.includes(".")
      ? key.split(".").reduce<unknown>((acc, part) => {
          if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[part];
          return undefined;
        }, doc)
      : doc[key];

    if (cond && typeof cond === "object" && !Array.isArray(cond) && !(cond instanceof ObjectId)) {
      const ops = cond as { $ne?: unknown; $in?: unknown[]; $lte?: string | number };
      if (ops.$ne !== undefined && val === ops.$ne) return false;
      if (ops.$in && !ops.$in.includes(val)) return false;
      if (ops.$lte !== undefined && !(String(val) <= String(ops.$lte))) return false;
    } else if (String(val) !== String(cond)) {
      return false;
    }
  }
  return true;
}

function createMockDb(seed: {
  users?: Array<Record<string, unknown>>;
  newsletter_subscribers?: Array<Record<string, unknown>>;
  newsletter_campaigns?: NewsletterCampaignDoc[];
}) {
  const store: Record<string, Array<Record<string, unknown>>> = {
    users: (seed.users ?? []).map((r) => ({ ...r })),
    newsletter_subscribers: (seed.newsletter_subscribers ?? []).map((r) => ({ ...r })),
    [NEWSLETTER_CAMPAIGNS_COLLECTION]: (seed.newsletter_campaigns ?? []).map(
      (r) => ({ ...r }) as unknown as Record<string, unknown>,
    ),
  };

  return {
    db: {
      collection(name: string) {
        if (!store[name]) store[name] = [];
        return {
          find(filter: Record<string, unknown> = {}) {
            let matched = store[name]!.filter((r) => matchesFilter(r, filter));
            return {
              sort() {
                matched = [...matched].sort(
                  (a, b) => Number(a.createdAtMs ?? 0) - Number(b.createdAtMs ?? 0),
                );
                return this;
              },
              limit(n: number) {
                matched = matched.slice(0, n);
                return this;
              },
              toArray: async () => matched.map((r) => ({ ...r })),
            };
          },
          async insertOne(doc: Record<string, unknown>) {
            store[name]!.push({ ...doc });
            return { insertedId: doc._id };
          },
          async updateOne(
            filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown> },
          ) {
            const found = store[name]!.find((r) => matchesFilter(r, filter));
            if (!found) return { matchedCount: 0, modifiedCount: 0 };
            if (update.$set) Object.assign(found, update.$set);
            return { matchedCount: 1, modifiedCount: 1 };
          },
        };
      },
    } as unknown as Db,
    store,
  };
}

describe("resolveNewsletterAudience & processNewsletterQueue", () => {
  const NOW = madridLocalToUtcMs("2026-06-15", 8);
  const DAY = 24 * 60 * 60 * 1000;

  it("deduplicates users + web subscribers, honors unsubscribes, and filters vip / at_risk / center", async () => {
    const { db } = createMockDb({
      users: [
        {
          email: "vip@example.com",
          name: "Ana",
          notifications: { promotions: "email" },
          lastVisited: NOW - 10 * DAY,
          lastVisitedCenterIndex: 0,
          stats: { visitsCountYear: 12, totalSpentYear: 650, favoriteCenterIndex: 0 },
        },
        {
          email: "risk@example.com",
          name: "Elena",
          notifications: { promotions: "email" },
          lastVisited: NOW - 90 * DAY,
          lastVisitedCenterIndex: 1,
          stats: { visitsCountYear: 6, totalSpentYear: 350, favoriteCenterIndex: 1 },
        },
        {
          email: "unsub@example.com",
          name: "OptOut",
          notifications: { promotions: "email" },
        },
        {
          email: "none@example.com",
          name: "NoPromo",
          notifications: { promotions: "none" },
        },
      ],
      newsletter_subscribers: [
        { email: "web@example.com", status: "subscribed", locale: "en" },
        { email: "unsub@example.com", status: "unsubscribed", locale: "es" },
      ],
    });

    const all = await resolveNewsletterAudience(db, { segment: "all" }, NOW);
    expect(all.map((r) => r.email)).toEqual([
      "risk@example.com",
      "vip@example.com",
      "web@example.com",
    ]);

    const vip = await resolveNewsletterAudience(db, { segment: "vip" }, NOW);
    expect(vip.map((r) => r.email)).toEqual(["vip@example.com"]);

    const atRisk = await resolveNewsletterAudience(db, { segment: "at_risk" }, NOW);
    expect(atRisk.map((r) => r.email)).toEqual(["risk@example.com"]);

    const center1 = await resolveNewsletterAudience(db, { segment: "center", centerIndex: 1 }, NOW);
    expect(center1.map((r) => r.email)).toEqual(["risk@example.com"]);
  });

  it("processes campaigns in daily chunks via SMTP fallback with RFC 8058 unsubscribe headers, and via Brevo when configured", async () => {
    const { db, store } = createMockDb({
      users: [
        { email: "a@example.com", name: "A", notifications: { promotions: "email" } },
        { email: "b@example.com", name: "B", notifications: { promotions: "email" } },
        { email: "c@example.com", name: "C", notifications: { promotions: "email" } },
      ],
    });

    const created = await createNewsletterCampaign(
      db,
      {
        subject: "Verano",
        headline: "Oferta de verano",
        body: "Reserva ya tu tratamiento.",
        imageUrl: "",
        ctaLabel: "Reservar",
        ctaUrl: "https://inandoutbelleza.es/es/reservar",
        audience: { segment: "all" },
        sendFromDate: "2026-06-15",
      },
      { createdBy: "Maxi", nowMs: NOW },
    );
    expect(created.isOk()).toBe(true);

    const sent: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload: SendEmailPayload) => {
        sent.push(payload);
      }),
    };
    const tokens = createNewsletterTokenService("test-secret");

    // Day 1: dailyLimit = 2 -> sends 2 via SMTP, campaign stays "sending"
    const day1 = await processNewsletterQueue({
      db,
      mailer,
      newsletterTokens: tokens,
      webOrigin: "https://inandoutbelleza.es",
      apiOrigin: "https://api.inandoutbelleza.es",
      dailyLimit: 2,
      nowMs: NOW,
    });

    expect(day1.provider).toBe("smtp");
    expect(day1.emailsSent).toBe(2);
    expect(day1.campaignsCompleted).toBe(0);
    expect(sent).toHaveLength(2);
    expect(sent[0]?.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");

    const storedAfterDay1 = store[
      NEWSLETTER_CAMPAIGNS_COLLECTION
    ]?.[0] as unknown as NewsletterCampaignDoc;
    expect(storedAfterDay1.status).toBe("sending");
    expect(storedAfterDay1.sentCount).toBe(2);

    // Day 2: Brevo configured -> sends remaining 1 via Brevo API and marks campaign "sent"
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ messageId: "ok" }), { status: 201 }),
    );
    const day2 = await processNewsletterQueue({
      db,
      brevo: { apiKey: "xkeysib-test", senderEmail: "no-reply@inandoutbelleza.es" },
      newsletterTokens: tokens,
      webOrigin: "https://inandoutbelleza.es",
      dailyLimit: 2,
      nowMs: NOW + DAY,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(day2.provider).toBe("brevo");
    expect(day2.emailsSent).toBe(1);
    expect(day2.campaignsCompleted).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const storedAfterDay2 = store[
      NEWSLETTER_CAMPAIGNS_COLLECTION
    ]?.[0] as unknown as NewsletterCampaignDoc;
    expect(storedAfterDay2.status).toBe("sent");
    expect(storedAfterDay2.sentCount).toBe(3);
  });

  it("sends test newsletter emails strictly via SMTP mailer", async () => {
    const sent: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      async sendEmail(payload) {
        sent.push(payload);
      },
    };
    const tokens = createNewsletterTokenService("test-secret-key-for-newsletter");

    const res = await sendTestNewsletterEmail(
      {
        toEmail: "qa@example.com",
        subject: "Nueva web",
        headline: "Bienvenida",
        body: "Estrenamos nueva web.",
        imageUrl: "",
        ctaLabel: "",
        ctaUrl: "",
      },
      {
        mailer,
        newsletterTokens: tokens,
        webOrigin: "https://inandoutbelleza.es",
      },
    );

    expect(res).toEqual({ sent: true, provider: "smtp" });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("qa@example.com");
    expect(sent[0]?.subject).toBe("[PRUEBA] Nueva web");
  });
});
