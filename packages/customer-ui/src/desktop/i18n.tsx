import {
  createContext,
  createEffect,
  createSignal,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { isServer } from "solid-js/web";

export type Locale = "es" | "en";

export interface LocalizedText {
  es: string;
  en: string;
}

export const COPY = {
  nav: {
    treatments: { es: "Tratamientos", en: "Treatments" },
    treatmentsShort: { es: "Servicios", en: "Services" },
    promos: { es: "Promos", en: "Offers" },
    booking: { es: "Reservar cita", en: "Book now" },
    bookShort: { es: "Reservar", en: "Book" },
    shop: { es: "Tienda", en: "Shop" },
    gift: { es: "Regala", en: "Gift cards" },
    bonuses: { es: "Bonos", en: "Packs" },
    centers: { es: "Centros", en: "Centers" },
    more: { es: "Más", en: "More" },
    searchPlaceholder: {
      es: "Buscar tratamientos, Indiba, hilo, productos...",
      en: "Search treatments, Indiba, threading, products...",
    },
    searchSuggestions: {
      es: "Búsquedas frecuentes",
      en: "Popular searches",
    },
    searchClose: {
      es: "Cerrar búsqueda",
      en: "Close search",
    },
    searchEmpty: {
      es: "No hay resultados para",
      en: "No results found for",
    },
    account: { es: "Mi cuenta", en: "Sign in" },
    accountShort: { es: "Cuenta", en: "Account" },
    cart: { es: "Cesta", en: "Bag" },
    openNow: { es: "Abierto hoy", en: "Open today" },
    hoursLabel: { es: "Horario", en: "Hours" },
    viewOnMaps: { es: "Abrir en Maps", en: "Open in Maps" },
  },
  cart: {
    title: { es: "Tu cesta", en: "Your bag" },
    subtitle: {
      es: "Compra online para recoger en centro o recibir en casa",
      en: "Order online for center pickup or home delivery",
    },
    emptyTitle: { es: "Tu cesta está vacía", en: "Your bag is empty" },
    emptyDesc: {
      es: "Descubre nuestros productos cosméticos, bonos y tarjetas regalo.",
      en: "Explore our skincare products, treatment packs, and digital gift cards.",
    },
    exploreShop: { es: "Explorar bestsellers", en: "Explore bestsellers" },
    subtotal: { es: "Subtotal", en: "Subtotal" },
    checkout: { es: "Finalizar compra", en: "Proceed to checkout" },
    continueShopping: { es: "Seguir explorando", en: "Continue browsing" },
    remove: { es: "Eliminar", en: "Remove" },
    addedToast: { es: "Añadido a tu cesta", en: "Added to your bag" },
    itemsCount: { es: "artículos", en: "items" },
    itemSingle: { es: "artículo", en: "item" },
    types: {
      product: { es: "Producto", en: "Product" },
      treatment: { es: "Tratamiento", en: "Treatment" },
      bonus: { es: "Bono", en: "Pack" },
      gift: { es: "Tarjeta Regalo", en: "Gift Card" },
    },
  },
  hero: {
    pill: {
      es: "3 Centros en Málaga · 4.9 ★ (+1.400 reseñas)",
      en: "3 Centers in Málaga · 4.9 ★ (1,400+ reviews)",
    },
    headlineLine1: {
      es: "BELLEZA DE PRECISIÓN.",
      en: "PRECISION BEAUTY.",
    },
    headlineLine2: {
      es: "RITUALES QUE SE NOTAN.",
      en: "RITUALS YOU CAN FEEL.",
    },
    subtitle: {
      es: "Pioneros en depilación con hilo en Málaga, tecnología Indiba, faciales de autor y cosmética profesional en tres espacios diseñados para desconectar.",
      en: "Pioneers of eyebrow threading in Málaga, Indiba technology, signature facials, and clinical skincare across three calm, modern beauty studios.",
    },
    ctaPrimary: { es: "Reservar cita online", en: "Book appointment" },
    ctaSecondary: { es: "Explorar tratamientos", en: "Explore treatments" },
    cardCaption: {
      es: "Cabinas privadas · Diagnóstico personalizado",
      en: "Private suites · Tailored skin consultation",
    },
    nextSlotLabel: { es: "Próximo hueco hoy", en: "Next slot today" },
    todayHoursLabel: { es: "Horario hoy", en: "Hours today" },
  },
  promos: {
    eyebrow: { es: "Selección del mes", en: "Monthly curation" },
    title: { es: "Promociones y novedades", en: "Promotions & new arrivals" },
    viewAll: { es: "Ver todas las promos", en: "View all offers" },
    bookOrAdd: { es: "Añadir promo", en: "Claim offer" },
  },
  categories: {
    eyebrow: { es: "Carta de servicios", en: "Treatment menu" },
    title: { es: "Nuestras especialidades", en: "Our specialties" },
    subtitle: {
      es: "Tratamientos faciales, corporales, de mirada y bienestar en nuestros centros.",
      en: "Facial, body, brow, and wellness treatments across our Málaga studios.",
    },
    treatmentsCount: { es: "tratamientos", en: "treatments" },
    inPromo: { es: "en promo", en: "on offer" },
    exploreCategory: { es: "Explorar", en: "Explore" },
    viewMenuCta: { es: "Ver carta de tratamientos", en: "View full treatment menu" },
    allFilter: { es: "Todos", en: "All" },
    menuTitle: { es: "Carta de tratamientos", en: "Treatment menu" },
    menuSubtitle: {
      es: "Descubre los tratamientos más solicitados y explora cada especialidad en detalle.",
      en: "Discover our most requested treatments and browse every category in detail.",
    },
    homeBreadcrumb: { es: "Inicio", en: "Home" },
    mostRequestedEyebrow: { es: "Favoritos en cabina", en: "Client favorites" },
    mostRequestedTitle: { es: "Los 5 más solicitados", en: "Top 5 most requested" },
    mostRequestedSubtitle: {
      es: "Los tratamientos más reservados en nuestros centros de Málaga.",
      en: "Our most booked treatments across our Málaga studios.",
    },
    mostRequestedBadge: { es: "Top", en: "Top" },
    categoriesSectionEyebrow: { es: "Especialidades", en: "Categories" },
    categoriesSectionTitle: { es: "Explorar por categoría", en: "Browse by category" },
    categoriesSectionSubtitle: {
      es: "Elige una categoría para abrir su subpágina con todos sus tratamientos.",
      en: "Select a category to open its dedicated page with all available treatments.",
    },
    viewCategory: { es: "Ver categoría", en: "View category" },
    backToMenu: { es: "Volver a la carta", en: "Back to menu" },
    categoryNotFoundTitle: { es: "Categoría no encontrada", en: "Category not found" },
    categoryNotFoundDesc: {
      es: "Esta categoría no existe o no tiene tratamientos activos en este momento.",
      en: "This category does not exist or has no active treatments right now.",
    },
    viewTreatmentDetail: { es: "Ver detalle", en: "View details" },
    durationLabel: { es: "Duración estimada", en: "Estimated duration" },
    minutesFull: { es: "minutos", en: "minutes" },
    availabilityLabel: { es: "Disponibilidad", en: "Availability" },
    bookOnlineAvailable: { es: "Reserva online disponible", en: "Online booking available" },
    bookInStudioOnly: { es: "Reserva en centro o por teléfono", en: "Studio or phone booking" },
    studiosLabel: { es: "Centros en Málaga", en: "Málaga studios" },
    studiosAvailableList: {
      es: "Salitre · Buenaventura · Puertanueva",
      en: "Salitre · Buenaventura · Puertanueva",
    },
    relatedEyebrow: { es: "También en esta categoría", en: "More in this category" },
    relatedTitle: { es: "Tratamientos relacionados", en: "Related treatments" },
    treatmentNotFoundTitle: { es: "Tratamiento no encontrado", en: "Treatment not found" },
    treatmentNotFoundDesc: {
      es: "Este tratamiento no está disponible o ha cambiado de URL.",
      en: "This treatment is unavailable or its link has changed.",
    },
    defaultTreatmentDesc: {
      es: "Tratamiento profesional personalizado en nuestros centros de belleza de Málaga.",
      en: "Personalized professional treatment at our Málaga beauty studios.",
    },
    seoHomeTitle: {
      es: "In&Out Belleza · Centros de Belleza en Málaga",
      en: "In&Out Belleza · Beauty Studios in Málaga",
    },
    seoHomeDesc: {
      es: "Pioneros en depilación con hilo en Málaga, tecnología Indiba, faciales de autor y cosmética profesional en Salitre, Buenaventura y Puertanueva.",
      en: "Eyebrow threading pioneers in Málaga, Indiba technology, signature facials, and clinical skincare across Salitre, Buenaventura, and Puertanueva.",
    },
    seoMenuTitle: {
      es: "Carta de tratamientos | In&Out Belleza Málaga",
      en: "Treatment Menu | In&Out Belleza Málaga",
    },
    durationMin: { es: "min", en: "min" },
    bookTreatment: { es: "Reservar", en: "Book" },
    showMore: { es: "Ver todos los tratamientos", en: "Show all treatments" },
    showLess: { es: "Mostrar menos", en: "Show fewer" },
    loading: { es: "Cargando carta de tratamientos...", en: "Loading treatment menu..." },
    error: {
      es: "No pudimos cargar los tratamientos en este momento.",
      en: "We couldn't load treatments right now.",
    },
    retry: { es: "Reintentar", en: "Retry" },
    empty: { es: "No hay tratamientos en esta categoría.", en: "No treatments in this category." },
  },
  gift: {
    eyebrow: { es: "Regala Belleza", en: "Gift Beauty" },
    title: {
      es: "EL REGALO PERFECTO, LISTO EN UN MINUTO.",
      en: "THE PERFECT GIFT, READY IN ONE MINUTE.",
    },
    subtitle: {
      es: "Combina tratamientos concretos o un cheque regalo desde 50 € con dedicatoria personalizada y envío digital inmediato en PDF.",
      en: "Combine curated treatments or a flexible gift credit from €50 with a personal dedication and instant digital PDF delivery.",
    },
    ctaPrimary: { es: "Crear tarjeta regalo", en: "Create gift card" },
    ctaSecondary: { es: "Añadir cheque 80 €", en: "Add €80 gift card" },
    previewLabel: { es: "TARJETA REGALO", en: "GIFT CARD" },
    previewTo: { es: "Para", en: "For" },
    previewSampleName: { es: "Lucía Fernández", en: "Lucía Fernández" },
    previewSampleTreatment: {
      es: "Ritual Facial Indiba + Diseño de Cejas",
      en: "Indiba Facial Ritual + Brow Sculpting",
    },
    validFor: { es: "Válida 1 año en los 3 centros", en: "Valid 1 year across all 3 centers" },
  },
  shop: {
    eyebrow: { es: "Tienda Online", en: "Online Boutique" },
    title: {
      es: "Cosmética profesional elegida en cabina",
      en: "Professional skincare from our cabins",
    },
    subtitle: {
      es: "Las mismas firmas de alta eficacia que utilizamos en nuestros centros.",
      en: "The exact high-efficacy formulations our estheticians use in-studio.",
    },
    brandsLabel: { es: "Firmas oficiales", en: "Authorized partners" },
    addToCart: { es: "Añadir", en: "Add to bag" },
    added: { es: "En tu cesta", en: "In bag" },
  },
  parties: {
    eyebrow: { es: "Experiencias & Espacios", en: "Experiences & Spaces" },
    title: { es: "BEAUTY PARTIES & NUESTRAS CABINAS", en: "BEAUTY PARTIES & OUR SUITES" },
    subtitle: {
      es: "Eventos privados para cumpleaños, despedidas o equipos con tratamientos a medida, catering y cabina reservada en exclusiva.",
      en: "Private beauty gatherings for birthdays, bridal mornings, or teams with tailored treatments, refreshments, and an exclusive studio suite.",
    },
    cta: { es: "Descubrir Beauty Parties", en: "Explore Beauty Parties" },
    galleryCaption: { es: "Nuestros centros por dentro", en: "Inside our Málaga studios" },
  },
  centers: {
    eyebrow: { es: "Málaga · 3 Ubicaciones", en: "Málaga · 3 Locations" },
    title: { es: "Encuentra tu centro más cercano", en: "Visit your nearest studio" },
    phone: { es: "Teléfono", en: "Phone" },
    mobile: { es: "WhatsApp / Móvil", en: "Mobile / WhatsApp" },
    scheduleTitle: { es: "Horario de apertura", en: "Opening hours" },
    roomsTitle: { es: "Cabinas", en: "Suites" },
    bookHere: { es: "Reservar en este centro", en: "Book at this center" },
    directions: { es: "Cómo llegar", en: "Get directions" },
    closedToday: { es: "Cerrado hoy", en: "Closed today" },
    loading: { es: "Cargando centros...", en: "Loading studios..." },
    error: {
      es: "No pudimos cargar los centros en este momento.",
      en: "We couldn't load the studios right now.",
    },
    retry: { es: "Reintentar", en: "Retry" },
    empty: { es: "No hay centros disponibles.", en: "No studios available." },
  },
  footer: {
    tagline: {
      es: "Centros de belleza y estética avanzada en Málaga. Cuidado honesto, resultados visibles y atención personalizada.",
      en: "Advanced beauty and skincare studios in Málaga. Thoughtful care, visible results, and tailored attention.",
    },
    exploreTitle: { es: "Explorar", en: "Explore" },
    centersTitle: { es: "Nuestros 3 centros", en: "Our 3 studios" },
    newsletterTitle: { es: "Novedades y promos privadas", en: "Private offers & studio news" },
    newsletterDesc: {
      es: "Recibe lanzamientos de temporada y acceso anticipado a promociones.",
      en: "Seasonal launches and early access to curated studio promotions.",
    },
    newsletterPlaceholder: { es: "tu@email.com", en: "you@email.com" },
    newsletterButton: { es: "Suscribirme", en: "Subscribe" },
    newsletterSuccess: {
      es: "¡Gracias! Te avisaremos con las próximas novedades.",
      en: "Thank you! You are on our studio list.",
    },
    workWithUs: { es: "Trabaja con nosotros", en: "Careers" },
    privacy: { es: "Política de privacidad", en: "Privacy policy" },
    terms: { es: "Términos y condiciones", en: "Terms & conditions" },
  },
} as const;

interface LocaleContextValue {
  locale: Accessor<Locale>;
  setLocale: (next: Locale) => void;
  t: (text: LocalizedText) => string;
}

const defaultLocaleContext: LocaleContextValue = {
  locale: () => "es",
  setLocale: () => {},
  t: (text) => text.es,
};

const LocaleContext = createContext<LocaleContextValue>(defaultLocaleContext);

/** Provides reactive ES/EN language switching across the desktop web app. */
export function LocaleProvider(props: ParentProps<{ initialLocale?: Locale }>) {
  const [locale, setLocale] = createSignal<Locale>(props.initialLocale ?? "es");

  createEffect(() => {
    const current = locale();
    if (!isServer && typeof document !== "undefined") {
      document.documentElement.lang = current;
    }
  });

  const value: LocaleContextValue = {
    locale,
    setLocale,
    t: (text) => text[locale()],
  };

  return <LocaleContext.Provider value={value}>{props.children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
