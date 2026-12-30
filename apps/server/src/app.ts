import {
  canonicalizePublicWebOrigin,
  getPinoLogger,
  type AuthProviders,
  type WafConfig,
} from "@in-and-out/domain";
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
  invoiceRequestMailer?: AuthMailer;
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

type TrpcAppMode = "customer" | "desktop" | "admin" | "worker";

const DEFAULT_CORS_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
  "http://localhost:5176",
  "http://localhost:5177",
];

const ROBOTS_TXT_BODY = [
  "User-agent: *",
  "Allow: /google/drive/",
  "Allow: /uploads/",
  "Allow: /wp-uploads/",
  "Disallow: /",
  "",
].join("\n");

function resolveAppRuntime(options: CreateAppOptions) {
  const corsOrigins = options.corsOrigins ?? DEFAULT_CORS_ORIGINS;
  const isProduction = options.isProduction ?? process.env.NODE_ENV === "production";
  return {
    corsOrigins,
    webOrigin: canonicalizePublicWebOrigin(
      options.webOrigin ?? corsOrigins[0] ?? "http://localhost:3000",
    ),
    authProviders: options.authProviders ?? { google: false, apple: false, facebook: false },
    newsletterTokens: options.newsletterTokens ?? createNewsletterTokenService(options.authSecret),
    orderReceiptTokens:
      options.orderReceiptTokens ?? createOrderReceiptTokenService(options.authSecret),
    billTokens: options.billTokens ?? createBillTokenService(options.authSecret),
    desktopSessionTokens:
      options.desktopSessionTokens ?? createDesktopSessionTokenService(options.authSecret),
    isProduction,
    logger: getPinoLogger({ prettier: true, isProduction }),
  };
}

type ResolvedAppRuntime = ReturnType<typeof resolveAppRuntime>;

function registerCoreMiddlewareAndSystemRoutes(
  app: Hono,
  runtime: ResolvedAppRuntime,
  options: CreateAppOptions,
): void {
  app.use(
    "*",
    cors({
      origin: runtime.corsOrigins,
      allowHeaders: ["Content-Type", "Authorization", "X-Inout-App"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      exposeHeaders: ["set-auth-token"],
      credentials: true,
    }),
  );

  registerWafMiddleware(app, {
    logger: runtime.logger,
    corsOrigins: runtime.corsOrigins,
    wafConfig: options.waf,
    desktopSessionTokens: runtime.desktopSessionTokens,
  });

  app.get("/health", (c) => c.json({ ok: true, service: "in-and-out-server" }));

  app.get("/robots.txt", (c) =>
    c.text(ROBOTS_TXT_BODY, 200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    }),
  );

  if (options.auth) {
    const auth = options.auth;
    app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));
  }
}

function registerPublicHttpRoutes(
  app: Hono,
  runtime: ResolvedAppRuntime,
  options: CreateAppOptions,
): void {
  const { logger, webOrigin, billTokens, desktopSessionTokens, orderReceiptTokens } = runtime;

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
  registerMediaProxyRoutes(app, { db: options.db });
  registerNewsletterRoutes(app, {
    db: options.db,
    newsletterTokens: runtime.newsletterTokens,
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
    corsOrigins: runtime.corsOrigins,
    logger,
  });
  registerAiChatRoutes(app, {
    db: options.db,
    auth: options.auth,
    aiChat: options.aiChat,
    logger,
  });
}

function registerAdminHttpRoutes(
  app: Hono,
  runtime: ResolvedAppRuntime,
  options: CreateAppOptions,
): void {
  const adminDeps = {
    db: options.db,
    desktopSessionTokens: runtime.desktopSessionTokens,
    webmasterEmail: options.webmasterEmail,
    logger: runtime.logger,
  };

  registerAdminMediaUploadRoute(app, adminDeps);
  registerAdminGalleryUploadRoute(app, adminDeps);
  registerAdminFinanceRoutes(app, { ...adminDeps, emailInvoices: options.emailInvoices });
  registerAdminWorkerPhotoRoute(app, adminDeps);
  registerAdminWorkerHourBookRoute(app, adminDeps);
  registerAdminWorkerDocumentsRoutes(app, { ...adminDeps, mailer: options.mailer });
}

async function buildTrpcContext(params: {
  req: Request;
  resHeaders: Headers | undefined;
  mode: TrpcAppMode;
  runtime: ResolvedAppRuntime;
  options: CreateAppOptions;
}): Promise<TrpcContext> {
  const { req, resHeaders, mode, runtime, options } = params;
  const session =
    mode === "customer" && options.auth
      ? await options.auth.api.getSession({ headers: req.headers })
      : null;
  const effectiveDesktopMode =
    mode === "desktop" && req.headers.get("x-inout-app")?.trim().toLowerCase() === "worker"
      ? "worker"
      : mode;
  const desktopSession =
    effectiveDesktopMode === "customer"
      ? null
      : resolveDesktopSessionFromRequest(
          req.headers,
          runtime.desktopSessionTokens,
          effectiveDesktopMode,
        );

  return {
    headers: req.headers,
    resHeaders,
    requestUrl: req.url,
    session,
    desktopSession,
    authProviders: runtime.authProviders,
    db: options.db ?? null,
    mailer: options.mailer,
    invoiceRequestMailer: options.invoiceRequestMailer,
    sabadell: options.sabadell,
    newsletterTokens: runtime.newsletterTokens,
    orderReceiptTokens: runtime.orderReceiptTokens,
    billTokens: runtime.billTokens,
    desktopSessionTokens: runtime.desktopSessionTokens,
    authSecret: options.authSecret,
    webmasterEmail: options.webmasterEmail,
    isProduction: runtime.isProduction,
    webOrigin: runtime.webOrigin,
    apiOrigin: options.apiOrigin,
    emailInvoices: options.emailInvoices,
    brevo: options.brevo,
    newsletterDailyLimit: options.newsletterDailyLimit,
    ftpBackup: options.ftpBackup,
    logger: runtime.logger,
    requestId: randomUUID(),
  };
}

function registerTrpcRoutes(
  app: Hono,
  runtime: ResolvedAppRuntime,
  options: CreateAppOptions,
): void {
  const createModeContext =
    (mode: TrpcAppMode) =>
    ({ req, resHeaders }: { req: Request; resHeaders?: Headers }) =>
      buildTrpcContext({ req, resHeaders, mode, runtime, options });

  app.all("/trpc/*", (c) =>
    fetchRequestHandler({
      endpoint: "/trpc",
      req: c.req.raw,
      router: appRouter,
      createContext: createModeContext("customer"),
    }),
  );
  app.all("/trpc-desktop/*", (c) =>
    fetchRequestHandler({
      endpoint: "/trpc-desktop",
      req: c.req.raw,
      router: desktopRouter,
      createContext: createModeContext("desktop"),
    }),
  );
  app.all("/trpc-admin/*", (c) =>
    fetchRequestHandler({
      endpoint: "/trpc-admin",
      req: c.req.raw,
      router: adminRouter,
      createContext: createModeContext("admin"),
    }),
  );
  app.all("/trpc-worker/*", (c) =>
    fetchRequestHandler({
      endpoint: "/trpc-worker",
      req: c.req.raw,
      router: workerRouter,
      createContext: createModeContext("worker"),
    }),
  );
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono();
  const runtime = resolveAppRuntime(options);

  registerCoreMiddlewareAndSystemRoutes(app, runtime, options);
  registerPublicHttpRoutes(app, runtime, options);
  registerAdminHttpRoutes(app, runtime, options);
  registerTrpcRoutes(app, runtime, options);

  return app;
}
