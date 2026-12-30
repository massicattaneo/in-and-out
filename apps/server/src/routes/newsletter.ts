import { canonicalizePublicWebOrigin, type getPinoLogger } from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db } from "mongodb";
import { z } from "zod";
import type { NewsletterTokenService } from "../newsletter/tokens.js";
import { unsubscribeNewsletterWithToken } from "../repositories/newsletter.js";

const newsletterTokenBodySchema = z.object({
  token: z.string().trim().min(1).max(2048).optional(),
});

const newsletterTokenQuerySchema = z.object({
  token: z.string().trim().max(2048).optional(),
});

export interface RegisterNewsletterRoutesOptions {
  db?: Db;
  newsletterTokens: NewsletterTokenService;
  webOrigin: string;
  logger: ReturnType<typeof getPinoLogger>;
}

function parseTokenBodyPayload(payload: unknown): string {
  const parsed = newsletterTokenBodySchema.safeParse(payload);
  if (!parsed.success) return "";
  return parsed.data.token ?? "";
}

async function extractTokenFromRequestBody(req: Request): Promise<string> {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  try {
    if (contentType.includes("application/json")) {
      return parseTokenBodyPayload(await req.json());
    }
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const params = new URLSearchParams(await req.text());
      return parseTokenBodyPayload({ token: params.get("token") ?? undefined });
    }
  } catch {
    return "";
  }
  return "";
}

async function extractTokenFromRequest(
  queryToken: string | undefined,
  req: Request,
): Promise<string> {
  const parsedQuery = newsletterTokenQuerySchema.safeParse({ token: queryToken });
  if (parsedQuery.success && parsedQuery.data.token) {
    return parsedQuery.data.token;
  }
  return extractTokenFromRequestBody(req);
}

/** Registers RFC 8058 one-click HTTP unsubscribe and browser fallback routes. */
export function registerNewsletterRoutes(app: Hono, options: RegisterNewsletterRoutesOptions) {
  const cleanWebOrigin = canonicalizePublicWebOrigin(options.webOrigin);

  app.post("/api/newsletter/one-click-unsubscribe", async (c) => {
    const token = await extractTokenFromRequest(c.req.query("token"), c.req.raw);
    if (!token) {
      return c.json({ ok: false, error: "Missing newsletter unsubscribe token" }, 400);
    }

    if (!options.db) {
      return c.json({ ok: false, error: "Database connection unavailable" }, 503);
    }

    const result = await unsubscribeNewsletterWithToken(options.db, token, {
      tokenService: options.newsletterTokens,
    });

    if (result.isErr()) {
      options.logger.warn(
        { error: result.error.message, code: result.error.code },
        "One-click newsletter unsubscribe failed",
      );
      return c.json(
        { ok: false, error: result.error.message },
        result.error.code === "BAD_REQUEST" ? 400 : 500,
      );
    }

    return c.json({ ok: true, status: result.value.status }, 200);
  });

  // Redirect GET hits (e.g. legacy mail clients or manual visits) without mutating state on GET.
  app.get("/api/newsletter/one-click-unsubscribe", (c) => {
    const token = (c.req.query("token") ?? "").trim();
    const verified = token ? options.newsletterTokens.verifyToken(token, "unsubscribe") : null;
    const locale = verified?.locale ?? "es";
    const params = new URLSearchParams({ action: "unsubscribe" });
    if (token) {
      params.set("token", token);
    }
    return c.redirect(`${cleanWebOrigin}/${locale}/newsletter?${params.toString()}`, 302);
  });
}
