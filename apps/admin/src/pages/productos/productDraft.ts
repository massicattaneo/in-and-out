import type {
  AdminProductDetail,
  CreateAdminProductInput,
  ProductTranslations,
} from "@in-and-out/domain";
import { createMemo, createSignal } from "solid-js";
import type { AdminEditorLocale } from "../../components/shared/LocaleTabs";

export const PRODUCT_POSITION_OPTIONS = [1, 2, 3, 4, 5] as const;

export interface ProductSpanishFields {
  brand: string;
  category: string;
  title: string;
  quantity: string;
  price: number;
  position: number;
  online: boolean;
  available: boolean;
  description: string;
  photo: string;
}

export interface ProductEnglishFields {
  brand: string;
  category: string;
  title: string;
  quantity: string;
  description: string;
}

const EMPTY_SPANISH_FIELDS: ProductSpanishFields = {
  brand: "",
  category: "",
  title: "",
  quantity: "",
  price: 0,
  position: 5,
  online: false,
  available: true,
  description: "",
  photo: "",
};

const EMPTY_ENGLISH_FIELDS: ProductEnglishFields = {
  brand: "",
  category: "",
  title: "",
  quantity: "",
  description: "",
};

function extractSpanishFields(product: AdminProductDetail | null): ProductSpanishFields {
  if (!product) return { ...EMPTY_SPANISH_FIELDS };
  return {
    brand: product.brand,
    category: product.category,
    title: product.title,
    quantity: product.quantity,
    price: product.price,
    position: product.position,
    online: product.online,
    available: product.available,
    description: product.description,
    photo: product.photo,
  };
}

function extractEnglishFields(product: AdminProductDetail | null): ProductEnglishFields {
  const english = product?.translations?.en;
  if (!english) return { ...EMPTY_ENGLISH_FIELDS };
  return {
    brand: english.brand,
    category: english.category,
    title: english.title,
    quantity: english.quantity,
    description: english.description,
  };
}

function hasEnglishTranslationContent(english: ProductEnglishFields): boolean {
  return Boolean(
    english.brand.trim() ||
    english.category.trim() ||
    english.title.trim() ||
    english.quantity.trim() ||
    english.description.trim(),
  );
}

function buildTranslationsPayload(
  spanish: ProductSpanishFields,
  english: ProductEnglishFields,
): ProductTranslations | undefined {
  if (!hasEnglishTranslationContent(english)) return undefined;
  return {
    en: {
      brand: english.brand.trim() || spanish.brand.trim(),
      category: english.category.trim() || spanish.category.trim(),
      title: english.title.trim() || spanish.title.trim(),
      quantity: english.quantity.trim() || spanish.quantity.trim(),
      description: english.description,
    },
  };
}

function buildProductMutationPayload(
  spanish: ProductSpanishFields,
  english: ProductEnglishFields,
): CreateAdminProductInput {
  return {
    brand: spanish.brand.trim(),
    category: spanish.category.trim(),
    title: spanish.title.trim(),
    quantity: spanish.quantity.trim(),
    price: Math.max(0, spanish.price),
    position: spanish.position,
    photo: spanish.photo.trim(),
    description: spanish.description,
    online: spanish.online,
    available: spanish.available,
    translations: buildTranslationsPayload(spanish, english),
  };
}

function createSpanishProductSignals() {
  const [brand, setBrand] = createSignal("");
  const [category, setCategory] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [quantity, setQuantity] = createSignal("");
  const [price, setPrice] = createSignal(0);
  const [position, setPosition] = createSignal(5);
  const [online, setOnline] = createSignal(false);
  const [available, setAvailable] = createSignal(true);
  const [description, setDescription] = createSignal("");
  const [photo, setPhoto] = createSignal("");

  const read = (): ProductSpanishFields => ({
    brand: brand(),
    category: category(),
    title: title(),
    quantity: quantity(),
    price: price(),
    position: position(),
    online: online(),
    available: available(),
    description: description(),
    photo: photo(),
  });

  const apply = (fields: ProductSpanishFields) => {
    setBrand(fields.brand);
    setCategory(fields.category);
    setTitle(fields.title);
    setQuantity(fields.quantity);
    setPrice(fields.price);
    setPosition(fields.position);
    setOnline(fields.online);
    setAvailable(fields.available);
    setDescription(fields.description);
    setPhoto(fields.photo);
  };

  return {
    brand,
    setBrand,
    category,
    setCategory,
    title,
    setTitle,
    quantity,
    setQuantity,
    price,
    setPrice,
    position,
    setPosition,
    online,
    setOnline,
    available,
    setAvailable,
    description,
    setDescription,
    photo,
    setPhoto,
    read,
    apply,
  };
}

function createEnglishProductSignals() {
  const [brand, setBrand] = createSignal("");
  const [category, setCategory] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [quantity, setQuantity] = createSignal("");
  const [description, setDescription] = createSignal("");

  const read = (): ProductEnglishFields => ({
    brand: brand(),
    category: category(),
    title: title(),
    quantity: quantity(),
    description: description(),
  });

  const apply = (fields: ProductEnglishFields) => {
    setBrand(fields.brand);
    setCategory(fields.category);
    setTitle(fields.title);
    setQuantity(fields.quantity);
    setDescription(fields.description);
  };

  return {
    brand,
    setBrand,
    category,
    setCategory,
    title,
    setTitle,
    quantity,
    setQuantity,
    description,
    setDescription,
    read,
    apply,
  };
}

export type SpanishProductSignals = ReturnType<typeof createSpanishProductSignals>;
export type EnglishProductSignals = ReturnType<typeof createEnglishProductSignals>;

export function createProductDraft() {
  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const spanish = createSpanishProductSignals();
  const english = createEnglishProductSignals();

  const hasEnglishContent = createMemo(() => hasEnglishTranslationContent(english.read()));

  const applyProduct = (product: AdminProductDetail | null) => {
    setLocale("es");
    spanish.apply(extractSpanishFields(product));
    english.apply(extractEnglishFields(product));
  };

  const serialize = () => {
    const es = spanish.read();
    const en = english.read();
    return JSON.stringify({
      brand: es.brand,
      category: es.category,
      title: es.title,
      quantity: es.quantity,
      price: es.price,
      position: es.position,
      online: es.online,
      available: es.available,
      description: es.description,
      photo: es.photo,
      enBrand: en.brand,
      enCategory: en.category,
      enTitle: en.title,
      enQuantity: en.quantity,
      enDescription: en.description,
    });
  };

  const toMutationPayload = () => buildProductMutationPayload(spanish.read(), english.read());

  return {
    locale,
    setLocale,
    spanish,
    english,
    hasEnglishContent,
    applyProduct,
    serialize,
    toMutationPayload,
  };
}

export type ProductDraft = ReturnType<typeof createProductDraft>;
