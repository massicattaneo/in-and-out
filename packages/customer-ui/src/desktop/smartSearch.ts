/**
 * Zero-dependency, SSR-safe fuzzy token search & relevance ranker for customer-ui catalogs.
 * Supports accent folding, word-order independence, stop-word skipping, prefix matching,
 * simple plural/singular matching, bounded Damerau-Levenshtein typo tolerance, and field weights.
 */

export interface WeightedSearchField {
  text: string | undefined;
  weight: number;
}

interface IndexedSearchField {
  normalized: string;
  words: string[];
  weight: number;
}

const SEARCH_STOP_WORDS = new Set([
  "de",
  "del",
  "con",
  "en",
  "y",
  "el",
  "la",
  "los",
  "las",
  "para",
  "por",
  "un",
  "una",
  "al",
  "a",
  "the",
  "and",
  "of",
  "with",
  "for",
  "to",
  "in",
]);

/** Strips diacritics, lowercases, and normalizes punctuation/whitespace into single spaces. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Splits a user query into normalized tokens, removing connector stop-words in multi-word queries. */
export function tokenizeSearchQuery(rawQuery: string): string[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [];
  const rawTokens = normalized.split(" ").filter(Boolean);
  if (rawTokens.length <= 1) return rawTokens;
  const meaningful = rawTokens.filter((token) => !SEARCH_STOP_WORDS.has(token));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

function maxFuzzyDistance(tokenLength: number): number {
  if (tokenLength < 4) return 0;
  return Math.max(1, Math.floor(tokenLength * 0.2));
}

function computeCellCost(params: {
  a: string;
  b: string;
  i: number;
  j: number;
  prevPrev: readonly number[];
  prev: readonly number[];
  curr: readonly number[];
}): number {
  const { a, b, i, j, prevPrev, prev, curr } = params;
  const subCost = a[i - 1] === b[j - 1] ? 0 : 1;
  let best = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + subCost);
  if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
    best = Math.min(best, prevPrev[j - 2]! + 1);
  }
  return best;
}

/** Optimal String Alignment (Damerau-Levenshtein) edit distance, short-circuiting above `maxDist`. */
export function damerauLevenshteinWithin(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  let prevPrev = new Array<number>(lenB + 1).fill(0);
  let prev = Array.from({ length: lenB + 1 }, (_, j) => j);

  for (let i = 1; i <= lenA; i += 1) {
    const curr = new Array<number>(lenB + 1).fill(0);
    curr[0] = i;
    let rowMin = i;

    for (let j = 1; j <= lenB; j += 1) {
      const value = computeCellCost({ a, b, i, j, prevPrev, prev, curr });
      curr[j] = value;
      if (value < rowMin) rowMin = value;
    }

    if (rowMin > maxDist) return maxDist + 1;
    prevPrev = prev;
    prev = curr;
  }

  return prev[lenB]!;
}

function scoreFuzzyWord(token: string, word: string, maxDist: number): number {
  const directDist = damerauLevenshteinWithin(token, word, maxDist);
  if (directDist <= maxDist) {
    return 0.5 / (1 + directDist);
  }
  // Allow single-edit fuzzy prefix matching for longer partial tokens (e.g. "depilca" -> "depilacion").
  if (token.length >= 5 && word.length > token.length) {
    const prefixDist = damerauLevenshteinWithin(token, word.slice(0, token.length), 1);
    if (prefixDist <= 1) {
      return 0.42 / (1 + prefixDist);
    }
  }
  return 0;
}

function scoreTokenAgainstWord(token: string, word: string): number {
  if (word === token) return 1;
  if (word.startsWith(token)) return 0.88;
  if (token.length >= 4 && token.startsWith(word) && token.length - word.length <= 2) {
    return 0.82;
  }
  if (token.length >= 3 && word.includes(token)) return 0.68;

  const maxDist = maxFuzzyDistance(token.length);
  if (maxDist <= 0) return 0;
  return scoreFuzzyWord(token, word, maxDist);
}

function scoreFieldForToken(token: string, field: IndexedSearchField): number {
  let bestWordScore = 0;
  for (const word of field.words) {
    const wordScore = scoreTokenAgainstWord(token, word);
    if (wordScore > bestWordScore) {
      bestWordScore = wordScore;
      if (bestWordScore === 1) break;
    }
  }
  return bestWordScore * field.weight;
}

