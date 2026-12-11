import { adminHourBookInputSchema, type getPinoLogger } from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db } from "mongodb";
import type { DesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import { createWorkerHourBookPdf } from "../pdf/createWorkerHourBookPdf.js";
import { getAdminHourBook } from "../repositories/adminHr.js";
import { resolveActiveDesktopSessionUser } from "../repositories/desktopAuth.js";

export interface RegisterAdminWorkerHourBookRouteOptions {
  db?: Db;
  desktopSessionTokens: DesktopSessionTokenService;
  webmasterEmail?: string;
  logger: ReturnType<typeof getPinoLogger>;
}

function extractBearerToken(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

/**
 * Registers `GET /api/admin/worker-hour-book` returning a real printable PDF
 * ("Libro de Firmas") for the requested date span and optional center/worker filters.
 */
export function registerAdminWorkerHourBookRoute(
  app: Hono,
  options: RegisterAdminWorkerHourBookRouteOptions,
): void {
  app.get("/api/admin/worker-hour-book", async (c) => {
    if (!options.db) {
      return c.json({ error: "Database connection unavailable" }, 503);
    }

    const bearer = extractBearerToken(c.req.raw.headers);
    const desktopSession = bearer ? options.desktopSessionTokens.verifyToken(bearer) : null;
    if (!desktopSession || desktopSession.kind !== "admin") {
      return c.json({ error: "Admin authentication required" }, 401);
    }

    const activeUser = await resolveActiveDesktopSessionUser(options.db, desktopSession, {
      webmasterEmail: options.webmasterEmail,
    });
    if (!activeUser || activeUser.kind !== "admin") {
      return c.json({ error: "Admin session expired or invalid" }, 401);
    }

    const fromDate = c.req.query("from") ?? "";
    const toDate = c.req.query("to") ?? "";
    const rawCenter = c.req.query("centerIndex");
    const rawWorker = c.req.query("workerIndex");

    const parsedInput = adminHourBookInputSchema.safeParse({
      fromDate,
      toDate,
      ...(rawCenter !== undefined && rawCenter !== "" ? { centerIndex: Number(rawCenter) } : {}),
      ...(rawWorker !== undefined && rawWorker !== "" ? { workerIndex: Number(rawWorker) } : {}),
    });

    if (!parsedInput.success) {
      return c.json(
        {
          error: parsedInput.error.issues[0]?.message ?? "Parámetros inválidos",
        },
        400,
      );
    }

    try {
      const hourBook = await getAdminHourBook(options.db, parsedInput.data);
      const pdfBuffer = await createWorkerHourBookPdf(hourBook);
      const filename = `libro-firmas-${parsedInput.data.fromDate}-${parsedInput.data.toDate}.pdf`;

      return new Response(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      options.logger.error({ err: error }, "Failed to generate worker hour book PDF");
      return c.json({ error: "No se pudo generar el PDF del Libro de Firmas" }, 500);
    }
  });
}
