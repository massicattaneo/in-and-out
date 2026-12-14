import { getPinoLogger, type AuthProviders, type WafConfig } from "@in-and-out/domain";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { randomUUID } from "crypto";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Db } from "mongodb";
import type { AuthInstance } from "./auth/auth.js";
import {
  createDesktopSessionTokenService,
  type DesktopSessionTokenService,
} from "./auth/desktopSessionToken.js";
import { resolveDesktopSessionFromRequest } from "./auth/desktopSessionCookie.js";
import type { AuthMailer } from "./auth/mailer.js";
import type { AiChatEnvConfig, EmailInvoicesEnvConfig } from "./config/env.js";
import type { BrevoConfig } from "./repositories/adminNewsletters.js";
import type { SabadellClient } from "./payments/sabadell.js";
import { createNewsletterTokenService, type NewsletterTokenService } from "./newsletter/tokens.js";
import { createBillTokenService, type BillTokenService } from "./pdf/billToken.js";
import {
  createOrderReceiptTokenService,
  type OrderReceiptTokenService,
} from "./pdf/orderReceiptToken.js";
import { registerAdminFinanceRoutes } from "./routes/adminFinanceRoutes.js";
import type { FtpBackupConfig } from "./jobs/mongoFtpBackup.js";
import { registerAdminGalleryUploadRoute } from "./routes/adminGalleryUpload.js";
import { registerAdminMediaUploadRoute } from "./routes/adminMediaUpload.js";
import { registerAdminWorkerDocumentsRoutes } from "./routes/adminWorkerDocuments.js";
import { registerAdminWorkerHourBookRoute } from "./routes/adminWorkerHourBook.js";
import { registerAdminWorkerPhotoRoute } from "./routes/adminWorkerPhoto.js";
import { registerAiChatRoutes } from "./routes/aiChat.js";
import { registerBillPdfRoutes } from "./routes/billPdf.js";
import { registerCareersApplyRoute } from "./routes/careersApply.js";
import { registerGiftPdfRoute } from "./routes/giftPdf.js";
import { registerMediaProxyRoutes } from "./routes/mediaProxy.js";
import { registerNewsletterRoutes } from "./routes/newsletter.js";
import { registerOrderPdfRoutes } from "./routes/orderPdf.js";
import { registerSabadellCheckoutRoutes } from "./routes/sabadellCheckout.js";
import { registerWafMiddleware } from "./security/wafMiddleware.js";
import { adminRouter } from "./trpc/adminRouter.js";
import { desktopRouter } from "./trpc/desktopRouter.js";
import { appRouter } from "./trpc/router.js";
import { workerRouter } from "./trpc/workerRouter.js";
import type { TrpcContext } from "./trpc/trpc.js";

export interface CreateAppOptions {
  auth?: AuthInstance;
  authProviders?: AuthProviders;
  db?: Db;
  mailer?: AuthMailer;
  sabadell?: SabadellClient;
  authSecret?: string;
  newsletterTokens?: NewsletterTokenService;
  orderReceiptTokens?: OrderReceiptTokenService;
  billTokens?: BillTokenService;
  desktopSessionTokens?: DesktopSessionTokenService;
  careersEmail?: string;
  webmasterEmail?: string;
  isProduction?: boolean;
  corsOrigins?: string[];
  webOrigin?: string;
  apiOrigin?: string;
  waf?: Partial<WafConfig>;
  emailInvoices?: EmailInvoicesEnvConfig;
  aiChat?: AiChatEnvConfig;
  brevo?: BrevoConfig;
  newsletterDailyLimit?: number;
  ftpBackup?: FtpBackupConfig;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono();
  const corsOrigins = options.corsOrigins ?? [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://localhost:5176",
    "http://localhost:5177",
  ];
  const webOrigin = options.webOrigin ?? corsOrigins[0] ?? "http://localhost:3000";
  const authProviders = options.authProviders ?? { google: false, apple: false, facebook: false };
  const newsletterTokens =
    options.newsletterTokens ?? createNewsletterTokenService(options.authSecret);
  const orderReceiptTokens =
    options.orderReceiptTokens ?? createOrderReceiptTokenService(options.authSecret);
  const billTokens = options.billTokens ?? createBillTokenService(options.authSecret);
  const desktopSessionTokens =
    options.desktopSessionTokens ?? createDesktopSessionTokenService(options.authSecret);
  const isProduction = options.isProduction ?? process.env.NODE_ENV === "production";
  const logger = getPinoLogger({ prettier: true });

