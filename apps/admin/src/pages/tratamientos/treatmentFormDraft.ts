import type { AdminTreatmentDetail } from "@in-and-out/domain";

export const NEW_TREATMENT_ID = "__new__";
export const DURATION_OPTIONS = [0, 15, 30, 45, 60, 75, 90, 105, 120] as const;
export const POSITION_OPTIONS = [1, 2, 3, 4, 5] as const;

export interface TreatmentFormDraft {
  type: string;
  title: string;
  price: number;
  averageDuration: number;
  position: number;
  canBookOnline: boolean;
  active: boolean;
  needRoom: boolean;
  equipments: AdminTreatmentDetail["equipments"];
  description: string;
  photo: string;
  enType: string;
  enTitle: string;
  enDescription: string;
}

export interface TreatmentFilterCriteria {
  treatments: AdminTreatmentDetail[];
  query: string;
  filterType: string;
  onlineOnly: boolean;
}

export function createEmptyTreatmentDraft(): TreatmentFormDraft {
  return {
    type: "",
    title: "",
    price: 0,
    averageDuration: 30,
    position: 5,
    canBookOnline: false,
    active: true,
    needRoom: false,
    equipments: [],
    description: "",
    photo: "",
    enType: "",
    enTitle: "",
    enDescription: "",
  };
}

function resolveEnglishTranslation(translations: AdminTreatmentDetail["translations"]) {
  if (!translations) {
    return { enType: "", enTitle: "", enDescription: "" };
  }
  return {
    enType: translations.en.type,
    enTitle: translations.en.title,
    enDescription: translations.en.description,
  };
}

export function resolveTreatmentDraft(treatment: AdminTreatmentDetail | null): TreatmentFormDraft {
  if (!treatment) return createEmptyTreatmentDraft();
  const english = resolveEnglishTranslation(treatment.translations);
  return {
    type: treatment.type,
    title: treatment.title,
    price: treatment.price,
    averageDuration: treatment.averageDuration,
    position: treatment.position,
    canBookOnline: treatment.canBookOnline,
    active: treatment.active,
    needRoom: treatment.needRoom,
    equipments: [...treatment.equipments],
    description: treatment.description,
    photo: treatment.photo,
    enType: english.enType,
    enTitle: english.enTitle,
    enDescription: english.enDescription,
  };
}

export function serializeTreatmentDraft(draft: TreatmentFormDraft): string {
  return JSON.stringify(draft);
}

export function hasEnglishTreatmentContent(params: {
  enType: string;
  enTitle: string;
  enDescription: string;
}): boolean {
  return Boolean(params.enType.trim() || params.enTitle.trim() || params.enDescription.trim());
}

export function buildTreatmentTranslationsPayload(draft: TreatmentFormDraft) {
  const tType = draft.enType.trim();
  const tTitle = draft.enTitle.trim();
  const tDesc = draft.enDescription.trim();
  if (!tType && !tTitle && !tDesc) return undefined;
  return {
    en: {
      type: tType || draft.type.trim(),
      title: tTitle || draft.title.trim(),
      description: draft.enDescription,
    },
  };
}

export function buildTreatmentSavePayload(draft: TreatmentFormDraft) {
  return {
    type: draft.type.trim(),
    title: draft.title.trim(),
    price: Math.max(0, draft.price),
    position: draft.position,
    photo: draft.photo.trim(),
    description: draft.description,
    translations: buildTreatmentTranslationsPayload(draft),
    canBookOnline: draft.canBookOnline,
    active: draft.active,
    averageDuration: draft.averageDuration,
    equipments: draft.equipments,
    needRoom: draft.needRoom,
  };
}

export function sortTreatmentsCatalog(list: AdminTreatmentDetail[]): AdminTreatmentDetail[] {
  return [...list].sort((a, b) =>
    `${a.type} ${a.title}`.localeCompare(`${b.type} ${b.title}`, "es"),
  );
}

export function mergeTreatmentTypeOption(types: string[], nextType: string): string[] {
  if (types.includes(nextType)) return types;
  return [...types, nextType].sort((a, b) => a.localeCompare(b, "es"));
}

function matchesTreatmentQuery(treatment: AdminTreatmentDetail, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  return (
    treatment.title.toLowerCase().includes(normalizedQuery) ||
    treatment.type.toLowerCase().includes(normalizedQuery) ||
    treatment.id.toLowerCase().includes(normalizedQuery)
  );
}

export function filterTreatmentsCatalog(criteria: TreatmentFilterCriteria): AdminTreatmentDetail[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();
  return criteria.treatments.filter((treatment) => {
    if (criteria.filterType && treatment.type !== criteria.filterType) return false;
    if (criteria.onlineOnly && !treatment.active) return false;
    return matchesTreatmentQuery(treatment, normalizedQuery);
  });
}
