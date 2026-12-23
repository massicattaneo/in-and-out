import type { getPinoLogger } from "@in-and-out/domain";
import type { Context } from "hono";
import type { Db } from "mongodb";
import { resolveDesktopSessionFromRequest } from "../../auth/desktopSessionCookie.js";
import type { DesktopSessionTokenService } from "../../auth/desktopSessionToken.js";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import { resolveActiveDesktopSessionUser } from "../../repositories/desktopAuth.js";

export interface RegisterAdminFinanceRoutesOptions {
  db?: Db;
  desktopSessionTokens: DesktopSessionTokenService;
  webmasterEmail?: string;
  emailInvoices?: EmailInvoicesEnvConfig;
  logger: ReturnType<typeof getPinoLogger>;
}

export async function requireAdminSession(
  c: Context,
  options: RegisterAdminFinanceRoutesOptions,
): Promise<{ db: Db } | Response> {
  if (!options.db) {
    return c.json({ error: "Database connection unavailable" }, 503);
  }

  const desktopSession = resolveDesktopSessionFromRequest(
    c.req.raw.headers,
    options.desktopSessionTokens,
    "admin",
  );
  if (!desktopSession || desktopSession.kind !== "admin") {
    return c.json({ error: "Admin authentication required" }, 401);
  }

  const activeUser = await resolveActiveDesktopSessionUser(options.db, desktopSession, {
    webmasterEmail: options.webmasterEmail,
  });
  if (!activeUser || activeUser.kind !== "admin") {
    return c.json({ error: "Admin session expired or invalid" }, 401);
  }

  return { db: options.db };
}

export async function readJsonRequestBody(
  c: Context,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, body: await c.req.json() };
  } catch {
    return { ok: false, response: c.json({ error: "Expected JSON payload" }, 400) };
  }
}

export async function readMultipartRequestForm(
  c: Context,
): Promise<{ ok: true; form: FormData } | { ok: false; response: Response }> {
  try {
    return { ok: true, form: await c.req.formData() };
  } catch {
    return { ok: false, response: c.json({ error: "Expected multipart/form-data payload" }, 400) };
  }
}

export function buildBinaryDownloadResponse(params: {
  buffer: Buffer;
  contentType: string;
  filename: string;
  disposition?: "attachment" | "inline";
}): Response {
  const disposition = params.disposition ?? "attachment";
  const safeFilename = params.filename.replace(/"/g, "");
  return new Response(new Uint8Array(params.buffer), {
    status: 200,
    headers: {
      "Content-Type": params.contentType,
      "Content-Disposition": `${disposition}; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
    },
  });
}
