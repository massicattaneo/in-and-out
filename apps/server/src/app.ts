import { getPinoLogger, type AuthProviders, type WafConfig } from "@in-and-out/domain";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { randomUUID } from "crypto";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Db } from "mongodb";
import type { AuthInstance } from "./auth/auth.js";
import type { AuthMailer } from "./auth/mailer.js";
import type { SabadellClient } from "./payments/sabadell.js";
import { createNewsletterTokenService, type NewsletterTokenService } from "./newsletter/tokens.js";
import {
  createOrderReceiptTokenService,
  type OrderReceiptTokenService,
} from "./pdf/orderReceiptToken.js";
import { registerCareersApplyRoute } from "./routes/careersApply.js";
import { registerGiftPdfRoute } from "./routes/giftPdf.js";
import { registerMediaProxyRoutes } from "./routes/mediaProxy.js";
import { registerNewsletterRoutes } from "./routes/newsletter.js";
import { registerOrderPdfRoutes } from "./routes/orderPdf.js";
import { registerSabadellCheckoutRoutes } from "./routes/sabadellCheckout.js";
import { registerWafMiddleware } from "./security/wafMiddleware.js";
import { appRouter } from "./trpc/router.js";

export interface CreateAppOptions {
  auth?: AuthInstance;
  authProviders?: AuthProviders;
  db?: Db;
  mailer?: AuthMailer;
  sabadell?: SabadellClient;
  authSecret?: string;
  newsletterTokens?: NewsletterTokenService;
  orderReceiptTokens?: OrderReceiptTokenService;
  careersEmail?: string;
  corsOrigins?: string[];
  webOrigin?: string;
  apiOrigin?: string;
  waf?: Partial<WafConfig>;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono();
  const corsOrigins = options.corsOrigins ?? ["http://localhost:3000", "http://localhost:5173"];
  const webOrigin = options.webOrigin ?? corsOrigins[0] ?? "http://localhost:3000";
  const authProviders = options.authProviders ?? { google: false, apple: false };
  const newsletterTokens =
    options.newsletterTokens ?? createNewsletterTokenService(options.authSecret);
  const orderReceiptTokens =
    options.orderReceiptTokens ?? createOrderReceiptTokenService(options.authSecret);
  const logger = getPinoLogger({ prettier: true });

  app.use(
    "*",
    cors({
      origin: corsOrigins,
      allowHeaders: ["Content-Type", "Authorization"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      exposeHeaders: ["set-auth-token"],
      credentials: true,
    }),
  );

  registerWafMiddleware(app, {
    logger,
    corsOrigins,
    wafConfig: options.waf,
  });

  app.get("/health", (c) => {
    return c.json({ ok: true, service: "in-and-out-server" });
  });

  app.get("/robots.txt", (c) => {
    const body = [
      "User-agent: *",
      "Allow: /google/drive/",
      "Allow: /uploads/",
      "Allow: /wp-uploads/",
      "Disallow: /",
      "",
    ].join("\n");
    return c.text(body, 200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    });
  });

  registerCareersApplyRoute(app, {
    db: options.db,
    mailer: options.mailer,
    careersEmail: options.careersEmail,
    logger,
  });
  registerGiftPdfRoute(app, { db: options.db, webOrigin, logger });
  registerOrderPdfRoutes(app, {
    db: options.db,
    auth: options.auth,
    sabadell: options.sabadell,
    orderReceiptTokens,
    webOrigin,
    logger,
  });
  registerMediaProxyRoutes(app);
  registerNewsletterRoutes(app, {
    db: options.db,
    newsletterTokens,
    webOrigin,
    logger,
  });
  registerSabadellCheckoutRoutes(app, {
    db: options.db,
    auth: options.auth,
    mailer: options.mailer,
    sabadell: options.sabadell,
    orderReceiptTokens,
    webOrigin,
    apiOrigin: options.apiOrigin,
    corsOrigins,
    logger,
  });

  if (options.auth) {
    const auth = options.auth;
    app.on(["POST", "GET"], "/api/auth/*", (c) => {
      return auth.handler(c.req.raw);
    });
  }

  app.all("/trpc/*", (c) => {
    return fetchRequestHandler({
      endpoint: "/trpc",
      req: c.req.raw,
      router: appRouter,
      createContext: async () => {
        const session = options.auth
          ? await options.auth.api.getSession({ headers: c.req.raw.headers })
          : null;
        return {
          headers: c.req.raw.headers,
          session,
          authProviders,
          db: options.db ?? null,
          mailer: options.mailer,
          sabadell: options.sabadell,
          newsletterTokens,
          orderReceiptTokens,
          webOrigin,
          apiOrigin: options.apiOrigin,
          logger,
          requestId: randomUUID(),
        };
      },
    });
  });

  return app;
}
