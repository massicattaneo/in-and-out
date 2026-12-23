import { eurToCents, type LegacyCenterId } from "@in-and-out/domain";
import { getMadridDateParts } from "../booking.js";
import type { FinanceCashRow, FinanceCenterInfo } from "./cashNormalization.js";
import { BANK_DEPOSIT_DESCRIPTION, ONE_DAY_MS } from "./mongoFilters.js";

interface CashSelectionState {
  remaining: FinanceCashRow[];
  collected: FinanceCashRow[];
  amountCents: number;
  maxCashAmountCents: number;
}

export interface SelectCashEntriesParams {
  candidates: readonly FinanceCashRow[];
  centers: readonly FinanceCenterInfo[];
  maxCashAmountCents: number;
  fromMs: number;
  toMs: number;
}

function takeMatchingCashRows(state: CashSelectionState, matchingIds: ReadonlySet<string>): number {
  let addedCount = 0;
  for (const id of matchingIds) {
    const idx = state.remaining.findIndex((sub) => sub.id === id);
    if (idx === -1) continue;
    const [removed] = state.remaining.splice(idx, 1);
    if (!removed) continue;
    state.amountCents += eurToCents(removed.amount);
    state.collected.push(removed);
    addedCount += 1;
  }
  return addedCount;
}

function collectCenterCashForDay(
  state: CashSelectionState,
  centerId: LegacyCenterId,
  dayKey: string,
): number {
  const cashItem = state.remaining.find(
    (item) => item.user === centerId && getMadridDateParts(item.date).dateStr === dayKey,
  );
  if (!cashItem) return 0;

  const matchingIds = new Set<string>();
  for (const item of state.remaining) {
    const isMatch = !cashItem.clientId
      ? item.id === cashItem.id
      : item.clientId === cashItem.clientId && getMadridDateParts(item.date).dateStr === dayKey;
    if (isMatch) matchingIds.add(item.id);
  }
  return takeMatchingCashRows(state, matchingIds);
}

function runCashSelectionDaySweep(
  state: CashSelectionState,
  activeCenters: readonly FinanceCenterInfo[],
  fromMs: number,
  toMs: number,
): number {
  let collectedInPass = 0;
  let timestamp = fromMs;

  while (
    timestamp <= toMs &&
    state.amountCents <= state.maxCashAmountCents &&
    state.remaining.length > 0
  ) {
    const dayKey = getMadridDateParts(timestamp).dateStr;
    for (const center of activeCenters) {
      if (state.amountCents > state.maxCashAmountCents) break;
      collectedInPass += collectCenterCashForDay(state, center.id, dayKey);
    }
    timestamp += ONE_DAY_MS;
  }

  return collectedInPass;
}

export function selectCashEntriesToDeclare(params: SelectCashEntriesParams): FinanceCashRow[] {
  if (params.maxCashAmountCents < 0) return [];

  const remaining = params.candidates.filter(
    (item) =>
      item.type === "efectivo" && item.description !== BANK_DEPOSIT_DESCRIPTION && item.amount > 0,
  );
  if (remaining.length === 0) return [];

  const activeCenters = params.centers.filter((c) => !c.closed);
  const state: CashSelectionState = {
    remaining,
    collected: [],
    amountCents: 0,
    maxCashAmountCents: params.maxCashAmountCents,
  };

  while (state.amountCents <= state.maxCashAmountCents && state.remaining.length > 0) {
    const collectedInPass = runCashSelectionDaySweep(
      state,
      activeCenters,
      params.fromMs,
      params.toMs,
    );
    if (collectedInPass === 0) break;
  }

  return state.collected;
}
