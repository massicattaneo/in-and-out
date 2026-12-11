/**
 * Strips dangerous tags (`<script>`, `<iframe>`, `<object>`, `<embed>`, `<style>`),
 * inline event handlers (`on*=`), and `javascript:` URIs from admin rich-text HTML.
 */
export function sanitizeAdminHtml(raw: string): string {
  return raw
    .replace(/<(script|iframe|object|embed|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|iframe|object|embed|style)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}
