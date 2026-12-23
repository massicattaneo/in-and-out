import { createHmac, randomBytes } from "node:crypto";
import { constantTimeEqualUtf8 } from "../security/constantTime.js";

export interface BillTokenService {
  signToken: (clientId: string, dateStr: string) => string;
  verifyToken: (clientId: string, dateStr: string, token: string) => boolean;
}

/**
 * Creates a deterministic HMAC-SHA256 signer/verifier scoping client invoice PDF access
 * to a specific `(clientId, YYYY-MM-DD)` pair for center preview iframes and emailed invoice links.
 */
export function createBillTokenService(secret?: string): BillTokenService {
  const hmacSecret = secret?.trim() || randomBytes(32).toString("hex");

  const signToken = (clientId: string, dateStr: string): string => {
    const cleanClientId = clientId.trim();
    const cleanDate = dateStr.trim();
    return createHmac("sha256", hmacSecret)
      .update(`client-bill:${cleanClientId}:${cleanDate}`)
      .digest("hex")
      .slice(0, 32);
  };

  return {
    signToken,
    verifyToken(clientId: string, dateStr: string, token: string): boolean {
      const cleanClientId = clientId.trim();
      const cleanDate = dateStr.trim();
      const cleanToken = token.trim();
      if (!cleanClientId || !cleanDate || cleanToken.length !== 32) return false;
      return constantTimeEqualUtf8(signToken(cleanClientId, cleanDate), cleanToken);
    },
  };
}
