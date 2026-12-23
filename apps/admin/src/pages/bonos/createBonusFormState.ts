import type { AdminBonusDetail, AdminBonusTreatmentOption } from "@in-and-out/domain";
import { createMemo, createSignal, type Accessor, type Setter } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";
import type { AdminEditorLocale } from "../../components/shared/LocaleTabs";
import {
  computeBonusRealTotal,
  filterAvailableTreatments,
  hasEnglishBonusContent,
  resolveBonusDraft,
  serializeBonusDraft,
  todayIsoMadrid,
  type BonusFormDraft,
  type IncludedBonusTreatment,
} from "./bonusFormDraft";

function createBonusFieldSignals() {
  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [title, setTitle] = createSignal("");
  const [price, setPrice] = createSignal(0);
  const [credit, setCredit] = createSignal(0);
  const [position, setPosition] = createSignal(5);
  const [fromDate, setFromDate] = createSignal(todayIsoMadrid());
  const [toDate, setToDate] = createSignal(todayIsoMadrid());
  const [includedTreatments, setIncludedTreatments] = createSignal<IncludedBonusTreatment[]>([]);
  const [treatmentSearch, setTreatmentSearch] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  return {
    locale,
    setLocale,
    title,
    setTitle,
    price,
    setPrice,
    credit,
    setCredit,
    position,
    setPosition,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    includedTreatments,
    setIncludedTreatments,
    treatmentSearch,
    setTreatmentSearch,
    description,
    setDescription,
    enTitle,
    setEnTitle,
    enDescription,
    setEnDescription,
  };
}

type BonusFieldSignals = ReturnType<typeof createBonusFieldSignals>;

function readBonusDraft(fields: BonusFieldSignals): BonusFormDraft {
  return {
    title: fields.title(),
    price: fields.price(),
    credit: fields.credit(),
    position: fields.position(),
    fromDate: fields.fromDate(),
    toDate: fields.toDate(),
    includedTreatments: fields.includedTreatments(),
    description: fields.description(),
    enTitle: fields.enTitle(),
    enDescription: fields.enDescription(),
  };
}

function applyBonusDraft(fields: BonusFieldSignals, draft: BonusFormDraft): void {
  fields.setLocale("es");
  fields.setTitle(draft.title);
  fields.setPrice(draft.price);
  fields.setCredit(draft.credit);
  fields.setPosition(draft.position);
  fields.setFromDate(draft.fromDate);
  fields.setToDate(draft.toDate);
  fields.setIncludedTreatments(draft.includedTreatments);
  fields.setTreatmentSearch("");
  fields.setDescription(draft.description);
  fields.setEnTitle(draft.enTitle);
  fields.setEnDescription(draft.enDescription);
}

function createTreatmentListActions(
  setIncludedTreatments: Setter<IncludedBonusTreatment[]>,
  setTreatmentSearch: Setter<string>,
) {
  const addTreatment = (id: AdminBonusTreatmentOption["id"]) => {
    setIncludedTreatments((prev) =>
      prev.some((t) => t.id === id) ? prev : [...prev, { id, quantity: 1 }],
    );
    setTreatmentSearch("");
  };

  const updateTreatmentQty = (id: AdminBonusTreatmentOption["id"], delta: number) => {
    setIncludedTreatments((prev) =>
      prev.map((t) => (t.id === id ? { ...t, quantity: Math.max(1, t.quantity + delta) } : t)),
    );
  };

  const removeTreatment = (id: AdminBonusTreatmentOption["id"]) => {
    setIncludedTreatments((prev) => prev.filter((t) => t.id !== id));
  };

  return { addTreatment, updateTreatmentQty, removeTreatment };
}

export function createBonusFormState(treatments: Accessor<AdminBonusTreatmentOption[]>) {
  const fields = createBonusFieldSignals();
  const treatmentActions = createTreatmentListActions(
    fields.setIncludedTreatments,
    fields.setTreatmentSearch,
  );

  const hasEnglishContent = createMemo(() =>
    hasEnglishBonusContent({ enTitle: fields.enTitle(), enDescription: fields.enDescription() }),
  );

  const filteredTreatmentOptions = createMemo(() =>
    filterAvailableTreatments({
      treatments: treatments(),
      included: fields.includedTreatments(),
      query: fields.treatmentSearch(),
    }),
  );

  const realTotalPrice = createMemo(() =>
    computeBonusRealTotal(fields.includedTreatments(), treatments()),
  );

  const { isDirty, markClean } = createDirtyTracker(() =>
    serializeBonusDraft(readBonusDraft(fields)),
  );

  const hydrate = (bonus: AdminBonusDetail | null) => {
    applyBonusDraft(fields, resolveBonusDraft(bonus));
    markClean();
  };

  return {
    ...fields,
    ...treatmentActions,
    readDraft: () => readBonusDraft(fields),
    hasEnglishContent,
    filteredTreatmentOptions,
    realTotalPrice,
    isDirty,
    hydrate,
  };
}

export type BonusFormState = ReturnType<typeof createBonusFormState>;
