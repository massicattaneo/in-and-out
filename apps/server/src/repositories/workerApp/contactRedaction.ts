import { trimChars } from "@in-and-out/domain";

const URL_PATTERN =
  /(?:https?:\/\/|www\.)\S+|\b(?:instagram\.com|facebook\.com|wa\.me|tiktok\.com)\/\S*/gi;
const SOCIAL_HANDLE_PATTERN = /(^|\s)@[a-zA-Z0-9._]{2,}/g;
const PHONE_CANDIDATE_PATTERN = /(?:\+|00)?\d[\d\s().-]{5,}\d/g;
const CONTACT_PREFIX_PATTERN =
  /\b(?:tel(?:éfono|efono)?|tlf|tfno|m[óo]vil|whatsapp|e-?mail|correo|ig|insta(?:gram)?)\s*[:.]?\s*(?=$|[,;|\-–—\s])/gi;

function isEmailLocalChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === "." ||
    ch === "_" ||
    ch === "%" ||
    ch === "+" ||
    ch === "-"
  );
}

function isEmailDomainChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === "." ||
    ch === "-"
  );
}

function isAsciiLetter(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function scanEmailLocalStart(input: string, minIndex: number, atIndex: number): number {
  let left = atIndex;
  while (left > minIndex && isEmailLocalChar(input[left - 1]!)) {
    left -= 1;
  }
  return left;
}

function scanEmailDomainBound(input: string, atIndex: number): number {
  let right = atIndex + 1;
  while (right < input.length && isEmailDomainChar(input[right]!)) {
    right += 1;
  }
  return right;
}

function scanTldEnd(domain: string, dotIndex: number): number {
  let tldEnd = dotIndex + 1;
  while (tldEnd < domain.length && isAsciiLetter(domain[tldEnd]!)) {
    tldEnd += 1;
  }
  return tldEnd;
}

function findEmailDomainEnd(input: string, atIndex: number, rightBound: number): number {
  const domain = input.slice(atIndex + 1, rightBound);
  let searchFrom = domain.length;
  while (searchFrom > 1) {
    const dot = domain.lastIndexOf(".", searchFrom - 1);
    if (dot <= 0) return -1;
    const tldEnd = scanTldEnd(domain, dot);
    if (tldEnd - (dot + 1) >= 2) {
      return atIndex + 1 + tldEnd;
    }
    searchFrom = dot;
  }
  return -1;
}

function stripEmailAddresses(input: string): string {
  let result = "";
  let cursor = 0;
  while (cursor < input.length) {
    const at = input.indexOf("@", cursor);
    if (at === -1) {
      return result + input.slice(cursor);
    }
    const left = scanEmailLocalStart(input, cursor, at);
    const right = scanEmailDomainBound(input, at);
    const matchEnd = left < at && right > at + 1 ? findEmailDomainEnd(input, at, right) : -1;
    if (matchEnd !== -1) {
      result += input.slice(cursor, left) + " ";
      cursor = matchEnd;
    } else {
      result += input.slice(cursor, at + 1);
      cursor = at + 1;
    }
  }
  return result;
}

/**
 * Strips email addresses, phone numbers, URLs, and social handles from free-text booking fields
 * (`summary`, `label`) so worker-facing responses never expose client contact details.
 */
export function stripClientContactInfo(raw: string): string {
  if (!raw) return "";
  let cleaned = stripEmailAddresses(raw)
    .replace(URL_PATTERN, " ")
    .replace(SOCIAL_HANDLE_PATTERN, "$1");
  cleaned = cleaned.replace(PHONE_CANDIDATE_PATTERN, (match) => {
    const digitCount = (match.match(/\d/g) ?? []).length;
    return digitCount >= 7 && digitCount <= 15 ? " " : match;
  });
  cleaned = cleaned.replace(CONTACT_PREFIX_PATTERN, " ");
  cleaned = trimChars(cleaned.replace(/\s+/g, " "), " -–—,:;|/").trim();
  return cleaned;
}

function extractFirstWord(text: string): string {
  return text.split(/\s+/)[0] ?? text;
}

function formatFirstWithSurnameInitial(firstWord: string, surnamePart: string): string {
  const initialChar = surnamePart.charAt(0).toUpperCase();
  return initialChar ? `${firstWord} ${initialChar}.` : firstWord;
}

/**
 * Abbreviates a client name to first name + surname initial (e.g. "Ana López García" -> "Ana L.")
 * to reduce client identification/contact risk in the worker app.
 */
export function abbreviateClientName(firstName: string, surname?: string): string {
  const cleanFirst = stripClientContactInfo(firstName);
  const cleanSurname = surname ? stripClientContactInfo(surname) : "";

  if (cleanFirst && cleanSurname) {
    return formatFirstWithSurnameInitial(
      extractFirstWord(cleanFirst),
      extractFirstWord(cleanSurname),
    );
  }

  const combined = cleanFirst || cleanSurname;
  if (!combined) return "";
  const words = combined.split(/\s+/).filter(Boolean);
  const primary = words[0];
  if (!primary) return "";
  const secondary = words[1];
  return secondary ? formatFirstWithSurnameInitial(primary, secondary) : primary;
}
