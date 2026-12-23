import { timingSafeEqual } from "node:crypto";

/**
 * Constant-time UTF-8 string comparison using `crypto.timingSafeEqual`.
 * Safely checks byte lengths before comparing to avoid `RangeError`.
 */
export function constantTimeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Constant-time hexadecimal digest comparison using `crypto.timingSafeEqual`.
 * Validates even-length valid hex strings before comparing.
 */
export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0 || a.length % 2 !== 0) return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
