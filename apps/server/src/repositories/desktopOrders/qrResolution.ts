import {
  desktopResolveQrResponseSchema,
  type ApiError,
  type DesktopResolveQrInput,
  type DesktopResolveQrResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { asIdString, buildMongoIdFilter, isRecord } from "./orderDocument.js";

const GIFT_QR_PATH_REGEX =
  /(?:^|\/)(?:(?:es|en|center)\/)?(?:mi-tarjeta-regalo|my-gift-card|regalos)\/([^/?#]+)/i;

function extractGiftQrPathname(trimmed: string): string | null {
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.pathname : null;
    } catch {
      return null;
    }
  }
  if (trimmed.startsWith("/")) {
    return trimmed.split(/[?#]/, 1)[0] ?? trimmed;
  }
  return null;
}

function decodeGiftIdSegment(rawGiftId: string): string | null {
  try {
    const decoded = decodeURIComponent(rawGiftId).trim();
    return decoded || null;
  } catch {
    return rawGiftId.trim() || null;
  }
}

/**
 * Extracts a gift ID from a full HTTP(S) gift URL or relative gift path
 * (e.g. `/es/mi-tarjeta-regalo/:giftId`, `/en/my-gift-card/:giftId`, `/regalos/:giftId`).
 */
export function extractGiftIdFromQrCode(rawCode: string): string | null {
  const trimmed = rawCode.trim();
  if (!trimmed) return null;

  const pathname = extractGiftQrPathname(trimmed);
  if (!pathname) return null;

  const rawGiftId = pathname.match(GIFT_QR_PATH_REGEX)?.[1];
  if (!rawGiftId) return null;

  return decodeGiftIdSegment(rawGiftId);
}

async function resolveQrCodeRecord(db: Db, code: string): Promise<DesktopResolveQrResponse> {
  const giftIdFromUrl = extractGiftIdFromQrCode(code);
  if (giftIdFromUrl) {
    return desktopResolveQrResponseSchema.parse({
      kind: "gift",
      giftId: giftIdFromUrl,
    });
  }

  const orderDoc = await db
    .collection("orders")
    .findOne(buildMongoIdFilter(code), { projection: { _id: 1, userId: 1 } });
  const orderUserId = isRecord(orderDoc) ? asIdString(orderDoc.userId).trim() : "";
  if (orderUserId) {
    return desktopResolveQrResponseSchema.parse({
      kind: "client",
      clientId: orderUserId,
    });
  }

  const userDoc = await db
    .collection("users")
    .findOne(buildMongoIdFilter(code), { projection: { _id: 1 } });
  const clientId = isRecord(userDoc) ? asIdString(userDoc._id).trim() : "";
  if (clientId) {
    return desktopResolveQrResponseSchema.parse({
      kind: "client",
      clientId,
    });
  }

  const giftOrderDoc = await db
    .collection("orders")
    .findOne({ "gifts.id": code }, { projection: { _id: 1 } });
  if (giftOrderDoc) {
    return desktopResolveQrResponseSchema.parse({
      kind: "gift",
      giftId: code,
    });
  }

  return desktopResolveQrResponseSchema.parse({ kind: "not_found" });
}

/**
 * Resolves a scanned or pasted QR code to a gift record or client record.
 * Order of resolution:
 * 1. HTTP(S) URL or path containing a gift route -> `{ kind: "gift", giftId }`
 * 2. Matching `orders._id` with a `userId` -> `{ kind: "client", clientId }`
 * 3. Matching `users._id` -> `{ kind: "client", clientId }`
 * 4. Matching `orders.gifts.id` -> `{ kind: "gift", giftId }`
 * 5. Otherwise -> `{ kind: "not_found" }`
 */
export function resolveDesktopQrCode(
  db: Db,
  input: DesktopResolveQrInput,
): ResultAsync<DesktopResolveQrResponse, ApiError> {
  return fromMongoPromise(
    (async (): Promise<DesktopResolveQrResponse> => {
      const code = input.code.trim();
      if (!code) {
        return desktopResolveQrResponseSchema.parse({ kind: "not_found" });
      }
      return resolveQrCodeRecord(db, code);
    })(),
    "Failed to resolve QR code",
  );
}
