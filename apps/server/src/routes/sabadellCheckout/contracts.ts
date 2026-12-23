import { stripTrailingSlashes, type getPinoLogger } from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import type { AuthInstance } from "../../auth/auth.js";
import type { AuthMailer } from "../../auth/mailer.js";
import type { SabadellClient } from "../../payments/sabadell.js";
import type { OrderReceiptTokenService } from "../../pdf/orderReceiptToken.js";
import { resolveAuthenticatedCustomer } from "../../repositories/customerAccount.js";

export type CheckoutLocale = "es" | "en";
export type SabadellLogger = ReturnType<typeof getPinoLogger>;

export interface RegisterSabadellCheckoutRoutesOptions {
  db?: Db;
  auth?: AuthInstance;
  mailer?: AuthMailer;
  sabadell?: SabadellClient;
  orderReceiptTokens?: OrderReceiptTokenService;
  webOrigin: string;
  apiOrigin?: string;
  corsOrigins: string[];
  logger: SabadellLogger;
}

export function getCheckoutPath(locale: CheckoutLocale): string {
  return locale === "en" ? "/en/checkout" : "/es/cesta";
}

export function buildCheckoutRedirectUrl(
  webOrigin: string,
  locale: CheckoutLocale,
  queryParams: Record<string, string>,
): string {
  const base = stripTrailingSlashes(webOrigin);
  const search = new URLSearchParams(queryParams);
  return `${base}${getCheckoutPath(locale)}?${search.toString()}`;
}

export function normalizeOrigin(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

export function isAllowedFormOrigin(
  headers: Headers,
  requestUrl: string,
  webOrigin: string,
  corsOrigins: readonly string[],
): boolean {
  const originHeader = headers.get("origin");
  const refererHeader = headers.get("referer");
  const candidate =
    normalizeOrigin(originHeader ?? undefined) ?? normalizeOrigin(refererHeader ?? undefined);
  if (!candidate) {
    // Allow requests without Origin/Referer (e.g. non-browser integration tests),
    // while enforcing strict origin matching whenever a browser sends either header.
    return true;
  }

  const allowed = new Set<string>();
  const reqOrigin = normalizeOrigin(requestUrl);
  if (reqOrigin) allowed.add(reqOrigin);
  const webNorm = normalizeOrigin(webOrigin);
  if (webNorm) allowed.add(webNorm);
  for (const origin of corsOrigins) {
    const norm = normalizeOrigin(origin);
    if (norm) allowed.add(norm);
  }
  return allowed.has(candidate);
}

export async function resolveSessionCustomer(
  auth: AuthInstance | undefined,
  db: Db | undefined,
  headers: Headers,
) {
  if (!auth || !db) return null;
  const session = await auth.api.getSession({ headers });
  if (!session?.user) return null;
  return resolveAuthenticatedCustomer(db, session.user);
}

export type ResolvedSessionCustomer = Awaited<ReturnType<typeof resolveSessionCustomer>>;

export function buildOrderIdFilter(orderId: string): { _id: ObjectId } {
  return ObjectId.isValid(orderId)
    ? { _id: new ObjectId(orderId) }
    : { _id: orderId as unknown as ObjectId };
}
