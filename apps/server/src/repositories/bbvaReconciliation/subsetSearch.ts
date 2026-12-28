import { roundCurrency } from "@in-and-out/domain";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const AMOUNT_TOLERANCE_EXACT = 0.02;
export const AMOUNT_TOLERANCE_CLOSE = 0.05;
export const AMOUNT_TOLERANCE_GROUP = 0.02;
export const MAX_GROUP_SIZE = 6;

export interface SubsetSearchParams<T> {
  items: readonly T[];
  getAmount: (item: T) => number;
  targetEur: number;
  maxSize: number;
  tolerance: number;
  maxResults?: number;
}

export function findSubsetsMatchingTarget<T>(params: SubsetSearchParams<T>): T[][] {
  const { items, getAmount, targetEur, maxSize, tolerance, maxResults = 3 } = params;
  const results: T[][] = [];
  // Sort ascending by amount for clean pruning
  const sorted = [...items]
    .filter((item) => {
      const amt = getAmount(item);
      return amt > 0.01 && amt < targetEur - 0.01;
    })
    .sort((a, b) => getAmount(a) - getAmount(b));

  // Limit search pool to avoid combinatorial explosion on large quarters
  const pool = sorted.slice(0, 28);
  const current: T[] = [];

  const backtrack = (startIdx: number, runningSum: number) => {
    if (results.length >= maxResults) return;
    if (current.length >= 2 && Math.abs(runningSum - targetEur) <= tolerance) {
      results.push([...current]);
      return;
    }
    if (current.length >= maxSize) return;

    for (let i = startIdx; i < pool.length; i += 1) {
      const item = pool[i]!;
      const nextSum = roundCurrency(runningSum + getAmount(item));
      if (nextSum > targetEur + tolerance) {
        break; // Sorted ascending, so no later item can fit
      }
      current.push(item);
      backtrack(i + 1, nextSum);
      current.pop();
      if (results.length >= maxResults) return;
    }
  };

  backtrack(0, 0);
  return results;
}
