import type { BeautyCenterSlug } from "@in-and-out/domain";
import type { LocalizedText } from "./i18n";

export interface CenterProfile {
  slug: BeautyCenterSlug;
  name: LocalizedText;
  district: string;
  address: string;
  phone: string;
  mobile: string;
  nextSlot: string;
  openToday: string;
  schedule: Array<{ day: LocalizedText; hours: LocalizedText }>;
  mapsUrl: string;
  image: string;
}

export interface TreatmentCategory {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  count: number;
  promoCount: number;
  image: string;
}

export interface PromoShowcaseItem {
  id: string;
  tag: LocalizedText;
  title: LocalizedText;
  subtitle: LocalizedText;
  price: number;
  originalPrice?: number;
  image: string;
  featured?: boolean;
}

export interface ShopProductItem {
  id: string;
  brand: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  price: number;
  originalPrice?: number;
  image: string;
  badge?: LocalizedText;
}

export const CENTERS: readonly [CenterProfile, ...CenterProfile[]] = [
  {
    slug: "center-1",
    name: { es: "In&Out Centro · Soho", en: "In&Out Centro · Soho" },
    district: "Málaga Centro",
    address: "C/ Córdoba, 8 · 29001 Málaga",
    phone: "952 00 11 22",
    mobile: "600 11 22 33",
    nextSlot: "12:15",
    openToday: "09:30 – 20:30",
    schedule: [
      {
        day: { es: "Lunes – Viernes", en: "Monday – Friday" },
        hours: { es: "09:30 – 20:30", en: "09:30 – 20:30" },
      },
      {
        day: { es: "Sábados", en: "Saturday" },
        hours: { es: "10:00 – 15:00", en: "10:00 – 15:00" },
      },
      { day: { es: "Domingos", en: "Sunday" }, hours: { es: "Cerrado", en: "Closed" } },
    ],
    mapsUrl: "https://maps.google.com/?q=Malaga+Centro",
    image: "/assets/images/hero-salon.jpg",
  },
  {
    slug: "center-2",
    name: { es: "In&Out Teatinos", en: "In&Out Teatinos" },
    district: "Teatinos",
    address: "Av. Plutarco, 42 · 29010 Málaga",
    phone: "952 00 44 55",
    mobile: "600 44 55 66",
    nextSlot: "13:00",
    openToday: "10:00 – 20:30",
    schedule: [
      {
        day: { es: "Lunes – Viernes", en: "Monday – Friday" },
        hours: { es: "10:00 – 20:30", en: "10:00 – 20:30" },
      },
      {
        day: { es: "Sábados", en: "Saturday" },
        hours: { es: "10:00 – 14:30", en: "10:00 – 14:30" },
      },
      { day: { es: "Domingos", en: "Sunday" }, hours: { es: "Cerrado", en: "Closed" } },
    ],
    mapsUrl: "https://maps.google.com/?q=Teatinos+Malaga",
    image: "/assets/images/treatment-facial.jpg",
  },
  {
    slug: "center-3",
    name: { es: "In&Out Málaga Este", en: "In&Out Málaga Este" },
    district: "El Limonar",
    address: "P.º Salvador Rueda, 15 · 29016 Málaga",
    phone: "952 00 77 88",
    mobile: "600 77 88 99",
    nextSlot: "16:30",
    openToday: "09:30 – 20:00",
    schedule: [
      {
        day: { es: "Lunes – Viernes", en: "Monday – Friday" },
        hours: { es: "09:30 – 20:00", en: "09:30 – 20:00" },
      },
      {
        day: { es: "Sábados", en: "Saturday" },
        hours: { es: "10:00 – 14:00", en: "10:00 – 14:00" },
      },
      { day: { es: "Domingos", en: "Sunday" }, hours: { es: "Cerrado", en: "Closed" } },
    ],
    mapsUrl: "https://maps.google.com/?q=Limonar+Malaga",
    image: "/assets/images/treatment-body.jpg",
  },
];

