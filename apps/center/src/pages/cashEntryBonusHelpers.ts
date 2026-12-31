import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopCatalogFinderItem, DesktopClientBonus } from "@in-and-out/domain";
import { createEffect, createSignal, onCleanup, untrack } from "solid-js";
import { formatCurrencyEur } from "./cashDateUtils";

export interface UsableBonusOption {
  id: string;
  title: string;
  detail: string;
  remainingToPay: number;
  isCreditBonus: boolean;
  remainingCredit: number;
  redeemTreatmentIds: string[];
  redeemSummary: string;
  partialCoverage: boolean;
  totalCartCount: number;
}

export interface SuggestedBonusView {
  id: string;
  title: string;
  sessionsLabel: string;
  price: number;
}

export interface BonusAdvisorState {
  loading: boolean;
  usable: UsableBonusOption[];
  suggested: SuggestedBonusView[];
  otherActive: UsableBonusOption[];
}

const EMPTY_STATE: BonusAdvisorState = {
  loading: false,
  usable: [],
  suggested: [],
  otherActive: [],
};

function matchUnusedSessionsForCart(
  unused: DesktopClientBonus["treatments"],
  cartList: readonly string[],
): { ids: string[]; titles: string[] } {
  if (cartList.length === 0) {
    const first = unused[0];
    return first ? { ids: [first.treatmentId], titles: [first.title] } : { ids: [], titles: [] };
  }
  const pool = [...unused];
  const ids: string[] = [];
  const titles: string[] = [];
  for (const tid of cartList) {
    const idx = pool.findIndex((item) => item.treatmentId === tid);
    if (idx === -1) continue;
    const [picked] = pool.splice(idx, 1);
    if (!picked) continue;
    ids.push(picked.treatmentId);
    titles.push(picked.title);
  }
  return { ids, titles };
}

