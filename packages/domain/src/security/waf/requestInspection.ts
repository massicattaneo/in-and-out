import {
  DEFAULT_WAF_CONFIG,
  type WafBucket,
  type WafConfig,
  type WafInspectionInput,
  type WafVerdict,
} from "./config.js";

const ALLOWED_HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

const SCANNER_USER_AGENT_PATTERNS: readonly RegExp[] = [
  /\bsqlmap\b/i,
  /\bnikto\b/i,
  /\bnuclei\b/i,
  /\bmasscan\b/i,
  /\bzgrab\b/i,
  /\bgobuster\b/i,
  /\bdirbuster\b/i,
  /\bacunetix\b/i,
  /\bnessus\b/i,
  /\bwpscan\b/i,
];

const MALICIOUS_PATH_PATTERNS: readonly RegExp[] = [
  /(^|\/)\.(env|git|svn|hg|htaccess|htpasswd|ds_store)(\/|$|\.)/i,
  /\.(php|asp|aspx|jsp|cgi|pl|sh|bak|sql|swp)$/i,
  /\/(wp-admin|wp-login|wp-content|xmlrpc\.php|phpmyadmin|adminer|cgi-bin)(\/|$)/i,
  /(\.\.\/|\.\.\\|%2e%2e%2f|%2e%2e\/|\.\.%2f|%2e%2e%5c)/i,
  /\/etc\/(passwd|shadow)|\/proc\/self/i,
];

const SUSPICIOUS_QUERY_PATTERNS: readonly RegExp[] = [
  /\0|%00/i,
  /<\s*(script|iframe|object|embed|svg)\b|(javascript|vbscript)\s*:|data\s*:\s*text\/html|\bon[a-z]{2,20}\s*=/i,
  /\bunion\s+(all\s+)?select\b|\b(sleep|benchmark)\s*\(/i,
  /\[(\$where|\$ne|\$gt|\$gte|\$lt|\$lte|\$regex|\$expr|\$function|\$in|\$nin)\]/i,
  /(^|[&?])(\$where|\$expr|\$function)=/i,
];

const PROTOTYPE_POLLUTION_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const PDF_BUCKET_PREFIXES: readonly string[] = [
  "/api/gift-pdf",
  "/api/order-pdf",
  "/api/pdf/",
  "/api/bills/cash/",
  "/api/careers/apply",
  "/api/admin/finance/bills-pdf",
  "/api/admin/finance/annual-report-pdf",
  "/api/admin/worker-hour-book",
];

const STATIC_BUCKET_PREFIXES: readonly string[] = [
  "/assets/",
  "/public-fonts/",
  "/icons/",
  "/google/drive/",
  "/uploads/",
  "/wp-uploads/",
];

type WafInspectionLimits = Pick<
  WafConfig,
  "maxUrlLength" | "maxQueryParams" | "maxJsonDepth" | "maxBodyBytes"
>;

interface PayloadViolation {
  ruleId: string;
  reason: string;
}

function inspectPayloadKey(key: string): PayloadViolation | null {
  if (PROTOTYPE_POLLUTION_KEYS.has(key)) {
    return { ruleId: "prototype-pollution", reason: `Forbidden payload key: ${key}` };
  }
  if (key.startsWith("$")) {
    return { ruleId: "nosql-injection", reason: `Forbidden operator key: ${key}` };
  }
  return null;
}

function inspectRecordPayload(
  record: Record<string, unknown>,
  maxDepth: number,
  nextDepth: number,
): PayloadViolation | null {
  for (const key of Object.keys(record)) {
    const keyViolation = inspectPayloadKey(key);
    if (keyViolation) return keyViolation;
    const valueViolation = inspectObjectPayload(record[key], maxDepth, nextDepth);
    if (valueViolation) return valueViolation;
  }
  return null;
}

/** Checks parsed JSON/object values for NoSQL `$`-operator injection, prototype pollution, or excessive nesting. */
export function inspectObjectPayload(
  value: unknown,
  maxDepth = DEFAULT_WAF_CONFIG.maxJsonDepth,
  depth = 0,
): { ruleId: string; reason: string } | null {
  if (depth > maxDepth) {
    return { ruleId: "payload-depth", reason: "Payload nesting depth exceeded" };
  }
  if (value === null || typeof value !== "object") {
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = inspectObjectPayload(item, maxDepth, depth + 1);
      if (hit) return hit;
    }
    return null;
  }

  return inspectRecordPayload(value as Record<string, unknown>, maxDepth, depth + 1);
}

function decodeSecondPass(decodedOnce: string): string {
  if (!decodedOnce.includes("%")) return decodedOnce;
  try {
    return decodeURIComponent(decodedOnce);
  } catch {
    return decodedOnce;
  }
}

function decodeUriComponentTwice(raw: string): string | null {
  try {
    return decodeSecondPass(decodeURIComponent(raw));
  } catch {
    return null;
  }
}

