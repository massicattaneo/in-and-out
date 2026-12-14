import { stripTrailingSlashes, type getPinoLogger } from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db } from "mongodb";
import type { NewsletterTokenService } from "../newsletter/tokens.js";
import { unsubscribeNewsletterWithToken } from "../repositories/newsletter.js";

export interface RegisterNewsletterRoutesOptions {
  db?: Db;
  newsletterTokens: NewsletterTokenService;
  webOrigin: string;
  logger: ReturnType<typeof getPinoLogger>;
}

async function extractTokenFromRequest(
  queryToken: string | undefined,
  req: Request,
): Promise<string> {
  if (queryToken && queryToken.trim()) {
    return queryToken.trim();
  }

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  try {
    if (contentType.includes("application/json")) {
      const parsed = (await req.json()) as { token?: unknown };
      if (typeof parsed?.token === "string") return parsed.token.trim();
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const rawBody = await req.text();
      const params = new URLSearchParams(rawBody);
      const token = params.get("token");
      if (token) return token.trim();
    }
  } catch {
    return "";
  }
  return "";
}

/** Registers RFC 8058 one-click HTTP unsubscribe and browser fallback routes. */
export function registerNewsletterRoutes(app: Hono, options: RegisterNewsletterRoutesOptions) {
  const cleanWebOrigin = stripTrailingSlashes(options.webOrigin);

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