function prepareIndexedFields(fields: readonly WeightedSearchField[]): IndexedSearchField[] {
  const indexed: IndexedSearchField[] = [];
  for (const field of fields) {
    if (!field.text || field.weight <= 0) continue;
    const normalized = normalizeSearchText(field.text);
    if (!normalized) continue;
    indexed.push({
      normalized,
      words: normalized.split(" ").filter(Boolean),
      weight: field.weight,
    });
  }
  return indexed;
}

function computePhraseBoost(
  normalizedQuery: string,
  fields: readonly IndexedSearchField[],
): number {
  if (!normalizedQuery) return 0;
  let boost = 0;
  for (const field of fields) {
    if (field.normalized.includes(normalizedQuery)) {
      boost = Math.max(boost, field.weight * 1.5);
    }
  }
  return boost;
}

/** Fields strictly above this weight are direct metadata (title, category, brand); <= 1 are long descriptions. */
const DIRECT_FIELD_WEIGHT_THRESHOLD = 1;

export interface SmartSearchMatch {
  score: number;
  directMatch: boolean;
}

export interface ScoreSmartSearchParams {
  query?: string;
  tokens?: readonly string[];
  fields: readonly WeightedSearchField[];
}

function evaluateTokenAcrossFields(
  token: string,
  indexed: readonly IndexedSearchField[],
): { bestScore: number; matchedDirect: boolean } {
  let bestScore = 0;
  let matchedDirect = false;
  for (const field of indexed) {
    const score = scoreFieldForToken(token, field);
    if (score > bestScore) bestScore = score;
    if (score > 0 && field.weight > DIRECT_FIELD_WEIGHT_THRESHOLD) {
      matchedDirect = true;
    }
  }
  return { bestScore, matchedDirect };
}

/**
 * Evaluates weighted fields against all query tokens, reporting both relevance score and whether
 * every token matched in direct fields (title/category/brand, weight > 1) rather than only in descriptions.
 */
export function evaluateSmartSearchFields(params: ScoreSmartSearchParams): SmartSearchMatch {
  const tokens = params.tokens ?? tokenizeSearchQuery(params.query ?? "");
  if (tokens.length === 0) return { score: 1, directMatch: true };

  const indexed = prepareIndexedFields(params.fields);
  if (indexed.length === 0) return { score: 0, directMatch: false };

  let totalScore = 0;
  let allDirect = true;
  for (const token of tokens) {
    const { bestScore, matchedDirect } = evaluateTokenAcrossFields(token, indexed);
    if (bestScore <= 0) return { score: 0, directMatch: false };
    if (!matchedDirect) allDirect = false;
    totalScore += bestScore;
  }

  const normalizedQuery = params.query ? normalizeSearchText(params.query) : tokens.join(" ");
  return {
    score: totalScore + computePhraseBoost(normalizedQuery, indexed),
    directMatch: allDirect,
  };
}

/**
 * Computes a positive relevance score when every query token matches across the weighted fields,
 * or `0` when any token fails to match.
 */
export function scoreSmartSearchFields(params: ScoreSmartSearchParams): number {
  return evaluateSmartSearchFields(params).score;
}

/** Returns true when all query tokens match across the weighted fields. */
export function matchesSmartSearch(params: ScoreSmartSearchParams): boolean {
  return evaluateSmartSearchFields(params).score > 0;
}

export interface RankSmartSearchParams<T> {
  items: readonly T[];
  query: string;
  getFields: (item: T) => readonly WeightedSearchField[];
}

/**
 * Filters and stably ranks items by smart search relevance.
 * When direct matches (title/category/brand) exist, description-only matches are excluded so
 * shared boilerplate category descriptions do not pollute targeted queries.
 */
export function rankSmartSearchItems<T>(params: RankSmartSearchParams<T>): T[] {
  const tokens = tokenizeSearchQuery(params.query);
  if (tokens.length === 0) return [...params.items];

  const scored: Array<{ item: T; score: number; directMatch: boolean; index: number }> = [];
  let hasDirectMatch = false;

  for (let index = 0; index < params.items.length; index += 1) {
    const item = params.items[index]!;
    const match = evaluateSmartSearchFields({
      query: params.query,
      tokens,
      fields: params.getFields(item),
    });
    if (match.score > 0) {
      if (match.directMatch) hasDirectMatch = true;
      scored.push({ item, score: match.score, directMatch: match.directMatch, index });
    }
  }

  const candidates = hasDirectMatch ? scored.filter((entry) => entry.directMatch) : scored;
  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  return candidates.map((entry) => entry.item);
}
