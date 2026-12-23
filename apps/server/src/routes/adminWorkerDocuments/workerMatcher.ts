import { trimChar, type WorkerDoc } from "@in-and-out/domain";

/** Normalizes text for accent-insensitive, case-insensitive, whitespace-collapsed matching. */
function normalizeForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@._\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildExcerpt(pageText: string): string {
  const compact = pageText.replace(/\s+/g, " ").trim();
  if (compact.length <= 140) return compact;
  return `${compact.slice(0, 140)}…`;
}

export function sanitizeFilenameSegment(value: string): string {
  const cleaned = trimChar(
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-"),
    "-",
  ).slice(0, 60);
  return cleaned || "documento";
}

function hasWorkerEmailMatch(normalizedPage: string, worker: WorkerDoc): boolean {
  const emailNorm = normalizeForMatch(worker.email ?? "");
  return Boolean(emailNorm && emailNorm.includes("@") && normalizedPage.includes(emailNorm));
}

function scoreTokenMatch(normalizedPage: string, fullNameNorm: string): number {
  const tokens = fullNameNorm.split(" ").filter((token) => token.length >= 3);
  if (tokens.length < 2) return 0;

  const matchedTokens = tokens.filter((token) => normalizedPage.includes(token));
  // Require all tokens to match (or at least 2 significant tokens if worker has 3+ names)
  const minRequired = tokens.length >= 3 ? Math.max(2, tokens.length - 1) : tokens.length;
  if (matchedTokens.length < minRequired) return 0;

  return matchedTokens.length * 20 + matchedTokens.join("").length;
}

function scoreWorkerNameMatch(normalizedPage: string, worker: WorkerDoc): number {
  const fullNameNorm = normalizeForMatch(worker.fullName);
  if (fullNameNorm.length >= 4 && normalizedPage.includes(fullNameNorm)) {
    return 100 + fullNameNorm.length;
  }
  return scoreTokenMatch(normalizedPage, fullNameNorm);
}

/**
 * Matches extracted PDF page text against active non-waiting-list workers.
 * Supports full name exact match, order-independent token match (e.g. Spanish payroll "Apellidos Nombre"),
 * and email match.
 */
export function matchWorkerForPageText(
  pageText: string,
  workers: readonly WorkerDoc[],
): WorkerDoc | null {
  const normalizedPage = normalizeForMatch(pageText);
  if (!normalizedPage) return null;

  let bestWorker: WorkerDoc | null = null;
  let bestScore = 0;

  for (const worker of workers) {
    if (hasWorkerEmailMatch(normalizedPage, worker)) {
      return worker;
    }

    const score = scoreWorkerNameMatch(normalizedPage, worker);
    if (score > bestScore) {
      bestScore = score;
      bestWorker = worker;
    }
  }

  return bestWorker;
}
