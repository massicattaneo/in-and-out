/** Strips all trailing occurrences of a single character in O(n) without regex backtracking. */
export function stripTrailingChar(value: string, char: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === char) {
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

/** Strips all trailing forward slashes (`/`). */
export function stripTrailingSlashes(value: string): string {
  return stripTrailingChar(value, "/");
}

/** Canonical public storefront origin for In&Out Belleza links. */
export const CANONICAL_PUBLIC_WEB_ORIGIN = "https://www.inandoutbelleza.es";

/** Canonicalizes apex `inandoutbelleza.es` origins to `https://www.inandoutbelleza.es` while keeping other origins unchanged. */
export function canonicalizePublicWebOrigin(origin: string): string {
  const trimmed = stripTrailingSlashes(origin.trim());
  if (!trimmed) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.toLowerCase() === "inandoutbelleza.es") {
      parsed.protocol = "https:";
      parsed.hostname = "www.inandoutbelleza.es";
      return parsed.origin;
    }
  } catch {
    // Keep non-URL strings unchanged.
  }
  return trimmed;
}

/** Strips leading and trailing occurrences of a single character in O(n). */
export function trimChar(value: string, char: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value[start] === char) {
    start += 1;
  }
  while (end > start && value[end - 1] === char) {
    end -= 1;
  }
  return start === 0 && end === value.length ? value : value.slice(start, end);
}

/** Strips leading and trailing forward slashes (`/`). */
export function trimSlashes(value: string): string {
  return trimChar(value, "/");
}

/** Strips leading and trailing characters contained in `chars` in O(n). */
export function trimChars(value: string, chars: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && chars.includes(value[start]!)) {
    start += 1;
  }
  while (end > start && chars.includes(value[end - 1]!)) {
    end -= 1;
  }
  return start === 0 && end === value.length ? value : value.slice(start, end);
}

/** Basic linear-time email format check (no whitespace, single `@`, dotted domain). */
export function isBasicEmail(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 5) return false;
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed.charCodeAt(i) <= 32) return false;
  }
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex !== trimmed.lastIndexOf("@")) return false;
  const domain = trimmed.slice(atIndex + 1);
  const dotIndex = domain.indexOf(".");
  return dotIndex > 0 && dotIndex < domain.length - 1 && !domain.endsWith(".");
}

/** Replaces `<...>` HTML tag segments in linear time without regex backtracking. */
export function stripHtmlTags(value: string, replacement = " "): string {
  let result = "";
  let cursor = 0;
  while (cursor < value.length) {
    const open = value.indexOf("<", cursor);
    if (open === -1) {
      result += value.slice(cursor);
      break;
    }
    const close = value.indexOf(">", open + 1);
    if (close === -1) {
      result += value.slice(cursor);
      break;
    }
    result += value.slice(cursor, open) + replacement;
    cursor = close + 1;
  }
  return result;
}

/** Inserts `separator` every 3 digits from the right in linear time. */
export function formatThousands(digits: string, separator: string): string {
  const negative = digits.startsWith("-");
  const body = negative ? digits.slice(1) : digits;
  if (body.length <= 3) return digits;
  const parts: string[] = [];
  for (let i = body.length; i > 0; i -= 3) {
    parts.push(body.slice(Math.max(0, i - 3), i));
  }
  parts.reverse();
  return (negative ? "-" : "") + parts.join(separator);
}
