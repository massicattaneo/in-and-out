import type { BbvaEntryType } from "@in-and-out/domain";

const SPANISH_NAME_STOPWORDS = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "el",
  "y",
  "e",
  "da",
  "do",
]);

/**
 * Known non-employee beneficiaries (e.g. commercial landlords and suppliers) that must never be
 * classified as `salary-payment` even if a similarly named record exists in `workers`.
 */
const NON_SALARY_TRANSFER_PATTERNS: readonly RegExp[] = [
  /NIEVES\s+PADILLA/i,
  /PIEDAD\s+DEL\s+RIO/i,
  /MARIA\s+DEL\s+CARMEN\s+NEBRO/i,
];

const IGNORED_WORKER_PLACEHOLDERS = new Set(["lista", "espera", "practicas"]);

const COMMON_COMPOUND_GIVEN_NAMES = new Set([
  "maria",
  "carmen",
  "ana",
  "jose",
  "patricia",
  "elena",
  "laura",
  "sofia",
]);

const NON_PERSON_TRANSFER_TOKENS = new Set([
  "sl",
  "slu",
  "sa",
  "sau",
  "cb",
  "scp",
  "comercial",
  "local",
  "alquiler",
  "mes",
  "corriente",
  "luz",
  "agua",
  "formacion",
  "reserva",
  "talleres",
  "puerta",
  "hidime",
  "belleza",
  "estetica",
  "clinica",
  "centro",
]);

function normalizeNameTokens(value: string): string[] {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !SPANISH_NAME_STOPWORDS.has(token));
}

function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  // Allow minor spelling variations on first names >= 5 chars (e.g. "michel" <-> "michele")
  if (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a))) {
    return Math.abs(a.length - b.length) <= 2;
  }
  return false;
}

function matchesSingleWorkerName(descTokens: readonly string[], fullName: string): boolean {
  const nameTokens = Array.from(new Set(normalizeNameTokens(fullName)));
  if (nameTokens.length === 0) return false;
  if (nameTokens.every((token) => IGNORED_WORKER_PLACEHOLDERS.has(token))) return false;

  // Exact single-token transfer matching a distinctive worker name (e.g. "TRANSFERENCIAS,Yulia")
  if (descTokens.length === 1 && descTokens[0]!.length >= 5) {
    return nameTokens.some((nameToken) => nameToken === descTokens[0]);
  }

  // Worker saved with first name only (e.g. "Laura" / "Maria") matching "FirstName Surname" transfers
  if (nameTokens.length === 1 && nameTokens[0]!.length >= 4) {
    return descTokens.length === 2 && tokensMatch(nameTokens[0]!, descTokens[0]!);
  }

  if (nameTokens.length < 2) return false;
  const matchedTokens = nameTokens.filter((nameToken) =>
    descTokens.some((descToken) => tokensMatch(nameToken, descToken)),
  );
  if (matchedTokens.length < 2) return false;
  return matchedTokens.some((token) => !COMMON_COMPOUND_GIVEN_NAMES.has(token));
}

/**
 * Detects whether a bank transfer description matches a known employee's full name.
 * Handles Spanish `Surname1 Surname2 Name` ordering, minor spelling variations
 * (`Michel` <-> `Michele`), single-name workers (`Laura` -> `Laura lopez`),
 * and exact single-name transfers (`TRANSFERENCIAS,Yulia`).
 */
export function matchesWorkerSalaryName(
  description: string,
  workerFullNames?: readonly string[],
): boolean {
  if (NON_SALARY_TRANSFER_PATTERNS.some((pattern) => pattern.test(description))) return false;
  if (!workerFullNames || workerFullNames.length === 0) return false;

  const beneficiary = description.replace(/^TRANSFERENCIAS?,?\s*/i, "").trim();
  const descTokens = normalizeNameTokens(beneficiary);
  if (descTokens.length === 0) return false;
  if (descTokens.some((token) => NON_PERSON_TRANSFER_TOKENS.has(token))) return false;

  return workerFullNames.some((fullName) => matchesSingleWorkerName(descTokens, fullName));
}

/**
 * Resolves the effective BBVA entry type on read so legacy `wire-payment` transfers matching
 * current or former employees automatically classify as `salary-payment` (unless overridden manually).
 */
export function resolveEffectiveBbvaType(params: {
  rawType: BbvaEntryType;
  amount: number;
  description: string;
  manualType?: boolean;
  workerFullNames?: readonly string[];
}): BbvaEntryType {
  if (params.manualType === true) return params.rawType;
  if (
    params.rawType === "wire-payment" &&
    params.amount < 0 &&
    matchesWorkerSalaryName(params.description, params.workerFullNames)
  ) {
    return "salary-payment";
  }
  return params.rawType;
}
