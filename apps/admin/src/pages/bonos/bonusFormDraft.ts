import {
  roundCurrency,
  sumCurrency,
  type AdminBonusDetail,
  type AdminBonusTreatmentOption,
} from "@in-and-out/domain";

export const NEW_BONUS_ID = "__new__";
export const BONUS_POSITION_OPTIONS = [1, 2, 3, 4, 5] as const;

export interface IncludedBonusTreatment {
  id: AdminBonusTreatmentOption["id"];
  quantity: number;
}

export interface BonusFormDraft {
  title: string;
  price: number;
  credit: number;
  position: number;
  fromDate: string;
  toDate: string;
  includedTreatments: IncludedBonusTreatment[];
  description: string;
  enTitle: string;
  enDescription: string;
}

export interface BonusSavePayload {
  title: string;
  description: string;
  translations?: {
    en: {
      title: string;
      description: string;
    };
  };
  price: number;
  credit: number;
  position: number;
  fromDate: string;
  toDate: string;
  treatments: IncludedBonusTreatment[];
}

export interface BonusStatusBadge {
  text: string;
  cls: string;
}

export function todayIsoMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function createEmptyBonusDraft(today: string): BonusFormDraft {
  return {
    title: "",
    price: 0,
    credit: 0,
    position: 5,
    fromDate: today,
    toDate: today,
    includedTreatments: [],
    description: "",
    enTitle: "",
    enDescription: "",
  };
}

export function bonusDetailToDraft(bonus: AdminBonusDetail): BonusFormDraft {
  const english = bonus.translations?.en;
  return {
    title: bonus.title,
    price: bonus.price,
    credit: bonus.credit,
    position: bonus.position,
    fromDate: bonus.fromDate,
    toDate: bonus.toDate,
    includedTreatments: bonus.treatments.map((t) => ({ id: t.id, quantity: t.quantity })),
    description: bonus.description,
    enTitle: english ? english.title : "",
    enDescription: english ? english.description : "",
  };
}

export function resolveBonusDraft(bonus: AdminBonusDetail | null): BonusFormDraft {
  if (!bonus) return createEmptyBonusDraft(todayIsoMadrid());
  return bonusDetailToDraft(bonus);
}

export function serializeBonusDraft(draft: BonusFormDraft): string {
  return JSON.stringify({
    title: draft.title,
    price: draft.price,
    credit: draft.credit,
    position: draft.position,
    fromDate: draft.fromDate,
    toDate: draft.toDate,
    includedTreatments: draft.includedTreatments,
    description: draft.description,
    enTitle: draft.enTitle,
    enDescription: draft.enDescription,
  });
}

export function hasEnglishBonusContent(
  draft: Pick<BonusFormDraft, "enTitle" | "enDescription">,
): boolean {
  return Boolean(draft.enTitle.trim() || draft.enDescription.trim());
}

export function buildBonusSavePayload(draft: BonusFormDraft): BonusSavePayload {
  const translations = hasEnglishBonusContent(draft)
    ? {
        en: {
          title: draft.enTitle.trim() || draft.title.trim(),
          description: draft.enDescription,
        },
      }
    : undefined;

  return {
    title: draft.title.trim(),
    description: draft.description,
    translations,
    price: Math.max(0, draft.price),
    credit: Math.max(0, draft.credit),
    position: draft.position,
    fromDate: draft.fromDate,
    toDate: draft.toDate,
    treatments: draft.includedTreatments,
  };
}

export function computeBonusRealTotal(
  included: IncludedBonusTreatment[],
  treatments: AdminBonusTreatmentOption[],
): number {
  return sumCurrency(
    included.map((item) => {
      const treatment = treatments.find((t) => t.id === item.id);
      return roundCurrency((treatment?.price ?? 0) * item.quantity);
    }),
  );
}

export function filterBonusesByQuery(
  bonuses: AdminBonusDetail[],
  query: string,
): AdminBonusDetail[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return bonuses;
  return bonuses.filter(
    (b) => b.title.toLowerCase().includes(normalized) || b.id.toLowerCase().includes(normalized),
  );
}

export function filterAvailableTreatments(params: {
  treatments: AdminBonusTreatmentOption[];
  included: IncludedBonusTreatment[];
  query: string;
}): AdminBonusTreatmentOption[] {
  const normalized = params.query.trim().toLowerCase();
  const chosen = new Set(params.included.map((t) => t.id));
  return params.treatments
    .filter((t) => !chosen.has(t.id))
    .filter((t) => {
      if (!normalized) return true;
      return (
        `${t.type}: ${t.title}`.toLowerCase().includes(normalized) ||
        t.id.toLowerCase().includes(normalized)
      );
    })
    .slice(0, 30);
}

export function sortBonusesByTitle(bonuses: AdminBonusDetail[]): AdminBonusDetail[] {
  return [...bonuses].sort((a, b) => a.title.localeCompare(b.title, "es"));
}

export function getBonusStatusBadge(bonus: AdminBonusDetail, nowMs: number): BonusStatusBadge {
  if (bonus.to < nowMs) {
    return { text: "Caducado", cls: "bg-stone-200 text-stone-600" };
  }
  if (bonus.from > nowMs) {
    return { text: "Próximo", cls: "bg-sky-100 text-sky-700" };
  }
  return { text: "Activo", cls: "bg-[#56ab29]/15 text-[#36671b]" };
}