function matchesAnyPattern(patterns: readonly RegExp[], candidates: readonly string[]): boolean {
  return patterns.some((pattern) => candidates.some((candidate) => pattern.test(candidate)));
}

function validateHttpMethod(rawMethod: string): WafVerdict | null {
  const method = rawMethod.toUpperCase();
  if (ALLOWED_HTTP_METHODS.has(method)) return null;
  return {
    blocked: true,
    status: 405,
    ruleId: "http-method",
    reason: `HTTP method ${method} is not allowed`,
  };
}

function validateContentLength(
  input: WafInspectionInput,
  defaultMaxBodyBytes: number,
): WafVerdict | null {
  const effectiveMaxBodyBytes = input.maxBodyBytesOverride ?? defaultMaxBodyBytes;
  if (input.contentLength === undefined || input.contentLength <= effectiveMaxBodyBytes) {
    return null;
  }
  return {
    blocked: true,
    status: 413,
    ruleId: "payload-too-large",
    reason: "Request payload exceeds maximum allowed size",
  };
}

function validateUriBounds(
  path: string,
  query: string,
  config: Pick<WafConfig, "maxUrlLength" | "maxQueryParams">,
): WafVerdict | null {
  const fullLength = path.length + (query ? query.length + 1 : 0);
  if (fullLength > config.maxUrlLength) {
    return {
      blocked: true,
      status: 414,
      ruleId: "uri-too-long",
      reason: "Request URI exceeds maximum allowed length",
    };
  }
  if (!query) return null;

  const paramCount = query.replace(/^\?/, "").split("&").filter(Boolean).length;
  if (paramCount > config.maxQueryParams) {
    return {
      blocked: true,
      status: 400,
      ruleId: "query-complexity",
      reason: "Too many query parameters",
    };
  }
  return null;
}

function inspectPathAndQuery(path: string, query: string): WafVerdict | null {
  const decodedPath = decodeUriComponentTwice(path);
  if (decodedPath === null) {
    return {
      blocked: true,
      status: 400,
      ruleId: "malformed-uri",
      reason: "Malformed URI encoding in path",
    };
  }

  const decodedQuery = query ? decodeUriComponentTwice(query.replace(/\+/g, " ")) : "";
  if (decodedQuery === null) {
    return {
      blocked: true,
      status: 400,
      ruleId: "malformed-uri",
      reason: "Malformed URI encoding in query",
    };
  }

  if (matchesAnyPattern(MALICIOUS_PATH_PATTERNS, [path, decodedPath])) {
    return {
      blocked: true,
      status: 403,
      ruleId: "path-probe",
      reason: "Blocked suspicious path probe",
    };
  }

  if (query && matchesAnyPattern(SUSPICIOUS_QUERY_PATTERNS, [query, decodedQuery])) {
    return {
      blocked: true,
      status: 403,
      ruleId: "query-injection",
      reason: "Blocked suspicious query pattern",
    };
  }

  return null;
}

function inspectUserAgent(userAgent: string | undefined): WafVerdict | null {
  if (!userAgent) return null;
  if (!matchesAnyPattern(SCANNER_USER_AGENT_PATTERNS, [userAgent])) return null;
  return {
    blocked: true,
    status: 403,
    ruleId: "scanner-ua",
    reason: "Blocked automated vulnerability scanner",
  };
}

function inspectRequestBody(body: unknown, maxJsonDepth: number): WafVerdict | null {
  if (body === undefined) return null;
  const bodyHit = inspectObjectPayload(body, maxJsonDepth);
  if (!bodyHit) return null;
  return {
    blocked: true,
    status: 403,
    ruleId: bodyHit.ruleId,
    reason: bodyHit.reason,
  };
}

/** Validates request method, URL, path, query string, User-Agent, and payload structure against WAF signatures. */
export function inspectWafRequest(
  input: WafInspectionInput,
  config: WafInspectionLimits = DEFAULT_WAF_CONFIG,
): WafVerdict {
  const query = input.queryString ?? "";
  return (
    validateHttpMethod(input.method) ??
    validateContentLength(input, config.maxBodyBytes) ??
    validateUriBounds(input.path, query, config) ??
    inspectPathAndQuery(input.path, query) ??
    inspectUserAgent(input.userAgent) ??
    inspectRequestBody(input.body, config.maxJsonDepth) ?? { blocked: false, status: 200 }
  );
}

function hasAnyPrefix(path: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => path.startsWith(prefix));
}

/** Resolves which rate-limit bucket applies to an incoming request path. */
export function resolveWafBucket(path: string): WafBucket {
  if (path.startsWith("/api/auth")) return "auth";
  if (path === "/api/sabadell/notify") return "api";
  if (path.startsWith("/api/sabadell")) return "checkout";
  if (hasAnyPrefix(path, PDF_BUCKET_PREFIXES)) return "pdf";
  if (path.startsWith("/trpc")) return "trpc";
  if (path.startsWith("/api/")) return "api";
  if (hasAnyPrefix(path, STATIC_BUCKET_PREFIXES)) return "static";
  return "web";
}