export const PROMO_ITEMS: PromoShowcaseItem[] = [
  {
    id: "promo-indiba-glow",
    tag: { es: "PROMO · -20%", en: "OFFER · 20% OFF" },
    title: {
      es: "Ritual Indiba Deep Care + Mascarilla Biológica",
      en: "Indiba Deep Care Ritual + Biological Mask",
    },
    subtitle: {
      es: "Luminosidad inmediata y reafirmación celular en 60 minutos.",
      en: "Instant radiance and cellular firming in a 60-minute cabin session.",
    },
    price: 72,
    originalPrice: 90,
    image: "/assets/images/promo-editorial.jpg",
    featured: true,
  },
  {
    id: "promo-brow-lamination",
    tag: { es: "NOVEDAD", en: "NEW IN" },
    title: {
      es: "Diseño con Hilo + Laminado de Cejas",
      en: "Eyebrow Threading + Brow Lamination",
    },
    subtitle: {
      es: "Mirada definida sin irritación y acabado natural.",
      en: "Sculpted arches with zero irritation and natural hold.",
    },
    price: 38,
    originalPrice: 46,
    image: "/assets/images/treatment-threading.jpg",
  },
  {
    id: "promo-body-reset",
    tag: { es: "PACK 3 SESIONES", en: "3-SESSION PACK" },
    title: {
      es: "Bono Drenaje + Maderoterapia",
      en: "Lymphatic Drainage + Wood Therapy Pack",
    },
    subtitle: {
      es: "Ligereza y remodelación corporal en nuestros 3 centros.",
      en: "Body contouring and light legs across all 3 studios.",
    },
    price: 135,
    originalPrice: 165,
    image: "/assets/images/treatment-body.jpg",
  },
];

export const TREATMENT_CATEGORIES: TreatmentCategory[] = [
  {
    id: "threading",
    title: { es: "Depilación con Hilo", en: "Eyebrow Threading" },
    description: {
      es: "Precisión milimétrica para cejas y rostro sin dañar la piel.",
      en: "Millimetric brow and facial shaping gentle on sensitive skin.",
    },
    count: 14,
    promoCount: 3,
    image: "/assets/images/treatment-threading.jpg",
  },
  {
    id: "indiba",
    title: { es: "Indiba Facial & Corporal", en: "Indiba Face & Body" },
    description: {
      es: "Radiofrecuencia regenerativa pro-ionic para firmeza y colágeno.",
      en: "Pro-ionic regenerative radiofrequency for elasticity and glow.",
    },
    count: 18,
    promoCount: 4,
    image: "/assets/images/treatment-indiba.jpg",
  },
  {
    id: "facials",
    title: { es: "Faciales de Autor", en: "Signature Facials" },
    description: {
      es: "Higiene profunda, Biologique Recherche y protocolos Natura Bissé.",
      en: "Deep cleansing, Biologique Recherche, and Natura Bissé rituals.",
    },
    count: 34,
    promoCount: 5,
    image: "/assets/images/treatment-facial.jpg",
  },
  {
    id: "body",
    title: { es: "Corporales & Masajes", en: "Body & Massage" },
    description: {
      es: "Masajes relajantes, descontracturantes, peeling e hidratación.",
      en: "Relaxing, deep-tissue massages, body scrubs, and wraps.",
    },
    count: 27,
    promoCount: 2,
    image: "/assets/images/treatment-body.jpg",
  },
];

export const SHOP_PRODUCTS: ShopProductItem[] = [
  {
    id: "prod-serum-c",
    brand: "Natura Bissé",
    title: { es: "C+C Vitamin Complex", en: "C+C Vitamin Complex" },
    subtitle: { es: "Sérum antioxidante 30 ml", en: "Antioxidant serum 30 ml" },
    price: 94,
    image: "/assets/images/product-serum.jpg",
    badge: { es: "TOP VENTAS", en: "BESTSELLER" },
  },
  {
    id: "prod-lotion-p50",
    brand: "Biologique Recherche",
    title: { es: "Lotion P50 Renovadora", en: "Lotion P50 Exfoliant" },
    subtitle: { es: "Tónico equilibrante 150 ml", en: "Balancing lotion 150 ml" },
    price: 68,
    image: "/assets/images/promo-editorial.jpg",
  },
  {
    id: "prod-sublime-oil",
    brand: "Comfort Zone",
    title: { es: "Sublime Skin Aceite-Sérum", en: "Sublime Skin Oil-Serum" },
    subtitle: { es: "Nutrición intensiva 30 ml", en: "Intensive nourishment 30 ml" },
    price: 76,
    originalPrice: 89,
    image: "/assets/images/product-serum.jpg",
    badge: { es: "-15%", en: "15% OFF" },
  },
  {
    id: "prod-collagen-set",
    brand: "Matriskin",
    title: { es: "Sérum Colágeno Activo", en: "Active Collagen Serum" },
    subtitle: { es: "Firmeza y elasticidad 30 ml", en: "Firming & elasticity 30 ml" },
    price: 82,
    image: "/assets/images/treatment-facial.jpg",
  },
];

export const PARTNER_BRANDS = [
  "Natura Bissé",
  "Biologique Recherche",
  "Comfort Zone",
  "Matriskin",
  "Carita",
  "Decléor",
  "OPI",
  "Fedua",
  "Ancient + Brave",
  "In&Out Studio",
] as const;