  app.use(
    "*",
    cors({
      origin: corsOrigins,
      allowHeaders: ["Content-Type", "Authorization", "X-Inout-App"],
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
  registerBillPdfRoutes(app, {
    db: options.db,
    billTokens,
    desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    logger,
  });
  registerOrderPdfRoutes(app, {
    db: options.db,
    auth: options.auth,
    sabadell: options.sabadell,
    orderReceiptTokens,
    webOrigin,
    logger,
  });
  registerAdminMediaUploadRoute(app, {
    db: options.db,
    desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    logger,
  });
  registerAdminGalleryUploadRoute(app, {
    db: options.db,
    desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    logger,
  });
  registerAdminFinanceRoutes(app, {
    db: options.db,
    desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    emailInvoices: options.emailInvoices,
    logger,
  });
  registerAdminWorkerPhotoRoute(app, {
    db: options.db,
    desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    logger,
  });
  registerAdminWorkerHourBookRoute(app, {
    db: options.db,
    desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    logger,
  });
  registerAdminWorkerDocumentsRoutes(app, {
    db: options.db,
    mailer: options.mailer,
    desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    logger,
  });
  registerMediaProxyRoutes(app, { db: options.db });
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
  registerAiChatRoutes(app, {
    db: options.db,
    auth: options.auth,
    aiChat: options.aiChat,
    logger,
  });

  if (options.auth) {
    const auth = options.auth;
    app.on(["POST", "GET"], "/api/auth/*", (c) => {
      return auth.handler(c.req.raw);
    });
  }

  const createContext = async (
    req: Request,
    resHeaders: Headers | undefined,
    mode: "customer" | "desktop" | "admin" | "worker",
  ): Promise<TrpcContext> => {
    const session =
      mode === "customer" && options.auth
        ? await options.auth.api.getSession({ headers: req.headers })
        : null;
    const effectiveDesktopMode =
      mode === "desktop" && req.headers.get("x-inout-app")?.trim().toLowerCase() === "worker"
        ? "worker"
        : mode;
    const desktopSession =
      effectiveDesktopMode === "desktop" ||
      effectiveDesktopMode === "admin" ||
      effectiveDesktopMode === "worker"
        ? resolveDesktopSessionFromRequest(req.headers, desktopSessionTokens, effectiveDesktopMode)
        : null;

    return {
      headers: req.headers,
      resHeaders,
      requestUrl: req.url,
      session,
      desktopSession,
      authProviders,
      db: options.db ?? null,
      mailer: options.mailer,
      sabadell: options.sabadell,
      newsletterTokens,
      orderReceiptTokens,
      billTokens,
      desktopSessionTokens,
      authSecret: options.authSecret,
      webmasterEmail: options.webmasterEmail,
      isProduction,
      webOrigin,
      apiOrigin: options.apiOrigin,
      emailInvoices: options.emailInvoices,
      brevo: options.brevo,
      newsletterDailyLimit: options.newsletterDailyLimit,
      ftpBackup: options.ftpBackup,
      logger,
      requestId: randomUUID(),
    };
  };

  app.all("/trpc/*", (c) => {
    return fetchRequestHandler({
      endpoint: "/trpc",
      req: c.req.raw,
      router: appRouter,
      createContext: ({ req, resHeaders }) => createContext(req, resHeaders, "customer"),
    });
  });

  app.all("/trpc-desktop/*", (c) => {
    return fetchRequestHandler({
      endpoint: "/trpc-desktop",
      req: c.req.raw,
      router: desktopRouter,
      createContext: ({ req, resHeaders }) => createContext(req, resHeaders, "desktop"),
    });
  });

  app.all("/trpc-admin/*", (c) => {
    return fetchRequestHandler({
      endpoint: "/trpc-admin",
      req: c.req.raw,
      router: adminRouter,
      createContext: ({ req, resHeaders }) => createContext(req, resHeaders, "admin"),
    });
  });

  app.all("/trpc-worker/*", (c) => {
    return fetchRequestHandler({
      endpoint: "/trpc-worker",
      req: c.req.raw,
      router: workerRouter,
      createContext: ({ req, resHeaders }) => createContext(req, resHeaders, "worker"),
    });
  });

  return app;
}