function summarizeRedeemTitles(titles: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const title of titles) {
    counts.set(title, (counts.get(title) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([title, qty]) => (qty > 1 ? `${qty} × ${title}` : title))
    .join(", ");
}

function summarizeBonusForCart(
  bonus: DesktopClientBonus,
  cartList: readonly string[],
): { kind: "usable" | "other"; view: UsableBonusOption } | null {
  if (bonus.finished || bonus.expired) return null;

  if (bonus.isCreditBonus) {
    if (bonus.remainingCredit <= 0) return null;
    return {
      kind: "usable",
      view: {
        id: bonus.id,
        title: bonus.title || "Bono saldo",
        detail: `Saldo: ${formatCurrencyEur(bonus.remainingCredit)}`,
        remainingToPay: bonus.remainingAmountToPay,
        isCreditBonus: true,
        remainingCredit: bonus.remainingCredit,
        redeemTreatmentIds: [],
        redeemSummary: "",
        partialCoverage: false,
        totalCartCount: cartList.length,
      },
    };
  }

  const unused = bonus.treatments.filter((t) => !t.used);
  if (unused.length === 0) return null;

  const matched = matchUnusedSessionsForCart(unused, cartList);
  const isUsable = matched.ids.length > 0;
  const total = bonus.treatments.length;
  const displayCount = unused.length;
  const sessionsWord = displayCount === 1 ? "sesión" : "sesiones";

  return {
    kind: isUsable ? "usable" : "other",
    view: {
      id: bonus.id,
      title: bonus.title,
      detail: `${displayCount} / ${total} ${sessionsWord}`,
      remainingToPay: bonus.remainingAmountToPay,
      isCreditBonus: false,
      remainingCredit: 0,
      redeemTreatmentIds: matched.ids,
      redeemSummary: summarizeRedeemTitles(matched.titles),
      partialCoverage: cartList.length > 0 && matched.ids.length < cartList.length,
      totalCartCount: cartList.length,
    },
  };
}

function classifyClientBonuses(
  bonuses: readonly DesktopClientBonus[],
  cartList: readonly string[],
): { usable: UsableBonusOption[]; otherActive: UsableBonusOption[] } {
  const usable: UsableBonusOption[] = [];
  const otherActive: UsableBonusOption[] = [];
  for (const bonus of bonuses) {
    const classified = summarizeBonusForCart(bonus, cartList);
    if (!classified) continue;
    if (classified.kind === "usable") usable.push(classified.view);
    else otherActive.push(classified.view);
  }
  return { usable, otherActive };
}

function findSuggestedBonusCards(
  catalogItems: readonly DesktopCatalogFinderItem[],
  cartIds: ReadonlySet<string>,
): SuggestedBonusView[] {
  if (cartIds.size === 0) return [];
  const matches: SuggestedBonusView[] = [];
  for (const item of catalogItems) {
    if (item.type !== "bonusCards" || item.disabled || !item.active) continue;
    if (!item.treatments.some((t) => cartIds.has(t.id))) continue;
    const totalSessions = item.treatments.reduce((sum, t) => sum + t.quantity, 0);
    matches.push({
      id: item.id,
      title: item.label,
      sessionsLabel: totalSessions > 0 ? `${totalSessions} ses.` : "",
      price: item.price,
    });
  }
  matches.sort((a, b) => a.price - b.price || a.title.localeCompare(b.title, "es"));
  return matches.slice(0, 5);
}

async function loadAdvisorSnapshot(params: {
  desktopClient: DesktopApiClient;
  clientId: string;
  cartList: readonly string[];
}): Promise<BonusAdvisorState> {
  const { desktopClient, clientId, cartList } = params;
  if (typeof desktopClient.clients?.workspace?.query !== "function") {
    return EMPTY_STATE;
  }
  const workspace = await desktopClient.clients.workspace.query({ id: clientId });
  const { usable, otherActive } = classifyClientBonuses(workspace.bonuses, cartList);

  let suggested: SuggestedBonusView[] = [];
  if (
    usable.length === 0 &&
    cartList.length > 0 &&
    typeof desktopClient.clients?.catalog?.query === "function"
  ) {
    const catalog = await desktopClient.clients.catalog.query();
    suggested = findSuggestedBonusCards(catalog.items, new Set(cartList));
  }

  return { loading: false, usable, suggested, otherActive };
}

export async function redeemSelectedBonus(params: {
  desktopClient: DesktopApiClient;
  bonus: UsableBonusOption;
  amountStr: string;
  description: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { desktopClient, bonus, amountStr, description } = params;
  if (bonus.isCreditBonus) {
    const parsedAmount = Number(amountStr.replace(",", ".").trim());
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return { ok: false, error: "Introduce un valor positivo a descontar del saldo." };
    }
    if (parsedAmount > bonus.remainingCredit + 0.001) {
      return {
        ok: false,
        error: `El importe supera el saldo disponible del bono (${formatCurrencyEur(bonus.remainingCredit)}).`,
      };
    }
    await desktopClient.clients.useBonusCredit.mutate({
      bonusId: bonus.id,
      amount: parsedAmount,
      note: description.trim() || bonus.title,
    });
    return { ok: true };
  }

  if (bonus.redeemTreatmentIds.length === 0) {
    return { ok: false, error: "Este bono no tiene sesiones disponibles para este tratamiento." };
  }
  for (const treatmentId of bonus.redeemTreatmentIds) {
    await desktopClient.clients.useBonusSession.mutate({
      bonusId: bonus.id,
      treatmentId,
    });
  }
  return { ok: true };
}

/** Loads a client's active bonuses (or sellable bonus cards for this service) once when the modal opens. */
export function useCashEntryBonusAdvisor(params: {
  open: () => boolean;
  mode: () => "create" | "edit";
  clientId: () => string | null;
  initialCart: () => readonly string[] | undefined;
  desktopClient: () => DesktopApiClient;
}) {
  const [state, setState] = createSignal<BonusAdvisorState>(EMPTY_STATE);
  let requestToken = 0;

  onCleanup(() => {
    requestToken += 1;
  });

  createEffect(() => {
    const isOpen = params.open();
    const mode = params.mode();
    const clientId = params.clientId()?.trim() ?? "";

    requestToken += 1;
    const currentToken = requestToken;

    if (!isOpen || mode !== "create" || !clientId) {
      setState(EMPTY_STATE);
      return;
    }

    const cartList = untrack(() => params.initialCart() ?? []).filter(Boolean);
    const desktopClient = untrack(() => params.desktopClient());

    setState({ ...EMPTY_STATE, loading: true });
    void loadAdvisorSnapshot({ desktopClient, clientId, cartList })
      .then((next) => {
        if (currentToken === requestToken) setState(next);
      })
      .catch(() => {
        if (currentToken === requestToken) setState(EMPTY_STATE);
      });
  });

  return state;
}
