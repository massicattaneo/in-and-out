import { createHmac, randomBytes } from "node:crypto";
import { constantTimeEqualUtf8 } from "../security/constantTime.js";

export interface OrderReceiptTokenService {
  signToken: (subjectId: string) => string;
  verifyToken: (subjectId: string, token: string) => boolean;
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
      return constantTimeEqualUtf8(signToken(cleanId), cleanToken);
    },
  };
}
