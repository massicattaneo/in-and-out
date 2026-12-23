import type { WafTrustProxyMode } from "./config.js";

/** Normalizes an IPv4/IPv6 client address (stripping IPv4-mapped IPv6 prefix). */
export function normalizeIp(rawIp: string): string {
  const trimmed = rawIp.trim();
  if (!trimmed) return "unknown";
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  return trimmed;
}

function readHeaderValue(
  headers: Headers | Readonly<Record<string, string | undefined>>,
  name: string,
): string | undefined {
  if (headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  const lower = name.toLowerCase();
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return val;
  }
  return undefined;
}

function extractRightmostForwardedIp(forwardedFor: string): string | undefined {
  const hops = forwardedFor
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  // In single-proxy deployments (e.g. EvenNode / Nginx), the proxy appends the real client IP at the end;
  // reading the rightmost hop prevents clients from spoofing the leftmost entry.
  return hops[hops.length - 1];
}

/** Resolves the client IP address from reverse-proxy headers according to the configured trust mode. */
export function extractClientIp(
  headers: Headers | Readonly<Record<string, string | undefined>>,
  fallbackIp = "unknown",
  trustProxy: WafTrustProxyMode = "single-proxy",
): string {
  if (trustProxy === "none") {
    return normalizeIp(fallbackIp);
  }

  if (trustProxy === "cloudflare") {
    const cfIp = readHeaderValue(headers, "cf-connecting-ip");
    if (cfIp?.trim()) return normalizeIp(cfIp);
  }

  const realIp = readHeaderValue(headers, "x-real-ip");
  if (realIp?.trim()) return normalizeIp(realIp);

  const forwardedFor = readHeaderValue(headers, "x-forwarded-for");
  if (forwardedFor?.trim()) {
    const selected = extractRightmostForwardedIp(forwardedFor);
    if (selected) return normalizeIp(selected);
  }

  return normalizeIp(fallbackIp);
}
