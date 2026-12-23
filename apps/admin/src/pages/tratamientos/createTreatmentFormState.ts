import type { AdminTreatmentDetail } from "@in-and-out/domain";
import { createMemo, createSignal } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";
import type { AdminEditorLocale } from "../../components/shared/LocaleTabs";
import {
  hasEnglishTreatmentContent,
  resolveTreatmentDraft,
  serializeTreatmentDraft,
  type TreatmentFormDraft,
} from "./treatmentFormDraft";

function createCoreTreatmentSignals() {
  const [type, setType] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [price, setPrice] = createSignal(0);
  const [averageDuration, setAverageDuration] = createSignal(30);
  const [position, setPosition] = createSignal(5);
  const [canBookOnline, setCanBookOnline] = createSignal(false);
  const [active, setActive] = createSignal(true);
  const [needRoom, setNeedRoom] = createSignal(false);
  const [selectedEquipments, setSelectedEquipments] = createSignal<
    AdminTreatmentDetail["equipments"]
  >([]);
  const [description, setDescription] = createSignal("");
  const [photo, setPhoto] = createSignal("");

  const toggleEquipment = (eqId: AdminTreatmentDetail["equipments"][number]) => {
    setSelectedEquipments((prev) =>
      prev.includes(eqId) ? prev.filter((id) => id !== eqId) : [...prev, eqId],
    );
  };

  return {
    type,
    setType,
    title,
    setTitle,
    price,
    setPrice,
    averageDuration,
    setAverageDuration,
    position,
    setPosition,
    canBookOnline,
    setCanBookOnline,
    active,
    setActive,
    needRoom,
    setNeedRoom,
    selectedEquipments,
    setSelectedEquipments,
    description,
    setDescription,
    photo,
    setPhoto,
    toggleEquipment,
  };
}

function createTranslationSignals() {
  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [enType, setEnType] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  return {
    locale,
    setLocale,
    enType,
    setEnType,
    enTitle,
    setEnTitle,
    enDescription,
    setEnDescription,
  };
}

type CoreTreatmentSignals = ReturnType<typeof createCoreTreatmentSignals>;
type TranslationSignals = ReturnType<typeof createTranslationSignals>;

function readTreatmentDraft(
  core: CoreTreatmentSignals,
  translation: TranslationSignals,
): TreatmentFormDraft {
  return {
    type: core.type(),
    title: core.title(),
    price: core.price(),
    averageDuration: core.averageDuration(),
    position: core.position(),
    canBookOnline: core.canBookOnline(),
    active: core.active(),
    needRoom: core.needRoom(),
    equipments: core.selectedEquipments(),
    description: core.description(),
    photo: core.photo(),
    enType: translation.enType(),
    enTitle: translation.enTitle(),
    enDescription: translation.enDescription(),
  };
}

function applyTreatmentDraft(
  core: CoreTreatmentSignals,
  translation: TranslationSignals,
  draft: TreatmentFormDraft,
): void {
  translation.setLocale("es");
  core.setType(draft.type);
  core.setTitle(draft.title);
  core.setPrice(draft.price);
  core.setAverageDuration(draft.averageDuration);
  core.setPosition(draft.position);
  core.setCanBookOnline(draft.canBookOnline);
  core.setActive(draft.active);
  core.setNeedRoom(draft.needRoom);
  core.setSelectedEquipments(draft.equipments);
  core.setDescription(draft.description);
  core.setPhoto(draft.photo);
  translation.setEnType(draft.enType);
  translation.setEnTitle(draft.enTitle);
  translation.setEnDescription(draft.enDescription);
}

export function createTreatmentFormState() {
  const core = createCoreTreatmentSignals();
  const translation = createTranslationSignals();

  const hasEnglishContent = createMemo(() =>
    hasEnglishTreatmentContent({
      enType: translation.enType(),
      enTitle: translation.enTitle(),
      enDescription: translation.enDescription(),
    }),
  );

  const readDraft = () => readTreatmentDraft(core, translation);
  const { isDirty, markClean } = createDirtyTracker(() => serializeTreatmentDraft(readDraft()));

  const hydrate = (treatment: AdminTreatmentDetail | null) => {
    applyTreatmentDraft(core, translation, resolveTreatmentDraft(treatment));
    markClean();
  };

  return {
    ...core,
    ...translation,
    hasEnglishContent,
    readDraft,
    isDirty,
    hydrate,
  };
}

export type TreatmentFormState = ReturnType<typeof createTreatmentFormState>;
