import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface OrderReceiptTokenService {
  signToken: (subjectId: string) => string;
  verifyToken: (subjectId: string, token: string) => boolean;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Creates a deterministic HMAC-SHA256 signer/verifier for scoping order PDF receipt and QR access
 * to a specific order or customer identifier when session cookies aren't carried (e.g. email links or Tauri).
 */
export function createOrderReceiptTokenService(secret?: string): OrderReceiptTokenService {
  const hmacSecret = secret?.trim() || randomBytes(32).toString("hex");

  const signToken = (subjectId: string): string => {
    const cleanId = subjectId.trim();
    return createHmac("sha256", hmacSecret)
      .update(`order-receipt:${cleanId}`)
      .digest("hex")
      .slice(0, 32);
  };

  return {
    signToken,
    verifyToken(subjectId: string, token: string): boolean {
      const cleanId = subjectId.trim();
      const cleanToken = token.trim();
      if (!cleanId || cleanToken.length !== 32) return false;
      return constantTimeEquals(signToken(cleanId), cleanToken);
    },
  };
}
