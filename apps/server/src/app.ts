import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Db } from "mongodb";
import type { AuthInstance } from "./auth/auth.js";
import { appRouter } from "./trpc/router.js";
import { getPinoLogger } from "@in-and-out/domain";
import { randomUUID } from "crypto";

export interface CreateAppOptions {
  auth?: AuthInstance;
  db?: Db;
  corsOrigins?: string[];
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono();
  const corsOrigins = options.corsOrigins ?? ["http://localhost:3000", "http://localhost:5173"];
  const logger = getPinoLogger({ prettier: true });
  app.use(
    "*",
    cors({
      origin: corsOrigins,
      allowHeaders: ["Content-Type", "Authorization"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    }),
  );

  app.get("/health", (c) => {
    return c.json({ ok: true, service: "in-and-out-server" });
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
          db: options.db ?? null,
          logger,
          requestId: randomUUID(),
        };
      },
    });
  });

  return app;
}
