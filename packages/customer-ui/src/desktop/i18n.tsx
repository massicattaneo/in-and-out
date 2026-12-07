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
    careers: { es: "Trabaja con nosotros", en: "Work with us" },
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
    packDiscount: { es: "Descuento por bono", en: "Pack discount" },
    appliedPackBadge: { es: "Bono aplicado automáticamente", en: "Auto-applied pack" },
    totalToPay: { es: "Total", en: "Total" },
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
      beautyParty: { es: "Beauty Party", en: "Beauty Party" },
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
    viewAll: { es: "Ver todas las novedades", en: "View all news" },
    bookOrAdd: { es: "Añadir promo", en: "Claim offer" },
    promoBadge: { es: "Promo", en: "Offer" },
    promoMonthlyBadge: { es: "Promo del mes", en: "Monthly offer" },
    newsBadge: { es: "Novedad", en: "New in" },
    readMore: { es: "Leer más", en: "Read more" },
    viewPromo: { es: "Ver promo", en: "View offer" },
    validUntil: { es: "Hasta", en: "Until" },
    closeModal: { es: "Cerrar", en: "Close" },
    exploreTreatments: { es: "Explorar tratamientos", en: "Explore treatments" },
    bookAppointment: { es: "Reservar cita", en: "Book appointment" },
  },
  newsPage: {
    seoTitle: {
      es: "Novedades y Actualidad | In&Out Belleza Málaga",
      en: "News & Launches | In&Out Belleza Málaga",
    },
    seoDesc: {
      es: "Descubre todos los lanzamientos, nuevos tratamientos, premios y novedades de nuestros centros de belleza en Málaga.",
      en: "Explore all treatment launches, studio updates, press highlights, and news across our Málaga beauty studios.",
    },
    eyebrow: { es: "Actualidad In&Out", en: "Studio updates" },
    title: { es: "Todas las novedades", en: "All news & arrivals" },
    subtitle: {
      es: "Lanzamientos de cabina, nuevos protocolos, eventos y todo lo que ocurre en nuestros 3 centros de Málaga.",
      en: "Treatment launches, new beauty protocols, studio openings, and highlights from our 3 Málaga centers.",
    },
    breadcrumb: { es: "Novedades", en: "News" },
    countSingle: { es: "novedad", en: "update" },
    countPlural: { es: "novedades", en: "updates" },
    loadingInitial: { es: "Cargando novedades...", en: "Loading news..." },
    loadingMore: { es: "Cargando más novedades...", en: "Loading more news..." },
    loadMore: { es: "Cargar más novedades", en: "Load more news" },
    endOfList: {
      es: "Has llegado al final de todas nuestras novedades.",
      en: "You've reached the end of all studio news.",
    },
    emptyTitle: { es: "No hay novedades disponibles", en: "No news available yet" },
    emptyDesc: {
      es: "Vuelve pronto para descubrir nuestros próximos lanzamientos en Málaga.",
      en: "Check back soon for upcoming studio launches in Málaga.",
    },
    error: {
      es: "No pudimos cargar las novedades en este momento.",
      en: "We couldn't load the news right now.",
    },
    retry: { es: "Reintentar", en: "Retry" },
    backToNews: { es: "Volver a novedades", en: "Back to news" },
    relatedEyebrow: { es: "Sigue leyendo", en: "Keep reading" },
    relatedTitle: { es: "Más novedades", en: "More studio news" },
    notFoundTitle: { es: "Novedad no encontrada", en: "Article not found" },
    notFoundDesc: {
      es: "Esta novedad no existe o ya no está disponible.",
      en: "This news article does not exist or is no longer available.",
    },
    loadingDetail: { es: "Cargando novedad...", en: "Loading article..." },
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
  giftPage: {
    seoTitle: {
      es: "Crea tu Tarjeta Regalo | In&Out Belleza Málaga",
      en: "Create Your Gift Card | In&Out Belleza Málaga",
    },
    seoDesc: {
      es: "Diseña una tarjeta regalo personalizada con tratamientos de belleza o cheque regalo desde 50 € y PDF digital inmediato.",
      en: "Design a personalized beauty gift card with treatments or flexible credit from €50 and instant digital PDF.",
    },
    heroBadge: {
      es: "Regala Belleza · Entrega digital inmediata",
      en: "Gift Beauty · Instant digital delivery",
    },
    heroTitle: {
      es: "Crea tu tarjeta regalo",
      en: "Create your gift card",
    },
    heroSubtitle: {
      es: "Bienvenido a nuestro estudio de regalos personalizados. Elige un cheque regalo, añade uno o más tratamientos y previsualiza tu tarjeta en PDF al instante.",
      en: "Welcome to our personalized gift studio. Choose a gift credit, add one or more treatments, and preview your custom PDF card instantly.",
    },
    pillPdf: { es: "PDF renovado listo para imprimir", en: "Refreshed print-ready PDF" },
    pillQr: { es: "QR canjeable online", en: "Redeemable QR code" },
    pillValid: { es: "Válida 1 año en 3 centros", en: "Valid 1 year across 3 studios" },
    step1Num: { es: "Paso 1", en: "Step 1" },
    step1Title: {
      es: "Elige tratamientos o cheque regalo",
      en: "Choose treatments or gift credit",
    },
    step1Desc: {
      es: "Puedes regalar saldo flexible desde 50 €, tratamientos específicos o combinar ambos.",
      en: "Gift flexible balance from €50, specific treatments, or combine both.",
    },
    creditLabel: { es: "Cheque regalo", en: "Gift credit" },
    creditNone: { es: "Ninguno", en: "None" },
    treatmentsLabel: { es: "Añadir tratamientos", en: "Add treatments" },
    treatmentsSearchPlaceholder: {
      es: "Buscar por nombre o categoría (ej. Indiba, Hilo, Facial...)",
      en: "Search by name or category (e.g. Indiba, Threading, Facial...)",
    },
    addTreatment: { es: "Añadir", en: "Add" },
    selectedTreatmentsTitle: { es: "Tratamientos incluidos", en: "Included treatments" },
    noTreatmentsSelected: {
      es: "Aún no has añadido tratamientos. Elige alguno de la lista o selecciona un cheque regalo arriba.",
      en: "No treatments added yet. Pick any from the catalog or select a gift credit above.",
    },
    giftPriceLabel: { es: "Precio del regalo", en: "Gift total" },
    nextStep: { es: "Siguiente", en: "Next" },
    prevStep: { es: "Atrás", en: "Back" },
    editStep: { es: "Editar", en: "Edit" },
    step2Num: { es: "Paso 2", en: "Step 2" },
    step2Title: { es: "¿Para quién es?", en: "Who is it for?" },
    step2Desc: {
      es: "Personaliza la portada de la tarjeta regalo y su PDF.",
      en: "Personalize the front of the gift card and PDF.",
    },
    recipientNameLabel: { es: "Nombre del destinatario", en: "Recipient name" },
    recipientNamePlaceholder: {
      es: "Este nombre aparecerá en el regalo (ej. Lucía Fernández)",
      en: "This name will appear on the gift (e.g. Lucia Fernandez)",
    },
    dedicationLabel: {
      es: "Dedicatoria personal (opcional)",
      en: "Personal dedication (optional)",
    },
    dedicationPlaceholder: {
      es: "Escribe un mensaje especial para acompañar tu regalo...",
      en: "Write a short personal message for your gift...",
    },
    step3Num: { es: "Paso 3", en: "Step 3" },
    step3Title: {
      es: "Avance de la tarjeta regalo y PDF",
      en: "Gift card & PDF preview",
    },
    step3Desc: {
      es: "Revisa todas las páginas de tu regalo antes de añadirlo a la cesta.",
      en: "Review every page of your gift card before adding it to your bag.",
    },
    tabCardPreview: { es: "Vista interactiva", en: "Interactive preview" },
    tabPdfPreview: { es: "Documento PDF real", en: "Live PDF document" },
    pageCounterPrefix: { es: "Página", en: "Page" },
    pageCounterOf: { es: "de", en: "of" },
    openPdfNewTab: { es: "Abrir PDF en otra pestaña", en: "Open PDF in new tab" },
    downloadPdf: { es: "Descargar avance PDF", en: "Download PDF preview" },
    addGiftToCart: { es: "Añadir a la cesta", en: "Add to bag" },
    addedSuccessToast: {
      es: "Tarjeta regalo añadida a tu cesta",
      en: "Gift card added to your bag",
    },
    livePreviewBadge: { es: "Vista previa en vivo", en: "Live preview" },
    defaultRecipient: { es: "Alguien especial", en: "Someone special" },
    defaultDedication: {
      es: "Un momento pensado exclusivamente para ti en nuestros centros de Málaga.",
      en: "A calm moment crafted exclusively for you in our Málaga studios.",
    },
    coverTagline: { es: "REGALA BELLEZA EN MÁLAGA", en: "BEAUTY GIFT EXPERIENCE" },
    scanToRedeem: { es: "Escanea para canjear", en: "Scan to redeem" },
    openGiftLink: { es: "Descúbrela pinchando aquí →", en: "Open your gift card →" },
    creditCardSubtitle: {
      es: "Canjeable en tratamientos y cosmética en Salitre, Buenaventura y Puertanueva.",
      en: "Redeemable for treatments and skincare at Salitre, Buenaventura, and Puertanueva.",
    },
    sessionSingle: { es: "sesión", en: "session" },
    sessionPlural: { es: "sesiones", en: "sessions" },
    includesLabel: { es: "Incluye", en: "Includes" },
    emptyPreviewHint: {
      es: "Elige un cheque regalo o un tratamiento en el Paso 1 para ver tu tarjeta tomar forma.",
      en: "Select a gift credit or treatment in Step 1 to see your card take shape.",
    },
    howItWorksTitle: { es: "Cómo funciona tu regalo", en: "How your gift works" },
    how1Title: { es: "1. Personalízalo a tu gusto", en: "1. Tailor it your way" },
    how1Desc: {
      es: "Combina uno o varios tratamientos concretos con un cheque regalo flexible desde 50 €.",
      en: "Combine specific treatments with a flexible gift credit starting from €50.",
    },
    how2Title: { es: "2. PDF renovado al instante", en: "2. Instant refreshed PDF" },
    how2Desc: {
      es: "Previsualiza el PDF con QR único y dedicatoria listo para enviar por WhatsApp, email o imprimir.",
      en: "Preview the PDF with a unique QR code ready to share digitally or print at home.",
    },
    how3Title: { es: "3. Reserva fácil con QR", en: "3. Easy QR redemption" },
    how3Desc: {
      es: "El destinatario escanea el QR para ver sus tratamientos disponibles y reservar cita online.",
      en: "Your recipient scans the QR to view included services and book online anytime.",
    },
    cartPreviewPdf: { es: "Ver PDF", en: "Preview PDF" },
    cartGiftPrefix: { es: "Regalo para", en: "Gift for" },
    cartCreditLabel: { es: "Cheque", en: "Credit" },
  },
  giftCardPage: {
    seoTitle: {
      es: "Tu Tarjeta Regalo | In&Out Belleza Málaga",
      en: "Your Gift Card | In&Out Belleza Málaga",
    },
    loading: { es: "Cargando tu tarjeta regalo...", en: "Loading your gift card..." },
    notReadyTitle: {
      es: "Este regalo aún no ha sido completado",
      en: "This gift card has not been completed yet",
    },
    notReadyDesc: {
      es: "Si acabas de realizar la compra, espera unos instantes o revisa tu cesta. También puedes crear una nueva tarjeta regalo personalizada.",
      en: "If you just completed your purchase, give it a moment or check your bag. You can also create a new personalized gift card.",
    },
    goToCart: { es: "Ir a la cesta", en: "Go to bag" },
    createNewGift: { es: "Crear tarjeta regalo", en: "Create gift card" },
    congratsPrefix: { es: "¡Enhorabuena,", en: "Congratulations," },
    receivedSubtitle: {
      es: "Has recibido una tarjeta regalo de belleza en Málaga y ya puedes disfrutarla.",
      en: "You have received a Málaga beauty gift card and it is ready to enjoy.",
    },
    includedTreatmentsTitle: { es: "Tus tratamientos incluidos", en: "Your included treatments" },
    alreadyUsedBadge: {
      es: "Ya has usado los tratamientos",
      en: "Treatments already redeemed",
    },
    availableBadge: { es: "Disponible para disfrutar", en: "Ready to redeem" },
    bookAppointment: { es: "Reservar cita", en: "Book appointment" },
    viewDetails: { es: "Ver detalles", en: "View details" },
    creditCardTitle: { es: "Cheque regalo", en: "Gift credit" },
    creditUsedBadge: {
      es: "Ya has rescatado el cheque",
      en: "Gift credit already redeemed",
    },
    creditAvailableBadge: {
      es: "Saldo disponible en centro",
      en: "Balance ready in-studio",
    },
    ourCentersTitle: { es: "Nuestros centros en Málaga", en: "Our Málaga studios" },
    ourCentersSubtitle: {
      es: "Presenta tu tarjeta regalo o reserva online en cualquiera de nuestras 3 ubicaciones.",
      en: "Show your gift card or book online at any of our 3 Málaga locations.",
    },
  },
  bonusesPage: {
    seoTitle: {
      es: "Bonos de tratamientos | In&Out Belleza Málaga",
      en: "Treatment Packs | In&Out Belleza Málaga",
    },
    seoDesc: {
      es: "Descubre nuestros bonos de sesiones en depilación con hilo, Indiba, Biologique Recherche, Natura Bissé, LPG y faciales con ahorro garantizado en Málaga.",
      en: "Explore our multi-session treatment packs for eyebrow threading, Indiba, Biologique Recherche, Natura Bissé, LPG, and facials across Málaga.",
    },
    eyebrow: {
      es: "Bonos de sesiones · Ahorro en tus rituales",
      en: "Multi-session packs · Save on your rituals",
    },
    title: {
      es: "Bonos de belleza",
      en: "Treatment packs",
    },
    subtitle: {
      es: "Packs de sesiones pensados para mantener la continuidad de tus tratamientos favoritos con un precio especial en nuestros 3 centros.",
      en: "Curated multi-session packs designed to keep your favorite rituals consistent with special bundle pricing across our 3 Málaga studios.",
    },
    availableBadge: { es: "bonos disponibles", en: "packs available" },
    validBadge: {
      es: "Válidos en Salitre · Buenaventura · Puertanueva",
      en: "Valid at Salitre · Buenaventura · Puertanueva",
    },
    searchPlaceholder: {
      es: "Buscar bono o tratamiento (ej. Indiba, Hilo, Kobido, LPG...)",
      en: "Search pack or treatment (e.g. Indiba, Threading, Kobido, LPG...)",
    },
    allFilter: { es: "Todos", en: "All" },
    sessionSingle: { es: "sesión", en: "session" },
    sessionPlural: { es: "sesiones", en: "sessions" },
    perSession: { es: "sesión", en: "session" },
    saveLabel: { es: "Ahorras", en: "Save" },
    includesLabel: { es: "Incluye", en: "Includes" },
    readMore: { es: "Ver descripción completa", en: "Read full description" },
    readLess: { es: "Mostrar menos", en: "Show less" },
    addToCart: { es: "Añadir bono", en: "Add pack" },
    added: { es: "En tu cesta", en: "In bag" },
    loading: { es: "Cargando bonos...", en: "Loading treatment packs..." },
    error: {
      es: "No pudimos cargar los bonos en este momento.",
      en: "We couldn't load treatment packs right now.",
    },
    retry: { es: "Reintentar", en: "Retry" },
    empty: {
      es: "No hay bonos que coincidan con tu búsqueda.",
      en: "No treatment packs match your search.",
    },
    resetFilters: { es: "Ver todos los bonos", en: "View all packs" },
    giftCtaEyebrow: { es: "¿Quieres regalarlo?", en: "Sending a gift?" },
    giftCtaTitle: {
      es: "Crea una tarjeta regalo personalizada con PDF al instante",
      en: "Create a personalized gift card with instant PDF delivery",
    },
    giftCtaSubtitle: {
      es: "Combina cualquier tratamiento o cheque regalo desde 50 € con dedicatoria y código QR canjeable.",
      en: "Combine specific treatments or flexible credit from €50 with a personal dedication and redeemable QR code.",
    },
    giftCtaButton: { es: "Ir a Tarjetas Regalo", en: "Create Gift Card" },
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
    viewAllCta: { es: "Ver toda la tienda", en: "Explore full boutique" },
    brandsLabel: { es: "Firmas oficiales", en: "Authorized partners" },
    addToCart: { es: "Añadir", en: "Add to bag" },
    added: { es: "En tu cesta", en: "In bag" },
  },
  productsPage: {
    seoTitle: {
      es: "Tienda Online de Cosmética | In&Out Belleza Málaga",
      en: "Skincare Boutique | In&Out Belleza Málaga",
    },
    seoDesc: {
      es: "Descubre nuestra tienda de cosmética profesional en Málaga: Biologique Recherche, Natura Bissé, Ancient and Brave, Matriskin, Comfort Zone y más.",
      en: "Explore our professional skincare boutique in Málaga: Biologique Recherche, Natura Bissé, Ancient and Brave, Matriskin, Comfort Zone, and more.",
    },
    eyebrow: { es: "Tienda Online", en: "Online Boutique" },
    title: { es: "Productos cosméticos", en: "Skincare boutique" },
    subtitle: {
      es: "Descubre los productos más vendidos en cabina y explora cada firma profesional en detalle.",
      en: "Discover our studio bestsellers and browse every professional skincare brand in detail.",
    },
    productsCount: { es: "productos", en: "products" },
    bestSellersEyebrow: { es: "Top ventas en cabina", en: "Studio favorites" },
    bestSellersTitle: { es: "Los 5 más vendidos", en: "Top 5 best sellers" },
    bestSellersSubtitle: {
      es: "Las fórmulas cosméticas más elegidas por nuestras clientas en Málaga.",
      en: "The skincare essentials most chosen by our Málaga studio clients.",
    },
    bestSellerBadge: { es: "Top", en: "Top" },
    brandsSectionEyebrow: { es: "Firmas oficiales", en: "Authorized brands" },
    brandsSectionTitle: { es: "Explorar por firma", en: "Browse by brand" },
    brandsSectionSubtitle: {
      es: "Elige una firma cosmética para ver todo su catálogo de productos disponibles.",
      en: "Select a skincare brand to open its dedicated catalog page.",
    },
    viewBrand: { es: "Ver firma", en: "View brand" },
    backToShop: { es: "Volver a productos", en: "Back to products" },
    allFilter: { es: "Todas las firmas", en: "All brands" },
    allCategoriesFilter: { es: "Todos", en: "All" },
    searchPlaceholder: {
      es: "Buscar producto o categoría (ej. P50, crema, sérum...)",
      en: "Search product or category (e.g. P50, cream, serum...)",
    },
    inPromo: { es: "en promo", en: "on offer" },
    membersOnlyBadge: { es: "Precios para clientas", en: "Members-only prices" },
    priceMembersOnly: {
      es: "Precio exclusivo para clientas registradas",
      en: "Exclusive pricing for registered clients",
    },
    signInForPrice: { es: "Consultar precio", en: "Sign in for price" },
    signInForPriceDesc: {
      es: "Por política oficial de la firma, inicia sesión o crea tu cuenta para consultar los precios y comprar online.",
      en: "Per official brand guidelines, sign in or create an account to view prices and shop online.",
    },
    signInCta: { es: "Iniciar sesión para ver precios", en: "Sign in to view prices" },
    priceConsultOnly: { es: "Precio a consultar", en: "Price on request" },
    brandNotFoundTitle: { es: "Firma no encontrada", en: "Brand not found" },
    brandNotFoundDesc: {
      es: "Esta firma no existe o no tiene productos disponibles en este momento.",
      en: "This brand does not exist or has no active products right now.",
    },
    productNotFoundTitle: { es: "Producto no encontrado", en: "Product not found" },
    productNotFoundDesc: {
      es: "Este producto no está disponible o ha cambiado de URL.",
      en: "This product is unavailable or its link has changed.",
    },
    defaultProductDesc: {
      es: "Cosmética profesional seleccionada por nuestras especialistas en cabina en Málaga.",
      en: "Professional skincare curated by our estheticians in Málaga.",
    },
    brandLabel: { es: "Firma", en: "Brand" },
    categoryLabel: { es: "Categoría", en: "Category" },
    quantityLabel: { es: "Formato", en: "Size" },
    availabilityLabel: { es: "Disponibilidad", en: "Availability" },
    inStockOnline: {
      es: "Disponible online y en centros",
      en: "Available online & in-studio",
    },
    relatedEyebrow: { es: "También de esta firma", en: "More from this brand" },
    relatedTitle: { es: "Productos relacionados", en: "Related products" },
    loading: { es: "Cargando catálogo de productos...", en: "Loading skincare boutique..." },
    error: {
      es: "No pudimos cargar los productos en este momento.",
      en: "We couldn't load products right now.",
    },
    retry: { es: "Reintentar", en: "Retry" },
    empty: { es: "No hay productos en esta selección.", en: "No products in this selection." },
    resetFilters: { es: "Ver todos", en: "Show all" },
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
  partiesPage: {
    seoTitle: {
      es: "Beauty Parties en Málaga | In&Out Belleza",
      en: "Beauty Parties in Málaga | In&Out Belleza",
    },
    seoDesc: {
      es: "Reserva tu Beauty Party privada en nuestros centros de Málaga: packs de manicura, faciales, diseño de cejas y presoterapia en cabina exclusiva.",
      en: "Book a private Beauty Party at our Málaga studios: tailored packages with manicures, facials, brow design, and pressotherapy in an exclusive suite.",
    },
    eyebrow: { es: "Experiencias Privadas · Málaga", en: "Private Experiences · Málaga" },
    title: { es: "Beauty Parties", en: "Beauty Parties" },
    subtitle: {
      es: "Celebra cumpleaños, despedidas o planes entre amigas con nuestros packs de belleza en cabina privada.",
      en: "Celebrate birthdays, bridal mornings, or special get-togethers with curated beauty packages in a private studio suite.",
    },
    availableBadge: { es: "packs disponibles", en: "packages available" },
    studiosBadge: {
      es: "Salitre · Buenaventura · Puertanueva",
      en: "Salitre · Buenaventura · Puertanueva",
    },
    highlights: [
      {
        title: { es: "Cabina en exclusiva", en: "Exclusive private suite" },
        desc: {
          es: "Espacio reservado para tu grupo con atención dedicada de nuestro equipo.",
          en: "Dedicated private studio space reserved exclusively for your group.",
        },
      },
      {
        title: { es: "Rituales a elegir", en: "Curated beauty rituals" },
        desc: {
          es: "Desde automaquillaje y manicura hasta faciales, cejas con hilo y presoterapia.",
          en: "From self-makeup and manicures to facials, brow threading, and pressotherapy.",
        },
      },
      {
        title: { es: "Celebración a medida", en: "Tailored celebration" },
        desc: {
          es: "Ideal para cumpleaños, despedidas de soltera o eventos de equipo en Málaga.",
          en: "Ideal for birthdays, hen mornings, or team celebrations in Málaga.",
        },
      },
    ],
    searchPlaceholder: {
      es: "Buscar pack o tratamiento incluido (manicura, cejas, facial...)",
      en: "Search package or included ritual (manicure, brows, facial...)",
    },
    includesLabel: { es: "Qué incluye", en: "What's included" },
    includesDetailTitle: {
      es: "Rituales incluidos en este pack",
      en: "Rituals included in this package",
    },
    includedSingle: { es: "ritual", en: "ritual" },
    includedPlural: { es: "rituales", en: "rituals" },
    moreIncluded: { es: "rituales más", en: "more rituals" },
    perGuest: { es: "por persona", en: "per guest" },
    perGuestShort: { es: "persona", en: "guest" },
    pricePerGuestLabel: { es: "Precio por persona", en: "Price per guest" },
    formatLabel: { es: "Modalidad", en: "Setting" },
    formatValue: { es: "Cabina privada en exclusiva", en: "Exclusive private suite" },
    groupNote: {
      es: "Añade una plaza por cada invitada o consúltanos para grupos a medida.",
      en: "Add one spot per guest or contact our studios for custom group arrangements.",
    },
    detailIntro: {
      es: "Disfruta de una experiencia privada en nuestros centros de Málaga con diagnóstico y rituales personalizados para todo el grupo.",
      en: "Enjoy a private beauty experience at our Málaga studios with tailored rituals and dedicated care for your entire group.",
    },
    viewDetail: { es: "Ver detalle", en: "View details" },
    addToCart: { es: "Añadir pack", en: "Add package" },
    added: { es: "En tu cesta", en: "In your bag" },
    requestEvent: { es: "Consultar centros", en: "View studios" },
    relatedEyebrow: { es: "Más experiencias privadas", en: "More private experiences" },
    relatedTitle: { es: "Otros packs Beauty Party", en: "Other Beauty Party packages" },
    viewAll: { es: "Ver todos los packs", en: "View all packages" },
    notFoundTitle: { es: "Pack no encontrado", en: "Package not found" },
    notFoundDesc: {
      es: "Este pack de Beauty Party no está disponible o su enlace ha cambiado.",
      en: "This Beauty Party package is unavailable or its link has changed.",
    },
    backToParties: { es: "Volver a Beauty Parties", en: "Back to Beauty Parties" },
    customCtaEyebrow: { es: "Eventos & Regalos", en: "Events & Gifting" },
    customCtaTitle: {
      es: "¿Organizas una celebración a medida?",
      en: "Planning a bespoke celebration?",
    },
    customCtaSubtitle: {
      es: "Contacta con tu centro más cercano o regala una experiencia personalizada con nuestra tarjeta regalo.",
      en: "Reach out to your nearest Málaga studio or surprise someone with a customizable beauty gift card.",
    },
    contactStudiosButton: { es: "Ver nuestros centros", en: "Explore our studios" },
    giftCtaButton: { es: "Crear tarjeta regalo", en: "Create a gift card" },
    loading: { es: "Cargando Beauty Parties...", en: "Loading Beauty Parties..." },
    error: {
      es: "No pudimos cargar los packs de Beauty Parties en este momento.",
      en: "We couldn't load Beauty Parties right now.",
    },
    retry: { es: "Reintentar", en: "Retry" },
    empty: {
      es: "No encontramos ningún pack con esa búsqueda.",
      en: "No Beauty Party packages match your search.",
    },
    resetFilters: { es: "Ver todos los packs", en: "Show all packages" },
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
  auth: {
    seoTitle: {
      es: "Acceso y registro de clientas | In&Out Belleza",
      en: "Client Sign In & Register | In&Out Belleza",
    },
    seoDescription: {
      es: "Accede a tu cuenta de In&Out Belleza con código por email, contraseña o Google y Apple.",
      en: "Sign in to your In&Out Belleza account with an email code, password, or Google and Apple.",
    },
    eyebrow: {
      es: "Área de Clientas · 3 Centros en Málaga",
      en: "Client Portal · 3 Málaga Studios",
    },
    title: {
      es: "Tu belleza, siempre sincronizada",
      en: "Your beauty rituals, always in sync",
    },
    subtitle: {
      es: "Consulta tus citas, bonos activos y pedidos desde cualquier centro.",
      en: "Manage appointments, active treatment packs, and orders across every studio.",
    },
    legacyBannerTitle: {
      es: "¿Ya tienes ficha en nuestros centros?",
      en: "Already a studio client?",
    },
    legacyBannerBody: {
      es: "Accede con un código por email usando tu correo habitual para vincular automáticamente tu historial de citas, bonos y pedidos.",
      en: "Sign in with a one-time email code using your usual email to automatically link your bookings, packs, and orders.",
    },
    tabs: {
      otp: { es: "Código Email", en: "Email code" },
      password: { es: "Contraseña", en: "Password" },
      register: { es: "Crear cuenta", en: "Create account" },
    },
    emailLabel: { es: "Correo electrónico", en: "Email address" },
    emailPlaceholder: { es: "nombre@correo.com", en: "name@email.com" },
    passwordLabel: { es: "Contraseña", en: "Password" },
    passwordPlaceholder: { es: "Mínimo 8 caracteres", en: "Minimum 8 characters" },
    newPasswordLabel: { es: "Nueva contraseña", en: "New password" },
    nameLabel: { es: "Nombre", en: "First name" },
    surnameLabel: { es: "Apellidos", en: "Last name" },
    phoneLabel: { es: "Teléfono / WhatsApp", en: "Phone / WhatsApp" },
    otpLabel: { es: "Código de 6 dígitos", en: "6-digit code" },
    otpPlaceholder: { es: "123456", en: "123456" },
    sendOtpButton: { es: "Enviar código a mi email", en: "Send sign-in code" },
    verifyOtpButton: { es: "Verificar y entrar", en: "Verify & sign in" },
    resendOtpButton: { es: "Reenviar código", en: "Resend code" },
    changeEmailButton: { es: "Usar otro email", en: "Use another email" },
    otpSentNotice: {
      es: "Hemos enviado un código de 6 dígitos a",
      en: "We sent a 6-digit code to",
    },
    signInPasswordButton: { es: "Entrar con contraseña", en: "Sign in with password" },
    forgotPasswordLink: {
      es: "¿Olvidaste o aún no creaste tu contraseña?",
      en: "Forgot or need to set a password?",
    },
    backToPasswordLogin: { es: "Volver a iniciar sesión", en: "Back to password sign in" },
    sendResetOtpButton: { es: "Enviar código de recuperación", en: "Send recovery code" },
    confirmResetButton: { es: "Guardar contraseña y continuar", en: "Save password & continue" },
    resetSuccessNotice: {
      es: "Contraseña actualizada. Ya puedes acceder con tu email y nueva contraseña.",
      en: "Password updated. You can now sign in with your email and new password.",
    },
    privacyConsent: {
      es: "Acepto la política de privacidad y el tratamiento de mis datos para gestionar mis citas.",
      en: "I accept the privacy policy and data processing for booking management.",
    },
    createAccountButton: { es: "Crear mi cuenta", en: "Create my account" },
    socialDivider: { es: "O continúa con", en: "Or continue with" },
    continueWithGoogle: { es: "Continuar con Google", en: "Continue with Google" },
    continueWithApple: { es: "Continuar con Apple", en: "Continue with Apple" },
    alreadySignedInTitle: { es: "Sesión iniciada", en: "You are signed in" },
    goToAccount: { es: "Ir a Mi Cuenta", en: "Go to My Account" },
    signOut: { es: "Cerrar sesión", en: "Sign out" },
    benefits: [
      {
        title: { es: "Cuenta única en 3 centros", en: "One account across 3 studios" },
        desc: {
          es: "Salitre, Buenaventura y Puerta del Mar conectados en tiempo real.",
          en: "Salitre, Buenaventura, and Puerta del Mar connected in real time.",
        },
      },
      {
        title: { es: "Tus bonos siempre disponibles", en: "Your packs always ready" },
        desc: {
          es: "Consulta sesiones restantes y descuentos automáticos al instante.",
          en: "Check remaining sessions and automatic pack discounts anytime.",
        },
      },
      {
        title: { es: "Acceso seguro sin fricciones", en: "Effortless secure access" },
        desc: {
          es: "Elige entre código instantáneo por email, contraseña o acceso social.",
          en: "Choose instant email code, password, or social sign in.",
        },
      },
    ],
    errors: {
      invalidEmail: {
        es: "Introduce un correo electrónico válido.",
        en: "Enter a valid email address.",
      },
      invalidPassword: {
        es: "La contraseña debe tener al menos 8 caracteres.",
        en: "Password must be at least 8 characters.",
      },
      invalidName: { es: "Introduce tu nombre.", en: "Enter your first name." },
      privacyRequired: {
        es: "Debes aceptar la política de privacidad para registrarte.",
        en: "Please accept the privacy policy to register.",
      },
      invalidOtp: { es: "Introduce el código de 6 dígitos.", en: "Enter the 6-digit code." },
      legacyAccountExists: {
        es: "Ya existe una ficha con este email. Accede con Código Email o restablece tu contraseña para activarla.",
        en: "An account already exists with this email. Sign in with an email code or reset your password to activate it.",
      },
      generic: {
        es: "No pudimos completar la solicitud. Revisa tus datos e inténtalo de nuevo.",
        en: "We couldn't complete your request. Please verify your details and try again.",
      },
    },
  },
  account: {
    seoTitle: {
      es: "Mi Cuenta | In&Out Belleza",
      en: "My Account | In&Out Belleza",
    },
    seoDescription: {
      es: "Consulta tus citas, bonos de tratamientos, pedidos y preferencias de perfil en In&Out Belleza.",
      en: "View your bookings, treatment packs, orders, and profile preferences at In&Out Belleza.",
    },
    greeting: { es: "Hola,", en: "Hello," },
    verifiedBadge: { es: "Email verificado", en: "Email verified" },
    unverifiedBadge: { es: "Email pendiente de verificar", en: "Email verification pending" },
    legacyLinkedBadge: { es: "Historial de centros vinculado", en: "Studio history linked" },
    verifyNowButton: { es: "Verificar email ahora", en: "Verify email now" },
    verifyOtpPrompt: { es: "Código enviado a tu email", en: "Code sent to your email" },
    verifyConfirmButton: { es: "Confirmar código", en: "Confirm code" },
    tabs: {
      bookings: { es: "Citas", en: "Appointments" },
      pastBookings: { es: "Citas pasadas", en: "Past appointments" },
      bonuses: { es: "Mis bonos", en: "My packs" },
      orders: { es: "Pedidos", en: "Orders" },
      profile: { es: "Perfil", en: "Profile" },
    },
    loadingOverview: { es: "Cargando tu historial...", en: "Loading your studio history..." },
    noBookings: {
      es: "No tienes próximas citas programadas.",
      en: "You have no upcoming appointments scheduled.",
    },
    noPastBookings: {
      es: "Todavía no tienes citas pasadas registradas.",
      en: "You don't have any past appointments recorded yet.",
    },
    bookNowCta: { es: "Reservar cita", en: "Book appointment" },
    noBonuses: {
      es: "No tienes bonos activos en este momento.",
      en: "You don't have any treatment packs yet.",
    },
    noOrders: {
      es: "Todavía no hay pedidos registrados.",
      en: "No orders found yet.",
    },
    exploreTreatments: { es: "Explorar tratamientos", en: "Explore treatments" },
    exploreBonuses: { es: "Ver bonos disponibles", en: "Browse packs" },
    exploreGifts: { es: "Regalar belleza", en: "Gift beauty" },
    remainingSessions: { es: "sesiones restantes", en: "sessions left" },
    creditBalance: { es: "Saldo disponible", en: "Available credit" },
    packCompleted: { es: "Completado", en: "Completed" },
    packActive: { es: "Activo", en: "Active" },
    orderPaid: { es: "Pagado", en: "Paid" },
    orderPending: { es: "Pendiente", en: "Pending" },
    viewGiftCard: { es: "Ver tarjeta regalo", en: "View gift card" },
    profileTitle: { es: "Datos personales y preferencias", en: "Personal details & preferences" },
    preferredLocaleLabel: { es: "Idioma preferido", en: "Preferred language" },
    bookReminderLabel: { es: "Recordatorios de cita", en: "Booking reminders" },
    promotionsLabel: { es: "Promociones y novedades", en: "Offers & studio news" },
    channelEmail: { es: "Email", en: "Email" },
    channelPush: { es: "Notificación Push", en: "Push notification" },
    channelNone: { es: "No recibir", en: "None" },
    saveProfileButton: { es: "Guardar cambios", en: "Save changes" },
    profileSavedNotice: {
      es: "Perfil actualizado correctamente.",
      en: "Profile updated successfully.",
    },
    cancelBookingButton: { es: "Cancelar cita", en: "Cancel booking" },
    cancelAdminOnlyHint: {
      es: "Reservada en centro · llámanos para cambios",
      en: "Studio booking · contact studio to change",
    },
    cancelModalTitle: {
      es: "¿Cancelar esta cita?",
      en: "Cancel this appointment?",
    },
    cancelModalSubtitle: {
      es: "Esta acción liberará tu franja horaria de inmediato. Si lo deseas, puedes contarnos brevemente el motivo.",
      en: "This will release your time slot right away. If you'd like, you can briefly tell us why.",
    },
    cancelReasonLabel: {
      es: "Motivo de la cancelación (opcional)",
      en: "Cancellation reason (optional)",
    },
    cancelReasonPlaceholder: {
      es: "Ej. Me ha surgido un imprevisto y reservaré otro día...",
      en: "E.g. Something came up and I'll rebook for another day...",
    },
    cancelConfirmButton: { es: "Confirmar cancelación", en: "Confirm cancellation" },
    cancelCancellingButton: { es: "Cancelando...", en: "Cancelling..." },
    cancelKeepButton: { es: "Mantener cita", en: "Keep appointment" },
    cancelSuccessNotice: {
      es: "Tu cita ha sido cancelada correctamente.",
      en: "Your appointment has been cancelled.",
    },
    cancelErrorNotice: {
      es: "No se pudo cancelar la cita. Inténtalo de nuevo o contacta con tu centro.",
      en: "Could not cancel the appointment. Please try again or contact your studio.",
    },
    signInRequiredTitle: { es: "Accede a tu área privada", en: "Sign in to your account" },
    signInRequiredDesc: {
      es: "Inicia sesión para consultar tus citas, bonos y pedidos en los 3 centros.",
      en: "Sign in to view your bookings, treatment packs, and orders across all 3 studios.",
    },
    signInRequiredCta: { es: "Ir al acceso de clientas", en: "Go to client sign in" },
    upcomingReminderPrefix: { es: "Próxima cita:", en: "Next appointment:" },
    upcomingReminderToday: { es: "hoy", en: "today" },
    upcomingReminderTomorrow: { es: "mañana", en: "tomorrow" },
    upcomingReminderAction: { es: "Ver cita", en: "View" },
  },
  booking: {
    seoTitle: {
      es: "Reservar Cita Online | In&Out Belleza Málaga",
      en: "Book Appointment Online | In&Out Belleza Málaga",
    },
    seoDescription: {
      es: "Elige tus tratamientos, fecha, centro en Málaga y horario disponible en tiempo real.",
      en: "Choose your treatments, date, Málaga studio, and live available time slot.",
    },
    eyebrow: {
      es: "Reserva Online · Tiempo Real",
      en: "Online Booking · Live Availability",
    },
    title: {
      es: "Tu cita en menos de un minuto",
      en: "Book your ritual in under a minute",
    },
    subtitle: {
      es: "Combina uno o varios tratamientos, compara disponibilidad en nuestros 3 centros de Málaga y elige tu hora ideal.",
      en: "Combine one or more treatments, compare availability across our 3 Málaga studios, and pick your ideal time.",
    },
    step1Title: { es: "Elige tus tratamientos", en: "Choose your treatments" },
    step1Subtitle: {
      es: "Puedes añadir varios servicios para la misma cita",
      en: "You can combine multiple services in one visit",
    },
    step2Title: { es: "Centro y fecha", en: "Studio & date" },
    step2Subtitle: {
      es: "Disponibilidad calculada en tiempo real",
      en: "Calculated from live studio calendars",
    },
    step3Title: { es: "Elige tu horario", en: "Pick a time slot" },
    step3Subtitle: {
      es: "Horario oficial de Málaga (CET/CEST)",
      en: "Málaga local studio time (CET/CEST)",
    },
    searchPlaceholder: {
      es: "Buscar tratamiento (ej. hilo, Indiba, facial...)",
      en: "Search treatment (e.g. threading, Indiba, facial...)",
    },
    allCategories: { es: "Todos", en: "All" },
    popularHeading: { es: "Más solicitados", en: "Most requested" },
    catalogHeading: { es: "Catálogo completo", en: "Full menu" },
    searchResultsHeading: { es: "Resultados", en: "Results" },
    showAllTreatments: { es: "Ver todos los tratamientos", en: "View all treatments" },
    showPopularOnly: { es: "Ver solo más solicitados", en: "Show popular only" },
    repeatHeading: { es: "Repetir cita anterior", en: "Book again" },
    selectedTreatmentsLabel: { es: "Tu selección", en: "Selected" },
    editTreatments: { es: "Editar", en: "Edit" },
    doneEditingTreatments: { es: "Listo", en: "Done" },
    jumpToSchedule: { es: "Elegir centro y hora", en: "Pick studio & time" },
    addTreatment: { es: "Añadir", en: "Add" },
    addedTreatment: { es: "Añadido", en: "Added" },
    removeTreatmentAria: { es: "Quitar", en: "Remove" },
    clearAll: { es: "Vaciar", en: "Clear" },
    noSearchMatches: {
      es: "No encontramos tratamientos disponibles online con esa búsqueda.",
      en: "No online-bookable treatments matched your search.",
    },
    inStudioNoticeTitle: {
      es: "Este tratamiento se reserva directamente en centro",
      en: "This treatment is booked directly with our studio",
    },
    inStudioNoticeBody: {
      es: "Para ofrecerte un asesoramiento personalizado, llámanos o escríbenos por WhatsApp al centro que prefieras.",
      en: "For tailored scheduling, please call or WhatsApp your preferred studio directly.",
    },
    studioSubheading: { es: "Centro", en: "Studio" },
    dateSubheading: { es: "Fecha", en: "Date" },
    step2WaitingHint: {
      es: "Elige al menos un tratamiento arriba para consultar disponibilidad en nuestros centros.",
      en: "Choose at least one treatment above to check studio and date availability.",
    },
    step3WaitingHint: {
      es: "Selecciona tratamiento, centro y fecha para ver las horas libres.",
      en: "Select a treatment, studio, and date to view available times.",
    },
    ctaHintSelectTreatment: {
      es: "Añade al menos un tratamiento para empezar.",
      en: "Add at least one treatment to begin.",
    },
    ctaHintSelectSlot: {
      es: "Elige una hora disponible para continuar.",
      en: "Pick an available time slot to continue.",
    },
    todayLabel: { es: "Hoy", en: "Today" },
    tomorrowLabel: { es: "Mañana", en: "Tomorrow" },
    pickDateLabel: { es: "Otra fecha", en: "Pick date" },
    slotsCount: { es: "horarios", en: "slots" },
    slotSingle: { es: "horario", en: "slot" },
    centerClosed: { es: "Cerrado", en: "Closed" },
    centerFull: { es: "Completo", en: "Full" },
    autoSwitchedCenterNotice: {
      es: "Mostramos el centro con horarios libres para esta fecha:",
      en: "Switched to a studio with available times for this date:",
    },
    loadingSlots: { es: "Buscando horarios disponibles...", en: "Checking live availability..." },
    selectTreatmentFirst: {
      es: "Selecciona al menos un tratamiento para ver los horarios disponibles.",
      en: "Select at least one treatment to view available time slots.",
    },
    closedAllCenters: {
      es: "Nuestros centros permanecen cerrados en esta fecha. Prueba con otro día.",
      en: "Our studios are closed on this date. Please select another day.",
    },
    noSlotsDay: {
      es: "Estamos completos para esta fecha en el centro seleccionado.",
      en: "No open slots left on this date at the selected studio.",
    },
    tryOtherCenter: {
      es: "Hay horarios en otro centro",
      en: "Slots available at another studio",
    },
    tryNextDay: { es: "Probar siguiente día", en: "Try next day" },
    bookingDisabledTitle: {
      es: "Reserva online temporalmente pausada",
      en: "Online booking temporarily paused",
    },
    bookingDisabledBody: {
      es: "Por favor contacta con tu centro por teléfono para agendar tu cita.",
      en: "Please contact your preferred studio by phone to schedule your appointment.",
    },
    morningHeading: { es: "Mañana", en: "Morning" },
    afternoonHeading: { es: "Tarde", en: "Afternoon" },
    summaryTitle: { es: "Resumen de tu cita", en: "Appointment summary" },
    summaryEmpty: {
      es: "Elige tus tratamientos, fecha, centro y hora para preparar tu reserva.",
      en: "Select your treatments, date, studio, and time to prepare your booking.",
    },
    durationLabel: { es: "Duración estimada", en: "Estimated duration" },
    centerLabel: { es: "Centro", en: "Studio" },
    dateLabel: { es: "Fecha", en: "Date" },
    timeLabel: { es: "Horario", en: "Time" },
    notSelected: { es: "Pendiente", en: "Not selected" },
    estimatedTotal: { es: "Total estimado", en: "Estimated total" },
    payAtStudioNote: {
      es: "Sin pago por adelantado · Abonas en el centro tras tu servicio.",
      en: "No prepayment required · Pay at the studio after your visit.",
    },
    continueToBook: { es: "Continuar para reservar", en: "Continue to book" },
    confirmBookingCta: { es: "Confirmar cita", en: "Confirm appointment" },
    confirmingBooking: { es: "Confirmando cita...", en: "Confirming appointment..." },
    signedInReadyBadge: { es: "Sesión verificada", en: "Signed in" },
    bookingAsLabel: { es: "Reservando como", en: "Booking as" },
    confirmedTitle: {
      es: "¡Tu cita ha sido confirmada!",
      en: "Your appointment is confirmed!",
    },
    confirmedSubtitle: {
      es: "Hemos enviado los detalles y la invitación de calendario a",
      en: "We have sent the details and calendar invite to",
    },
    viewMyBookings: { es: "Ver mis citas", en: "View my bookings" },
    bookAnother: { es: "Hacer otra reserva", en: "Book another visit" },
    slotConflictError: {
      es: "Ese horario acaba de ocuparse. Por favor elige otra hora disponible.",
      en: "That time slot was just taken. Please pick another available time.",
    },
    confirmError: {
      es: "No pudimos confirmar tu cita en este momento. Inténtalo de nuevo.",
      en: "We couldn't confirm your appointment right now. Please try again.",
    },
    modalEyebrow: { es: "Último paso · Tu cuenta", en: "Final step · Your account" },
    modalTitle: {
      es: "Accede para guardar tu cita",
      en: "Sign in to complete your booking",
    },
    modalSubtitle: {
      es: "Usaremos tu correo para enviarte la confirmación y recordatorios. Tu selección se mantiene intacta.",
      en: "We will send your appointment confirmation and reminders here. Your selection stays saved.",
    },
    closeModal: { es: "Cerrar", en: "Close" },
  },
  careers: {
    seoTitle: {
      es: "Trabaja con nosotros | In&Out Belleza Málaga",
      en: "Work with us | In&Out Belleza Málaga",
    },
    seoDescription: {
      es: "Únete al equipo de In&Out Belleza en Málaga. Envíanos tu currículum y cuéntanos tu especialidad.",
      en: "Join the In&Out Belleza team in Málaga. Upload your CV and tell us about your specialty.",
    },
    eyebrow: { es: "Únete al equipo · Málaga", en: "Join our team · Málaga" },
    title: { es: "Trabaja con nosotros", en: "Work with us" },
    subtitle: {
      es: "Buscamos profesionales apasionadas por el detalle, la estética facial, corporal y el cuidado de la mirada para nuestros 3 centros en Málaga.",
      en: "We are looking for detail-oriented professionals passionate about facials, body rituals, and brow artistry across our 3 Málaga studios.",
    },
    whyHeading: { es: "Por qué In&Out", en: "Why In&Out" },
    perk1Title: { es: "Formación continua", en: "Continuous training" },
    perk1Body: {
      es: "Protocolos propios de depilación con hilo, Biologique Recherche, Natura Bissé e Indiba.",
      en: "Hands-on training in threading artistry, Biologique Recherche, Natura Bissé, and Indiba.",
    },
    perk2Title: { es: "3 centros en Málaga", en: "3 Málaga studios" },
    perk2Body: {
      es: "Entorno cuidado, agenda organizada y equipo estable en el centro de Málaga.",
      en: "Calm boutique studios, well-structured schedules, and a supportive local team.",
    },
    perk3Title: { es: "Crecimiento real", en: "Room to grow" },
    perk3Body: {
      es: "Incorporación estable y evolución profesional junto a marcas líderes.",
      en: "Long-term career stability and professional growth alongside leading skincare brands.",
    },
    profilesHeading: { es: "Perfiles habituales", en: "Roles we look for" },
    roles: {
      threading: {
        es: "Especialista en depilación con hilo y mirada",
        en: "Threading & brow specialist",
      },
      esthetician: {
        es: "Esteticista facial y aparatología",
        en: "Facialist & advanced aesthetics",
      },
      nails: {
        es: "Técnica en manicura y pedicura",
        en: "Manicure & pedicure technician",
      },
      massage: {
        es: "Quiromasajista / tratamientos corporales",
        en: "Massage & body therapist",
      },
      reception: {
        es: "Recepción y atención al cliente",
        en: "Front desk & guest care",
      },
      other: { es: "Otra especialidad", en: "Other specialty" },
    },
    formTitle: { es: "Envíanos tu currículum", en: "Send us your CV" },
    formSubtitle: {
      es: "Completa tus datos y adjunta tu CV en PDF, DOC o DOCX.",
      en: "Fill in your details and attach your CV in PDF, DOC, or DOCX.",
    },
    nameLabel: { es: "Nombre y apellidos", en: "Full name" },
    namePlaceholder: { es: "Ej. Laura Gómez", en: "e.g. Laura Gómez" },
    emailLabel: { es: "Correo electrónico", en: "Email address" },
    phoneLabel: { es: "Teléfono", en: "Phone number" },
    roleLabel: { es: "Especialidad", en: "Specialty" },
    centerLabel: { es: "Centro de preferencia", en: "Preferred studio" },
    anyCenterOption: { es: "Cualquier centro en Málaga", en: "Any Málaga studio" },
    messageLabel: { es: "Cuéntanos sobre ti (opcional)", en: "Tell us about yourself (optional)" },
    messagePlaceholder: {
      es: "Experiencia previa, disponibilidad, certificaciones...",
      en: "Previous experience, availability, certifications...",
    },
    cvLabel: { es: "Currículum Vitae", en: "Curriculum Vitae" },
    cvDropTitle: {
      es: "Haz clic para elegir tu archivo o arrástralo aquí",
      en: "Click to choose your file or drag and drop here",
    },
    cvDropHint: {
      es: "Formatos admitidos: PDF, DOC, DOCX · Máximo 5 MB",
      en: "Accepted formats: PDF, DOC, DOCX · Max 5 MB",
    },
    cvRemove: { es: "Quitar archivo", en: "Remove file" },
    submitCta: { es: "Enviar candidatura", en: "Submit application" },
    submittingCta: { es: "Enviando candidatura...", en: "Sending application..." },
    missingCvError: {
      es: "Por favor adjunta tu currículum antes de enviar.",
      en: "Please attach your CV file before submitting.",
    },
    invalidFileTypeError: {
      es: "Formato no válido. Solo se admiten archivos PDF, DOC o DOCX.",
      en: "Invalid file format. Only PDF, DOC, or DOCX files are accepted.",
    },
    fileTooLargeError: {
      es: "El archivo supera el límite de 5 MB.",
      en: "File exceeds the 5 MB size limit.",
    },
    submitError: {
      es: "No pudimos enviar tu candidatura en este momento. Inténtalo de nuevo.",
      en: "We couldn't submit your application right now. Please try again.",
    },
    successTitle: { es: "¡Candidatura recibida!", en: "Application received!" },
    successBody: {
      es: "Gracias por querer formar parte de In&Out Belleza. Hemos recibido tu currículum y te hemos enviado un correo de confirmación.",
      en: "Thank you for applying to In&Out Belleza. We received your CV and sent you a confirmation email.",
    },
    fileAttachedLabel: { es: "Archivo enviado", en: "Submitted file" },
    sendAnother: { es: "Enviar otra candidatura", en: "Submit another application" },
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
