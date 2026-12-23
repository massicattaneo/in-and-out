import { stripHtmlTags } from "@in-and-out/domain";

const SAFE_HTML_TAGS = new Set([
  "p",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "a",
  "h1",
  "h2",
  "h3",
  "h4",
  "div",
  "span",
  "blockquote",
  "hr",
]);

const VOID_SAFE_TAGS = new Set(["br", "hr"]);

const STRIP_WITH_CONTENT_RE =
  /<(script|style|iframe|object|embed|svg|form|noscript|template|head|title)[^>]*>[\s\S]*?<\/\1>/gi;

const STRIP_SINGLE_DANGEROUS_RE =
  /<\/?(script|style|iframe|object|embed|svg|form|input|button|textarea|select|option|meta|link|base|noscript|template|head|title)\b[^>]*>/gi;

export function escapeClientEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

function extractSafeHref(rawAttrs: string): string | null {
  const match = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(rawAttrs);
  const candidate = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
  if (!candidate) return null;
  const decoded = candidate
    .replace(/&amp;/gi, "&")
    .replace(/&#x2f;/gi, "/")
    .replace(/&#47;/gi, "/");
  return isSafeUrl(decoded) ? decoded : null;
}

function sanitizeAnchorTag(rawAttrs: string): string {
  const safeHref = extractSafeHref(rawAttrs);
  return safeHref
    ? `<a href="${escapeClientEmailHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="color:#36671b;text-decoration:underline;">`
    : "<a>";
}

function renderSanitizedTag(slash: string, tag: string, attrs: string): string {
  if (!SAFE_HTML_TAGS.has(tag)) return "";
  if (slash) return VOID_SAFE_TAGS.has(tag) ? "" : `</${tag}>`;
  if (VOID_SAFE_TAGS.has(tag)) return `<${tag} />`;
  if (tag === "a") return sanitizeAnchorTag(attrs);
  return `<${tag}>`;
}

function sanitizeAllowedHtmlTags(html: string): string {
  let result = "";
  let cursor = 0;

  while (cursor < html.length) {
    const open = html.indexOf("<", cursor);
    if (open === -1) {
      result += html.slice(cursor);
      break;
    }
    const close = html.indexOf(">", open + 1);
    if (close === -1) {
      result += html.slice(cursor);
      break;
    }
    result += html.slice(cursor, open);
    const inner = html.slice(open + 1, close);
    const tagMatch = /^(\/?)([a-z][a-z0-9]*)/i.exec(inner);
    if (!tagMatch) {
      result += "<";
      cursor = open + 1;
      continue;
    }
    const slash = tagMatch[1] ?? "";
    const tag = (tagMatch[2] ?? "").toLowerCase();
    const attrs = inner.slice(tagMatch[0].length);
    result += renderSanitizedTag(slash, tag, attrs);
    cursor = close + 1;
  }

  return result;
}

function formatPlainTextAsHtml(trimmed: string): string {
  const paragraphs = trimmed.split(/\r?\n\s*\r?\n/).map((para) => {
    const lines = para
      .split(/\r?\n/)
      .map((line) => escapeClientEmailHtml(line))
      .join("<br />");
    return `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#222222;">${lines}</p>`;
  });
  return paragraphs.join("\n");
}

/**
 * Sanitizes user-supplied HTML or plain text for `customEmail` templates:
 * removes dangerous elements, event handlers, and non-HTTP(S)/mailto links while
 * preserving basic formatting tags. Plain text inputs have entities escaped and line breaks preserved.
 */
export function sanitizeCustomEmailHtml(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const hasHtmlTags = /<[a-z!/][^>]*>/i.test(trimmed);
  if (!hasHtmlTags) {
    return formatPlainTextAsHtml(trimmed);
  }

  let cleaned = trimmed
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(STRIP_WITH_CONTENT_RE, "")
    .replace(STRIP_SINGLE_DANGEROUS_RE, "");

  cleaned = sanitizeAllowedHtmlTags(cleaned);

  return cleaned.trim();
}

export function htmlToPlainText(html: string): string {
  const withNewlines = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-4]|blockquote)>/gi, "\n");
  return stripHtmlTags(withNewlines, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
