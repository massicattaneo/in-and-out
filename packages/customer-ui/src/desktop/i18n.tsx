import {
  PREFERRED_LOCALE_COOKIE_NAME,
  parsePreferredLocaleCookie,
  type AppLocale,
} from "@in-and-out/domain/locale";
import {
  createContext,
  createEffect,
  createSignal,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { isServer } from "solid-js/web";

export type Locale = AppLocale;

export const PREFERRED_LOCALE_STORAGE_KEY = "inandout.preferred_locale";
export { PREFERRED_LOCALE_COOKIE_NAME, parsePreferredLocaleCookie };

/** Reads the user's saved locale preference from localStorage or the `inout_locale` cookie. */
export function readPreferredLocale(): Locale | null {
  if (isServer || typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(PREFERRED_LOCALE_STORAGE_KEY);
    if (stored === "es" || stored === "en") {
      return stored;
    }
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
  if (typeof document !== "undefined") {
    return parsePreferredLocaleCookie(document.cookie);
  }
  return null;
}

/** Persists the user's chosen locale to both localStorage and the SSR-readable `inout_locale` cookie. */
export function persistPreferredLocale(locale: Locale): void {
  if (isServer || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERRED_LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage quota or restricted browsing mode errors.
  }
  if (typeof document !== "undefined") {
    const secure = window.location?.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${PREFERRED_LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=31536000; SameSite=Lax${secure}`;
  }
}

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
    comments: { es: "Comentarios", en: "Comments" },
    gallery: { es: "Galería de fotos", en: "Photo gallery" },
    priceList: { es: "Tarifa de precios", en: "Price list" },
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
  checkout: {
    seoTitle: {
      es: "Finalizar compra · Banco Sabadell | In&Out Belleza",
      en: "Checkout · Banco Sabadell | In&Out Belleza",
    },
    seoDesc: {
      es: "Pago seguro online con tarjeta a través de Banco Sabadell (TPV PAYCOMET 3D Secure).",
      en: "Secure online card checkout powered by Banco Sabadell (PAYCOMET 3D Secure).",
    },
    eyebrow: {
      es: "Pago seguro · Banco Sabadell",
      en: "Secure checkout · Banco Sabadell",
    },
    title: { es: "Finalizar compra", en: "Checkout" },
    subtitle: {
      es: "Completa tus datos en un paso y paga con total seguridad mediante la pasarela de Banco Sabadell.",
      en: "Complete your details in one simple step and pay securely via Banco Sabadell.",
    },
    backToShop: { es: "Seguir comprando", en: "Continue shopping" },
    loadingCart: { es: "Cargando tu cesta...", en: "Loading your bag..." },
    emptyTitle: { es: "Tu cesta está vacía", en: "Your bag is empty" },
    emptyDesc: {
      es: "Añade tratamientos, productos cosméticos, bonos o tarjetas regalo antes de pasar por caja.",
      en: "Add treatments, skincare products, packs, or digital gift cards before checking out.",
    },
    exploreTreatments: { es: "Ver tratamientos", en: "Browse treatments" },
    exploreGifts: { es: "Regalar belleza", en: "Gift beauty" },
    contactStepTitle: { es: "1. Tus datos de contacto", en: "1. Contact details" },
    contactStepDesc: {
      es: "Te enviaremos el resumen del pedido y tus tarjetas regalo en PDF a este correo.",
      en: "We will email your order confirmation and any digital gift card PDFs here.",
    },
    emailLabel: { es: "Correo electrónico", en: "Email address" },
    emailPlaceholder: { es: "tu@email.com", en: "you@email.com" },
    emailInvalidHint: {
      es: "Introduce un correo electrónico válido para recibir tu confirmación.",
      en: "Enter a valid email address to receive your confirmation.",
    },
    signedInAs: { es: "Sesión iniciada como", en: "Signed in as" },
    loginSuggestEyebrow: { es: "Acceso rápido", en: "Quick sign in" },
    loginSuggestTitle: {
      es: "¿Ya tienes cuenta en In&Out Belleza?",
      en: "Already have an In&Out Belleza account?",
    },
    loginSuggestDesc: {
      es: "Inicia sesión para rellenar tus datos al instante y guardar tu pedido y tarjetas regalo en Mi cuenta.",
      en: "Sign in to auto-fill your details and save your order and gift cards in My Account.",
    },
    loginSuggestCta: { es: "Iniciar sesión", en: "Sign in" },
    loginModalSubtitle: {
      es: "Accede con tu cuenta para autocompletar tus datos y guardar este pedido en tu historial.",
      en: "Sign in to auto-fill your details and save this order to your account history.",
    },
    authRequiredTitle: {
      es: "Inicia sesión para completar este pedido",
      en: "Sign in required for this order",
    },
    authRequiredDesc: {
      es: "Tu cesta incluye cosmética profesional exclusiva que requiere una cuenta verificada.",
      en: "Your bag includes restricted clinical skincare that requires a verified customer account.",
    },
    authRequiredCta: { es: "Iniciar sesión y volver", en: "Sign in & return" },
    shippingStepTitle: { es: "2. Dirección de envío", en: "2. Shipping address" },
    shippingStepDesc: {
      es: "Envíos disponibles en España peninsular · Entrega máxima en 5 días laborables.",
      en: "Shipping across mainland Spain · Delivery within 5 business days.",
    },
    freeShippingUnlocked: {
      es: "¡Enhorabuena! Tienes envío gratuito aplicado.",
      en: "Great news! Free shipping is applied to your order.",
    },
    freeShippingRemainingPrefix: {
      es: "Añade",
      en: "Add",
    },
    freeShippingRemainingSuffix: {
      es: "en productos para conseguir envío gratis.",
      en: "more in products to unlock free shipping.",
    },
    isGiftLabel: { es: "¿Es para regalo?", en: "Is this a gift?" },
    isGiftNo: { es: "No", en: "No" },
    isGiftYes: { es: "Sí, incluir nota de regalo", en: "Yes, mark as gift" },
    shipNameLabel: { es: "Nombre y apellidos", en: "Full name" },
    shipNamePlaceholder: { es: "Lucía Fernández", en: "Lucia Fernandez" },
    shipPhoneLabel: { es: "Teléfono de contacto", en: "Phone number" },
    shipPhonePlaceholder: { es: "600 123 456", en: "600 123 456" },
    shipAddressLabel: { es: "Dirección completa", en: "Street address" },
    shipAddressPlaceholder: { es: "Calle Salitre, 11, 2ºB", en: "11 Calle Salitre, Apt 2B" },
    shipCityLabel: { es: "Población / Ciudad", en: "City" },
    shipCityPlaceholder: { es: "Málaga", en: "Málaga" },
    shipCapLabel: { es: "Código postal (España)", en: "Postal code (Spain)" },
    shipCapPlaceholder: { es: "29002", en: "29002" },
    shipCapInvalidHint: {
      es: "Introduce un código postal español válido de 5 dígitos (ej. 29002).",
      en: "Enter a valid 5-digit Spanish postal code (e.g. 29002).",
    },
    paymentStepTitle: {
      es: "Pago seguro con Banco Sabadell",
      en: "Secure payment · Banco Sabadell",
    },
    paymentStepDesc: {
      es: "Introduce los datos de tu tarjeta. La operación se procesa directamente en el TPV cifrado de Banco Sabadell / PAYCOMET.",
      en: "Enter your card details. Payment is processed directly on Banco Sabadell / PAYCOMET encrypted gateway.",
    },
    cardHolderLabel: { es: "Titular de la tarjeta", en: "Cardholder name" },
    cardHolderPlaceholder: { es: "Como aparece en la tarjeta", en: "Name as shown on card" },
    cardNumberLabel: { es: "Número de tarjeta", en: "Card number" },
    cardNumberPlaceholder: { es: "Número de tarjeta", en: "Card number" },
    cardExpiryLabel: { es: "Caducidad (MM / AA)", en: "Expiry (MM / YY)" },
    cardCvvLabel: { es: "CVV2", en: "CVV2" },
    termsLabelBefore: { es: "He leído y acepto los", en: "I have read and accept the" },
    termsLinkLabel: {
      es: "Términos y condiciones de venta",
      en: "Terms and Conditions of sale",
    },
    termsModalClose: { es: "Cerrar", en: "Close" },
    termsModalAccept: { es: "Aceptar términos", en: "Accept terms" },
    payButtonPrefix: { es: "Pagar", en: "Pay" },
    payButtonSuffix: { es: "con Sabadell", en: "with Sabadell" },
    payingLabel: {
      es: "Conectando con Banco Sabadell...",
      en: "Connecting to Banco Sabadell...",
    },
    gatewayUnavailableTitle: {
      es: "Pasarela Sabadell no configurada en este entorno",
      en: "Sabadell gateway is not configured in this environment",
    },
    gatewayUnavailableDesc: {
      es: "Configura las credenciales de Banco Sabadell / PAYCOMET en el servidor para activar el cobro con tarjeta.",
      en: "Configure Banco Sabadell / PAYCOMET credentials on the server to enable card payments.",
    },
    trustSsl: { es: "Cifrado PCI-DSS & 3D Secure v2", en: "PCI-DSS & 3D Secure v2 encrypted" },
    trustInstantPdf: {
      es: "Confirmación inmediata y tarjetas regalo en PDF por email",
      en: "Instant email confirmation & PDF gift cards",
    },
    trustValidity: {
      es: "Tratamientos y tarjetas regalo válidos 1 año en los 3 centros",
      en: "Treatments and gift cards valid 1 year across all 3 studios",
    },
    summaryTitle: { es: "Resumen del pedido", en: "Order summary" },
    shippingLineLabel: { es: "Gastos de envío", en: "Shipping" },
    shippingFreeLabel: { es: "Gratis", en: "Free" },
    shippingIncludedNote: {
      es: "Envío gratis desde",
      en: "Free shipping from",
    },
    verifyingPaymentTitle: {
      es: "Verificando tu pago con Banco Sabadell...",
      en: "Verifying your payment with Banco Sabadell...",
    },
    verifyingPaymentDesc: {
      es: "Solo tardará un instante mientras confirmamos la operación.",
      en: "This takes just a moment while we confirm your transaction.",
    },
    successBadge: { es: "Pago confirmado", en: "Payment confirmed" },
    successTitle: {
      es: "¡Gracias por tu compra!",
      en: "Thank you for your purchase!",
    },
    successDesc: {
      es: "Hemos confirmado tu pago con Banco Sabadell y enviado el resumen de tu pedido a",
      en: "Your Banco Sabadell payment is confirmed and we have emailed your order receipt to",
    },
    orderReferenceLabel: { es: "Referencia del pedido", en: "Order reference" },
    totalPaidLabel: { es: "Total pagado", en: "Total paid" },
    giftCardsReadyTitle: { es: "Tus tarjetas regalo listas", en: "Your gift cards are ready" },
    openGiftCard: { es: "Ver tarjeta digital", en: "Open digital gift card" },
    downloadGiftPdf: { es: "Descargar PDF", en: "Download PDF" },
    downloadOrderReceipt: { es: "Descargar recibo PDF", en: "Download receipt PDF" },
    goToAccount: { es: "Ver en Mi cuenta", en: "View in My Account" },
    retryConfirmButton: { es: "Comprobar estado de pago", en: "Recheck payment status" },
    errors: {
      generic: {
        es: "No se pudo completar el pago. Por favor, revisa los datos e inténtalo de nuevo.",
        en: "We couldn't complete the payment. Please review your details and try again.",
      },
      payment_declined: {
        es: "La operación fue rechazada o cancelada en la pasarela de Banco Sabadell. Tu cesta sigue guardada para que puedas reintentarlo.",
        en: "The transaction was declined or cancelled at Banco Sabadell. Your bag is preserved so you can try again.",
      },
      card_rejected: {
        es: "Los datos de la tarjeta no han podido validarse. Comprueba el número, la fecha y el CVV2.",
        en: "Your card details could not be validated. Please check the number, expiry date, and CVV2.",
      },
      card_token_missing: {
        es: "No se pudo tokenizar la tarjeta de forma segura. Comprueba los campos de la tarjeta e inténtalo de nuevo.",
        en: "We could not securely tokenize your card. Please verify the card fields and try again.",
      },
      price_changed: {
        es: "Los precios o promociones de tu cesta se han actualizado. Revisa el nuevo total antes de pagar.",
        en: "Prices or active promotions in your bag were updated. Please review the new total before paying.",
      },
      auth_required: {
        es: "Inicia sesión con tu cuenta verificada para comprar productos de cosmética exclusiva.",
        en: "Please sign in with a verified account to purchase restricted skincare products.",
      },
      invalid_shipping: {
        es: "Revisa los datos de dirección de envío en España antes de continuar.",
        en: "Please check your Spanish shipping address details before continuing.",
      },
      duplicate_submission: {
        es: "Este pago ya se está procesando o fue enviado hace unos instantes.",
        en: "This payment attempt is already being processed or was just submitted.",
      },
      gateway_unavailable: {
        es: "La pasarela de pago de Banco Sabadell no está disponible en este momento.",
        en: "The Banco Sabadell payment gateway is currently unavailable.",
      },
      confirm_failed: {
        es: "Aún estamos esperando la confirmación final de Banco Sabadell. Pulsa «Comprobar estado de pago» en unos segundos o revisa tu correo.",
        en: "We are still waiting for final confirmation from Banco Sabadell. Click 'Recheck payment status' in a few seconds or check your email.",
      },
    },
  },
  hero: {
    pill: {
      es: "3 Centros en Málaga · 4.9 ★ (+1.400 reseñas en Google)",
      en: "3 Centers in Málaga · 4.9 ★ (1,400+ reviews on Google)",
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
  commentsPage: {
    seoTitle: {
      es: "Comentarios y Opiniones | In&Out Belleza Málaga",
      en: "Client Comments & Reviews | In&Out Belleza Málaga",
    },
    seoDesc: {
      es: "Opiniones reales de nuestras clientas sobre nuestros tratamientos y centros de belleza en Málaga.",
      en: "Real reviews and comments from our clients across our Málaga beauty studios.",
    },
    eyebrow: { es: "Experiencias reales", en: "Real client experiences" },
    title: { es: "Comentarios de clientas", en: "Client comments" },
    subtitle: {
      es: "Valoraciones verificadas de quienes visitan nuestros 3 centros en Málaga. Cada comentario se muestra en el idioma original en el que fue escrito.",
      en: "Verified feedback from clients visiting our 3 Málaga studios. Each comment is displayed in the original language it was written in.",
    },
    breadcrumb: { es: "Comentarios", en: "Comments" },
    averageLabel: { es: "Valoración media", en: "Average rating" },
    reviewsCountLabel: { es: "comentarios", en: "comments" },
    ratingSummaryPrefix: { es: "Basado en", en: "Based on" },
    ratingSummarySuffix: { es: "valoraciones con estrellas", en: "star ratings" },
    originalLangBadgeEs: { es: "ES", en: "ES" },
    originalLangBadgeEn: { es: "EN", en: "EN" },
    noStarsLabel: { es: "Opinión", en: "Review" },
    loadingInitial: { es: "Cargando comentarios...", en: "Loading comments..." },
    loadingMore: { es: "Cargando más comentarios...", en: "Loading more comments..." },
    loadMore: { es: "Cargar más comentarios", en: "Load more comments" },
    endOfList: {
      es: "Has leído todos los comentarios publicados.",
      en: "You've reached the end of all published comments.",
    },
    emptyTitle: { es: "Todavía no hay comentarios", en: "No comments yet" },
    emptyDesc: {
      es: "Sé la primera persona en compartir tu experiencia tras tu próxima cita.",
      en: "Be the first to share your experience after your next appointment.",
    },
    error: {
      es: "No pudimos cargar los comentarios en este momento.",
      en: "We couldn't load comments right now.",
    },
    retry: { es: "Reintentar", en: "Retry" },
    bookCta: { es: "Reservar cita", en: "Book appointment" },
    leaveCommentCta: { es: "Dejar un comentario", en: "Leave a comment" },
    modalEyebrow: { es: "Comparte tu experiencia", en: "Share your experience" },
    modalTitle: { es: "Deja tu comentario", en: "Leave your comment" },
    modalSubtitle: {
      es: "Cuéntanos cómo fue tu visita en cualquiera de nuestros centros de Málaga.",
      en: "Tell us about your visit to any of our Málaga studios.",
    },
    authModalEyebrow: { es: "Opiniones verificadas", en: "Verified reviews" },
    authModalTitle: {
      es: "Accede para publicar tu comentario",
      en: "Sign in to post your comment",
    },
    authModalSubtitle: {
      es: "Inicia sesión o crea tu cuenta en segundos para publicar tu opinión con tu nombre.",
      en: "Sign in or create an account in seconds to publish your review under your name.",
    },
  },
  feedbackModal: {
    eyebrow: { es: "Tu opinión importa", en: "Your feedback matters" },
    title: { es: "¿Qué tal tu última cita?", en: "How was your last visit?" },
    subtitle: {
      es: "Cuéntanos brevemente tu experiencia. Tu comentario ayuda a otras clientas y a nuestro equipo.",
      en: "Share a quick note about your visit. Your comment helps other clients and our team.",
    },
    closeLabel: { es: "Cerrar valoración", en: "Close review dialog" },
    ratingLabel: { es: "Tu valoración", en: "Your rating" },
    ratingHint: { es: "Elige de 1 a 5 estrellas", en: "Choose 1 to 5 stars" },
    ratingLabels: {
      1: { es: "Mejorable", en: "Needs improvement" },
      2: { es: "Regular", en: "Fair" },
      3: { es: "Bien", en: "Good" },
      4: { es: "Muy bien", en: "Very good" },
      5: { es: "¡Excelente!", en: "Excellent!" },
    },
    commentLabel: { es: "Tu comentario", en: "Your comment" },
    commentPlaceholder: {
      es: "¿Cómo te atendieron? ¿Qué tal el resultado del tratamiento?",
      en: "How was the service and your treatment result?",
    },
    publishAsPrefix: { es: "Se publicará con tu nombre:", en: "Published as:" },
    ratingRequired: {
      es: "Por favor, selecciona una puntuación de 1 a 5 estrellas.",
      en: "Please select a rating from 1 to 5 stars.",
    },
    commentTooShort: {
      es: "Por favor, escribe un comentario de al menos 3 caracteres.",
      en: "Please write a comment of at least 3 characters.",
    },
    submitError: {
      es: "No pudimos guardar tu valoración. Inténtalo de nuevo.",
      en: "We couldn't save your review. Please try again.",
    },
    skipCta: { es: "Ahora no", en: "Not now" },
    cancelCta: { es: "Cancelar", en: "Cancel" },
    submitCta: { es: "Enviar comentario", en: "Submit review" },
    submittingCta: { es: "Enviando...", en: "Sending..." },
    successTitle: { es: "¡Gracias por tu valoración!", en: "Thank you for your feedback!" },
    successBody: {
      es: "Tu comentario ya está publicado en nuestra página de opiniones.",
      en: "Your review is now live on our client comments page.",
    },
    viewCommentsCta: { es: "Ver comentarios", en: "View comments" },
    doneCta: { es: "Cerrar", en: "Close" },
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
    promoTreatmentsEyebrow: { es: "Promoción activa", en: "Active promotion" },
    promoTreatmentsTitle: { es: "En promoción este mes", en: "On promotion this month" },
    promoTreatmentsSubtitle: {
      es: "Tratamientos seleccionados con tarifa especial por tiempo limitado.",
      en: "Selected treatments at a special limited-time studio rate.",
    },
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
    newsletterSubmitting: { es: "Enviando...", en: "Sending..." },
    newsletterSuccess: {
      es: "¡Suscripción activada! Te avisaremos con las próximas novedades.",
      en: "Subscription active! You are on our studio list.",
    },
    newsletterPending: {
      es: "Revisa tu bandeja de entrada: te hemos enviado un enlace para confirmar tu suscripción.",
      en: "Check your inbox: we sent a confirmation link to complete your subscription.",
    },
    newsletterError: {
      es: "No pudimos procesar tu solicitud. Revisa el email e inténtalo de nuevo.",
      en: "We could not process your request. Please check your email and try again.",
    },
    newsletterManageLink: {
      es: "Gestionar suscripción o darse de baja",
      en: "Manage subscription or unsubscribe",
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
    continueWithFacebook: { es: "Continuar con Facebook", en: "Continue with Facebook" },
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
    downloadOrderPdf: { es: "Descargar recibo PDF", en: "Download receipt PDF" },
    requestInvoice: { es: "Pedir factura", en: "Request invoice" },
    downloadInvoicePdf: { es: "Descargar factura PDF", en: "Download invoice PDF" },
    invoiceBadge: { es: "Factura", en: "Invoice" },
    invoiceModalTitle: { es: "Solicitar factura", en: "Request invoice" },
    invoiceModalDayNotice: {
      es: "Recibirás por correo electrónico el enlace para descargar la factura oficial con todas tus compras de ese día.",
      en: "You will receive an email with a link to download the official invoice including all your purchases from that day.",
    },
    invoiceFieldName: { es: "Nombre o razón social", en: "Full name or company" },
    invoiceFieldNif: { es: "NIF / CIF / DNI", en: "Tax ID (NIF / CIF)" },
    invoiceFieldAddress: { es: "Dirección fiscal", en: "Billing address" },
    invoiceFieldCity: { es: "Ciudad", en: "City" },
    invoiceFieldCap: { es: "Código postal", en: "Postal code" },
    invoiceSubmitButton: { es: "Generar y enviar factura", en: "Generate & send invoice" },
    invoiceSubmitting: { es: "Generando factura...", en: "Generating invoice..." },
    invoiceCancelButton: { es: "Cancelar", en: "Cancel" },
    invoiceSuccessTitle: { es: "¡Factura enviada!", en: "Invoice sent!" },
    invoiceSuccessDesc: {
      es: "Hemos enviado el enlace de descarga a tu correo electrónico. También puedes descargarla ahora mismo:",
      en: "We have emailed the download link to your inbox. You can also download it right away:",
    },
    invoiceErrorGeneric: {
      es: "No pudimos generar la factura en este momento. Inténtalo de nuevo.",
      en: "We couldn't generate the invoice right now. Please try again.",
    },
    showQrButton: { es: "Mi código QR", en: "My QR pass" },
    qrModalTitle: { es: "Tu código QR de clienta", en: "Your client QR pass" },
    qrModalDesc: {
      es: "Presenta este código QR en recepción al llegar a cualquiera de nuestros 3 centros en Málaga.",
      en: "Present this QR code at reception when checking in at any of our 3 Málaga studios.",
    },
    qrCloseButton: { es: "Cerrar", en: "Close" },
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
    deleteSectionTitle: { es: "Eliminar cuenta (RGPD)", en: "Delete account (GDPR)" },
    deleteSectionDesc: {
      es: "Puedes eliminar tu cuenta de clienta de forma permanente. Borraremos tus credenciales, sesiones activas, suscripción a la newsletter y anonimizaremos tus datos personales de perfil. Los justificantes contables requeridos por ley se conservarán anonimizados.",
      en: "You can permanently delete your client account. We will erase your credentials, active sessions, and newsletter subscription, and anonymize your personal profile details. Legally required billing records are retained anonymously.",
    },
    deleteBlockedUpcomingTitle: {
      es: "Tienes citas pendientes",
      en: "You have upcoming appointments",
    },
    deleteBlockedUpcomingDesc: {
      es: "No puedes eliminar tu cuenta mientras tengas citas futuras programadas. Cancélalas primero o contacta con tu centro.",
      en: "You cannot delete your account while you have upcoming appointments scheduled. Please cancel them first or contact your studio.",
    },
    deleteViewBookingsCta: {
      es: "Ver mis citas pendientes",
      en: "View upcoming appointments",
    },
    deleteOpenButton: { es: "Eliminar mi cuenta", en: "Delete my account" },
    deleteModalTitle: {
      es: "¿Eliminar cuenta definitivamente?",
      en: "Permanently delete your account?",
    },
    deleteModalSubtitle: {
      es: "Esta acción es irreversible y cerrará tu sesión inmediatamente.",
      en: "This action cannot be undone and will sign you out immediately.",
    },
    deleteModalBody: {
      es: "Se eliminará tu acceso, sesiones activas y suscripción a la newsletter, y se anonimizarán tus datos personales asociados.",
      en: "Your login access, active sessions, and newsletter subscription will be erased, and associated personal profile details will be anonymized.",
    },
    deleteConfirmCheckbox: {
      es: "Entiendo que esta acción es permanente y eliminará mis datos personales.",
      en: "I understand this action is permanent and will erase my personal data.",
    },
    deleteKeepButton: { es: "Cancelar", en: "Cancel" },
    deleteConfirmButton: { es: "Eliminar definitivamente", en: "Delete permanently" },
    deleteDeletingButton: { es: "Eliminando...", en: "Deleting..." },
    deleteGenericError: {
      es: "No se pudo eliminar la cuenta. Inténtalo de nuevo o contacta con tu centro.",
      en: "Could not delete your account. Please try again or contact your studio.",
    },
    deletedDoneTitle: {
      es: "Cuenta eliminada correctamente",
      en: "Account permanently deleted",
    },
    deletedDoneDesc: {
      es: "Hemos eliminado tu cuenta, revocado tus sesiones y anonimizado tus datos personales conforme al RGPD. Te hemos enviado un correo de confirmación.",
      en: "Your account has been removed, active sessions revoked, and personal data anonymized in accordance with GDPR. A confirmation email has been sent.",
    },
    deletedDoneHomeCta: { es: "Volver al inicio", en: "Back to home" },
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
  privacy: {
    seoTitle: {
      es: "Política de privacidad y cookies · In&Out Belleza",
      en: "Privacy & Cookie Policy · In&Out Belleza",
    },
    seoDescription: {
      es: "Cláusula informativa sobre el tratamiento de datos personales y política de cookies de HIDIME BELLEZA S.L. (In&Out Belleza).",
      en: "Personal data processing information notice and cookie policy of HIDIME BELLEZA S.L. (In&Out Belleza).",
    },
    eyebrow: { es: "Información legal · RGPD", en: "Legal information · GDPR" },
    title: { es: "Política de privacidad", en: "Privacy policy" },
    subtitle: {
      es: "Cláusula informativa sobre protección de datos personales y política de cookies de HIDIME BELLEZA S.L. en Málaga.",
      en: "Data protection notice and cookie policy for HIDIME BELLEZA S.L. in Málaga.",
    },
    backHome: { es: "Volver al inicio", en: "Back to home" },
    dataNotice: {
      title: {
        es: "Cláusula Informativa (Tratamiento de datos)",
        en: "Data Processing Information Notice",
      },
      p1BeforeCompany: {
        es: "Le informamos que sus datos personales serán tratados por ",
        en: "Please be advised that your personal data will be processed by ",
      },
      p1AfterCompany: {
        es: ", con el fin de gestionar su solicitud y el mantenimiento de las relaciones profesionales y comerciales con usted.",
        en: " in order to handle your request and maintain professional and commercial relations with you.",
      },
      p2Intro: {
        es: "Sus datos no serán cedidos a terceros. Este tratamiento de datos es necesario para atender su solicitud. ",
        en: "Your data will not be disclosed to third parties. This data processing is necessary to handle your request. ",
      },
      p2Retention: {
        es: "Sus datos serán conservados hasta que Usted se dé de baja del servicio y/o pasado un tiempo prudencial desde que atendamos su solicitud",
        en: "Your data will be kept until you unsubscribe from the service and/or for a reasonable period after we have handled your request",
      },
      p3BeforeEmail: {
        es: "Ud. puede ejercer sus derechos de acceso, rectificación, cancelación, oposición, portabilidad y limitación del tratamiento de sus datos dirigiéndose a HIDIME BELLEZA, C/ Salitre 11, Bajo, 29002 Málaga (Málaga) o a ",
        en: "You may exercise your rights of access, rectification, erasure, objection, portability, and restriction of processing by contacting HIDIME BELLEZA, C/ Salitre 11, Bajo, 29002 Málaga (Spain), or via email at ",
      },
      p3AfterEmail: {
        es: ", acompañando copia de su DNI acreditando debidamente su identidad. En cualquier situación, Ud. tiene derecho a presentar una reclamación ante la Agencia Española de Protección de Datos (AEPD).",
        en: ", enclosing a copy of your official ID document to properly verify your identity. In any situation, you have the right to lodge a complaint with the Spanish Data Protection Agency (AEPD).",
      },
    },
    cookiesIntro: {
      title: { es: "Política de cookies", en: "Cookie policy" },
      heading: { es: "¿Qué son las cookies?", en: "What are cookies?" },
      bodyBeforeLink: {
        es: "Una cookie es un fichero que se descarga en su ordenador al acceder a determinadas páginas web. Las cookies permiten a una página web, entre otras cosas, almacenar y recuperar información sobre las preferencias de navegación de un usuario o de su equipo. HIDIME BELLEZA, S.L utiliza cookies en su portal web ",
        en: "A cookie is a file downloaded onto your device when accessing certain web pages. Cookies allow a website, among other things, to store and retrieve information about the browsing preferences of a user or their device. HIDIME BELLEZA, S.L uses cookies on its website ",
      },
      bodyAfterLink: {
        es: " para almacenar las preferencias del usuario con el fin de mejorar la calidad de nuestros servicios, asegurar el funcionamiento técnico tanto del portal como de las transacciones realizadas, y desarrollar nuevas y mejores prestaciones. Si se desactivan o rechazan las cookies, puede ocurrir que algunas de las funciones y/o servicios no funcionen adecuadamente.",
        en: " to store user preferences in order to improve the quality of our services, ensure the technical operation of both the website and completed transactions, and develop new and better features. If cookies are disabled or rejected, some functions and/or services may not operate properly.",
      },
    },
    cookiesUsed: {
      title: { es: "¿Qué cookies utilizamos?", en: "Which cookies do we use?" },
      intro: {
        es: "Utilizamos las siguientes cookies en nuestro portal:",
        en: "We use the following cookies on our website:",
      },
      domainLabel: { es: "Dominio", en: "Domain" },
      nameLabel: { es: "Nombre", en: "Name" },
      purposeLabel: { es: "Finalidad", en: "Purpose" },
      expirationLabel: { es: "Caducidad", en: "Expiration" },
      gaPurpose: {
        es: "Google Analytics recopila cookies propias, los datos relacionados con el dispositivo y el navegador, la dirección IP y datos sobre las actividades en el sitio web o la aplicación para medir y elaborar informes de estadísticas sobre las interacciones de los usuarios.",
        en: "Google Analytics collects first-party cookies, device and browser information, IP address, and data on website or application activity to measure and compile statistical reports on user interactions.",
      },
      sabadellPurpose: {
        es: "Banco Sabadell (TPV PAYCOMET) es un servicio de terceros que este sitio web utiliza para tus compras con tarjetas de crédito/débito.",
        en: "Banco Sabadell (PAYCOMET gateway) is a third-party service that this website uses to process credit and debit card payments.",
      },
      neverExpires: { es: "Nunca", en: "Never" },
    },
    disableCookies: {
      title: {
        es: "¿Cómo deshabilitar las cookies en los principales navegadores?",
        en: "How to disable cookies in major browsers?",
      },
      intro: {
        es: "Normalmente es posible dejar de aceptar las cookies del navegador, o dejar de aceptar las cookies de un servicio en particular. Todos los navegadores modernos permiten cambiar la configuración de cookies. Estos ajustes normalmente se encuentran en las opciones o preferencias del menú de su navegador. Aunque puede variar ligeramente de una versión de navegador a otra, la configuración de la política de cookies para los navegadores más utilizados es la siguiente:",
        en: "You can usually stop accepting browser cookies or stop accepting cookies from a particular service. All modern browsers allow you to change cookie settings, typically found in your browser's Options or Preferences menu. Although exact paths may vary slightly between browser versions, cookie policy settings for the most widely used browsers are as follows:",
      },
      chromePath: {
        es: "Configuración -> Mostrar opciones avanzadas -> Privacidad -> Configuración de contenido.",
        en: "Settings -> Show advanced settings -> Privacy -> Content settings.",
      },
      edgeLabel: { es: "Internet Explorer / Edge", en: "Internet Explorer / Edge" },
      edgePath: {
        es: "Herramientas -> Opciones de Internet -> Privacidad -> Configuración.",
        en: "Tools -> Internet Options -> Privacy -> Settings.",
      },
      firefoxPath: {
        es: "Herramientas -> Opciones -> Privacidad -> Historial -> Configuración Personalizada.",
        en: "Tools -> Options -> Privacy -> History -> Custom Settings.",
      },
      safariPath: {
        es: "Preferencias -> Seguridad. Para más información, puede consultar el soporte o la ayuda de su navegador.",
        en: "Preferences -> Security. For more information, please check your browser's support or help section.",
      },
    },
  },
  welcomeModal: {
    dialogLabel: {
      es: "Bienvenida, idioma y política de privacidad",
      en: "Welcome, language selection, and privacy policy",
    },
    eyebrow: {
      es: "Bienvenidos · 3 Centros en Málaga",
      en: "Welcome · 3 Studios in Málaga",
    },
    title: {
      es: "¡Bienvenidos a In&Out Belleza!",
      en: "Welcome to In&Out Belleza!",
    },
    subtitlePrefix: {
      es: "Tu espacio especialista en ",
      en: "Your destination for expert ",
    },
    subtitleHighlight: {
      es: "diseño de cejas",
      en: "brow design",
    },
    subtitleSuffix: {
      es: ", rituales faciales y bienestar en Málaga. Elige tu idioma y revisa nuestra política de privacidad antes de entrar.",
      en: ", signature facials, and wellness in Málaga. Choose your language and review our privacy policy to continue.",
    },
    languageStepTitle: {
      es: "1. Elige tu idioma",
      en: "1. Choose your language",
    },
    spanishLabel: {
      es: "Español",
      en: "Español",
    },
    spanishHint: {
      es: "Idioma principal",
      en: "Primary language",
    },
    englishLabel: {
      es: "English",
      en: "English",
    },
    englishHint: {
      es: "Segunda opción",
      en: "Second option",
    },
    privacyStepTitle: {
      es: "2. Política de privacidad y cookies",
      en: "2. Privacy & cookie policy",
    },
    acceptHint: {
      es: "Al pulsar «Aceptar y continuar», confirmas que has leído y aceptas nuestra Política de privacidad y uso de cookies.",
      en: "By clicking “Accept & continue”, you confirm that you have read and accept our Privacy & Cookie Policy.",
    },
    acceptCta: {
      es: "Aceptar y continuar",
      en: "Accept & continue",
    },
  },
  terms: {
    seoTitle: {
      es: "Términos y condiciones · In&Out Belleza",
      en: "Terms & Conditions · In&Out Belleza",
    },
    seoDescription: {
      es: "Condiciones generales de uso, venta, caducidad y devoluciones de HIDIME BELLEZA S.L. (In&Out Belleza).",
      en: "General terms of use, online sales, validity, and returns policy of HIDIME BELLEZA S.L. (In&Out Belleza).",
    },
    eyebrow: { es: "Condiciones generales · Málaga", en: "General conditions · Málaga" },
    title: { es: "Términos y condiciones", en: "Terms & conditions" },
    subtitle: {
      es: "Condiciones Generales de Uso, Venta y Devoluciones aplicables a www.inandoutbelleza.es y a los centros HIDIME BELLEZA S.L.",
      en: "General Terms of Use, Sale, and Returns applicable to www.inandoutbelleza.es and HIDIME BELLEZA S.L. studios.",
    },
    backHome: { es: "Volver al inicio", en: "Back to home" },
    s1Title: { es: "I. Objeto", en: "I. Purpose" },
    s1Body: {
      es: "El presente documento tiene por objeto establecer las Condiciones Generales de Uso y las Condiciones Generales de Venta y devoluciones de la página web de venta online https://www.inandoutbelleza.es.",
      en: "This document sets out the General Terms of Use and the General Terms of Sale and Returns for the online store website https://www.inandoutbelleza.es.",
    },
    s2Title: { es: "II. Identidad de las partes", en: "II. Identity of the parties" },
    s2P1: {
      es: "Las condiciones generales de venta descritas a continuación (en adelante, Condiciones generales de venta) rigen exclusivamente las relaciones contractuales entre todo cliente de la página web https://www.inandoutbelleza.es (denominado en lo sucesivo CLIENTE) y el vendedor, que es HIDIME BELLEZA S.L. (en adelante In&Out Belleza), con domicilio social sito en Calle Salitre nº 11, Bajo, C.P. 29002 (Málaga), con CIF: B93140986, inscrita en el Registro Mercantil de Málaga al tomo 4.910, folio 169, hoja MA—110.181, inscripción 1ª.",
      en: "The general conditions of sale set out below (hereinafter General Terms of Sale) exclusively govern the contractual relationship between any customer of the website https://www.inandoutbelleza.es (hereinafter the CUSTOMER) and the seller, HIDIME BELLEZA S.L. (hereinafter In&Out Belleza), with registered office at Calle Salitre nº 11, Bajo, 29002 Málaga (Spain), Tax ID (CIF): B93140986, registered in the Mercantile Registry of Málaga, Volume 4.910, Folio 169, Sheet MA—110.181, 1st entry.",
    },
    s2P2BeforePrivacy: {
      es: "El acceso y/o uso de la web www.inandoutbelleza.es atribuye la condición de usuario, que acepta, desde dicho acceso y/o uso, las condiciones de nuestra ",
      en: "Accessing and/or using the website www.inandoutbelleza.es grants you the status of user, who accepts, upon such access and/or use, the terms of our ",
    },
    s2P2PrivacyLink: { es: "Política de Privacidad", en: "Privacy Policy" },
    s2P2AfterPrivacy: {
      es: ". Las citadas Condiciones serán de aplicación independientemente de las Condiciones de nuestra Política de contratación, cancelación y devolución que en su caso se establezcan y resulten de obligado cumplimiento.",
      en: ". These Terms apply independently of any contracting, cancellation, and return policy conditions that may be established and become legally binding.",
    },
    s3Title: {
      es: "III. Adquisición de productos y servicios",
      en: "III. Purchase of products and services",
    },
    s3P1: {
      es: "Cualquier adquisición de los productos y servicios ofertados en esta web tendrá la consideración de contratación efectiva a todos los efectos, comprometiéndose HIDIME BELLEZA S.L. a prestar los servicios y a entregar los productos contratados en el centro elegido, en su caso, por el cliente.",
      en: "Any purchase of products or services offered on this website shall be considered a binding contract for all legal purposes, with HIDIME BELLEZA S.L. committing to provide the services and deliver the purchased products at the studio chosen by the customer.",
    },
    s3P2: {
      es: "Realizada la adquisición de los productos y servicios, el cliente podrá hacer uso de los mismos y recibir lo adquirido en nuestro centro, comprometiéndose HIDIME BELLEZA S.L. a iniciar los servicios contratados en un plazo máximo de tres semanas desde que el cliente acuda al centro para concertar una cita para recibir los servicios o realizarse los tratamientos contratados.",
      en: "Once the products and services have been purchased, the customer may redeem and receive them at our studio, with HIDIME BELLEZA S.L. committing to begin the contracted services within a maximum period of three weeks from the date the customer visits or contacts the studio to schedule an appointment.",
    },
    s4Title: { es: "IV. Realización de su pedido", en: "IV. Placing your order" },
    s4P1: {
      es: "Es requisito necesario que en el registro nos facilite: un teléfono de contacto móvil o fijo, una dirección de correo electrónico, un nombre y apellido, así como la dirección de envío completa.",
      en: "During registration, it is mandatory to provide a mobile or landline contact phone number, an email address, first and last name, as well as the full shipping address.",
    },
    s4P2: {
      es: "Los medios de contacto que utilizaremos para mandarle las notificaciones sobre su pedido serán principalmente el correo electrónico, aunque en ocasiones también podemos utilizar el teléfono.",
      en: "The contact methods we will use to send order notifications will primarily be email, although on occasion we may also contact you by phone.",
    },
    s4P3: {
      es: "Las condiciones de uso y compra de esta página web solo son válidas para compras realizadas en España, dentro de la Península Ibérica.",
      en: "The terms of use and purchase on this website apply only to orders placed in Spain within the Iberian Peninsula.",
    },
    s4P4: {
      es: "Una vez finalizado el pedido y cuando se haya formalizado y confirmado el pago de este, recibirá en el correo electrónico que previamente ha facilitado en su cuenta de usuario nuestra aceptación emitiendo una confirmación de pedido. Esta confirmación valdrá como justificante que deberá presentar en nuestro centro a la hora de hacer uso de los productos o servicios contratados.",
      en: "Once the order is completed and payment has been processed and confirmed, you will receive an order confirmation email at the address registered in your user account. This confirmation serves as your proof of purchase to present at our studio when redeeming your products or services.",
    },
    s5Title: { es: "V. Política de precios", en: "V. Pricing policy" },
    s5P1: {
      es: "Los precios que puedan figurar en cada momento en esta web, así como los que en su caso HIDIME BELLEZA S.L. publicite por cualquier medio, podrán variar en el tiempo y según la plataforma de venta, teniendo plena libertad para fijar los precios finales de venta al público que consideren oportunos en ejercicio de su autonomía empresarial. Nos reservamos el derecho de modificar nuestros precios en cualquier momento.",
      en: "Prices displayed on this website at any given time, as well as those advertised by HIDIME BELLEZA S.L. through any channel, may vary over time and by sales platform, with full discretion to set retail prices as part of its business autonomy. We reserve the right to modify our prices at any time.",
    },
    s5P2: {
      es: "No obstante, nos comprometemos a aplicar las tarifas en vigor indicadas en la página web en el momento de la realización de su pedido.",
      en: "However, we undertake to honor the rates displayed on the website at the exact moment your order is placed.",
    },
    s5P3: {
      es: "Los gastos de envío, cuando correspondan, son a cargo del usuario, tal como se indica en el pedido y factura.",
      en: "Shipping costs, where applicable, are borne by the user as detailed on the order and invoice.",
    },
    s5P4: {
      es: "El precio de los productos incluye el I.V.A. correspondiente que será a cargo del cliente y será el que se indique en su pedido y/o factura.",
      en: "Product prices include applicable VAT (I.V.A.), borne by the customer and specified on the order and/or invoice.",
    },
    s6Title: { es: "VI. Caducidad", en: "VI. Expiration" },
    s6P1: {
      es: "Todas las compras realizadas en la web y en los centros de HIDIME BELLEZA S.L. tienen una caducidad de 1 año desde la fecha de compra. Pasado este tiempo, el cliente perderá el derecho a disfrutar de los servicios adquiridos.",
      en: "All purchases made online and at HIDIME BELLEZA S.L. studios are valid for 1 year from the date of purchase. After this period, the customer forfeits the right to redeem the purchased services.",
    },
    s7Title: { es: "VII. Política de devoluciones", en: "VII. Return policy" },
    s7P1: {
      es: "La adquisición de cualquier producto o servicio por parte del cliente no da en ningún caso derecho a la devolución del precio ya abonado por el cliente en el caso de renuncia, desistimiento o caducidad del producto o servicio contratado.",
      en: "Purchasing any product or service does not entitle the customer to a refund of amounts already paid in cases of voluntary withdrawal after use or expiration of the purchased product or service.",
    },
    s7P2: {
      es: "HIDIME BELLEZA S.L. se hará responsable ante las posibles reclamaciones reservándose el derecho a decidir sobre la devolución en cada caso concreto.",
      en: "HIDIME BELLEZA S.L. will review any claims and reserves the right to decide on refunds on a case-by-case basis.",
    },
    s7P3: {
      es: "Si ha recibido un pedido y no está conforme con alguno de los artículos, puede solicitar la devolución siempre y cuando cumpla las condiciones detalladas a continuación.",
      en: "If you have received an order and are not satisfied with any of the items, you may request a return provided the conditions set out below are met.",
    },
    s7ConditionsHeading: {
      es: "Condiciones para la aceptación de devolución de productos adquiridos desde nuestra página web",
      en: "Conditions for accepting returns of products purchased on our website",
    },
    s7ConditionsIntro: {
      es: "HIDIME BELLEZA S.L. se reserva el derecho de exigir una indemnización para compensar los posibles daños sufridos por las mercancías, así como para recuperar los gastos directos ocasionados por la devolución. HIDIME BELLEZA S.L. solamente aceptará la devolución de la mercancía si:",
      en: "HIDIME BELLEZA S.L. reserves the right to claim compensation for any damage sustained by the goods as well as to recover direct return costs. HIDIME BELLEZA S.L. will only accept returned merchandise if:",
    },
    s7Rule1: {
      es: "En el plazo marcado al efecto por la Ley (14 días naturales), el cliente podrá ejercitar su derecho de resolución. HIDIME BELLEZA S.L. aceptará el ejercicio del mencionado derecho única y exclusivamente cuando la mercancía estuviese en el mismo estado en que le fue entregada y lista para la venta, con su correspondiente embalaje original y en perfecto estado.",
      en: "Within the statutory period (14 calendar days), the customer may exercise their right of cancellation. HIDIME BELLEZA S.L. will accept such returns solely when the merchandise is in the same condition as delivered and ready for resale, with its original packaging intact.",
    },
    s7Rule2: {
      es: "Si la mercancía estuviese defectuosa, según lo dispuesto en la Ley de Productos Defectuosos, HIDIME BELLEZA S.L. procederá a sustituir inmediatamente el producto por otro idéntico.",
      en: "If the goods are defective under applicable Defective Products legislation, HIDIME BELLEZA S.L. will immediately replace the item with an identical one.",
    },
    s7Rule3: {
      es: "HIDIME BELLEZA S.L. procederá igualmente a devolver el importe de la mercancía cuando, por causas no imputables (ya sean directas o indirectas) a ella, se viese imposibilitada de servirlo.",
      en: "HIDIME BELLEZA S.L. will also refund the item value if, for reasons not attributable to it (directly or indirectly), it is unable to fulfill the order.",
    },
    s7Rule4: {
      es: "HIDIME BELLEZA S.L. aceptará la devolución de la mercancía cuando por causas imputables a ella, el producto enviado no se correspondiese con el solicitado por el cliente.",
      en: "HIDIME BELLEZA S.L. will accept returns when, for reasons attributable to it, the delivered product does not match the item ordered by the customer.",
    },
    s7Rule5: {
      es: "Si desea un cambio o artículo alternativo, tendrá que realizar un nuevo pedido.",
      en: "If you wish to exchange an item or order an alternative product, you will need to place a new order.",
    },
    s7JurisdictionNote: {
      es: "En caso de controversia o conflicto que pueda derivarse de la interpretación o cumplimiento de las presentes Condiciones Particulares de Compra, las mismas serán resueltas ante los Tribunales y Juzgados de Málaga.",
      en: "Any dispute arising from the interpretation or performance of these Specific Conditions of Purchase shall be submitted to the Courts and Tribunals of Málaga.",
    },
    s7StepsHeading: { es: "Pasos a seguir:", en: "Steps to follow:" },
    s7Step1BeforeEmail: {
      es: "Solicitar su devolución vía email a ",
      en: "Request your return via email at ",
    },
    s7Step1AfterEmail: {
      es: " en el plazo de 14 días naturales desde la fecha en que se recibió el pedido por parte de la empresa de mensajería. Por favor, haga saber en dicho email el número de pedido y el motivo por el cual devuelve el artículo.",
      en: " within 14 calendar days from the date the order was delivered by the courier. Please include your order number and the reason for returning the item.",
    },
    s7Step2: {
      es: "Una vez recibida su petición de devolución, nos pondremos en contacto con usted para indicarle los pasos a seguir en dicha devolución.",
      en: "Once we receive your return request, we will contact you to explain the next steps.",
    },
    s7Step3: {
      es: "A continuación, y siempre en un plazo de 5 días laborables a partir de su petición, nuestra empresa de mensajería recogerá el artículo en el horario que nos indique. Los gastos de transporte serán abonados por el cliente. Si lo prefiere, puede enviarlo con otra empresa de mensajería o logística, a portes pagados por el cliente.",
      en: "Within 5 business days of your request, our courier will collect the item at your preferred time slot. Return shipping costs are paid by the customer. Alternatively, you may ship it back prepaid via another courier.",
    },
    s7Step4: {
      es: "Prepare entonces el paquete a recoger dentro de su envoltorio original y asegúrese de que las etiquetas no hayan sido arrancadas y el artículo no haya sido usado o manipulado. La devolución debe cumplir estas condiciones para ser aceptada.",
      en: "Pack the item inside its original wrapping, ensuring tags have not been removed and the item has not been used or tampered with. Returns must meet these conditions to be accepted.",
    },
    s7Step5: {
      es: "Una vez recibido el artículo en nuestras oficinas e inspeccionado minuciosamente, le mandaremos un email informándole de la aceptación de la devolución.",
      en: "Once the item arrives at our offices and passes inspection, we will send you an email confirming acceptance of the return.",
    },
    s7Step6: {
      es: "A partir de esta fecha, en un plazo máximo de 30 días naturales se reembolsará el importe de la compra excepto los gastos de transporte, tanto del envío como de la vuelta, que solo serán devueltos en caso de que HIDIME BELLEZA sea responsable de la causa de devolución del producto. El tiempo medio de reembolso después de la recepción en nuestras oficinas de la mercancía es de tres días laborables. El reembolso se efectuará a través del medio de pago que utilizó en la compra, excepto en el caso de haber pagado contrareembolso, en cuyo caso se realizará la devolución vía transferencia bancaria y no se abonarán los gastos ocasionados por el contrareembolso.",
      en: "Within a maximum of 30 calendar days from that confirmation, the purchase amount will be refunded excluding outbound and return shipping fees, which are only refunded if HIDIME BELLEZA S.L. is responsible for the return cause. Average refund processing time after receipt at our offices is three business days, using the original payment method (or bank transfer for cash-on-delivery orders, excluding COD fees).",
    },
    s7Step7: {
      es: "En caso de no cumplir alguna de estas condiciones, nos pondremos en contacto con usted para ofrecerle la opción de devolverle los artículos que no hayan sido aceptados. Todos los gastos que genere esta devolución, incluido el transporte de estos artículos, correrán por su cuenta. Si no acepta esta condición, HIDIME BELLEZA podrá retener los artículos y el importe de los mismos.",
      en: "If any condition is not met, we will contact you to offer to ship back the non-accepted items at your expense (including return shipping). If refused, HIDIME BELLEZA may retain the items and their corresponding amount.",
    },
    s7Withdrawal1: {
      es: "El cliente dispone de un plazo de 14 días naturales para ejercer el derecho de desistimiento desde la adquisición del producto o servicio. El ejercicio de este derecho no supone ningún gasto para el consumidor, quien además tiene derecho al reembolso de los gastos realizados, siempre y cuando no haya hecho ya uso de ninguno de los servicios asociados al paquete contratado.",
      en: "Customers have 14 calendar days from purchase of a product or service to exercise their right of withdrawal at no cost, with full refund eligibility provided none of the services included in the purchased package have yet been used.",
    },
    s7Withdrawal2: {
      es: "En caso de que el cliente desee cancelar el contrato una vez haya hecho uso del producto o servicio (es decir, una vez haya disfrutado de las primeras sesiones de los servicios contratados y en caso de que esta cancelación sea aplicable), HIDIME BELLEZA S.L. tendrá derecho a descontar del precio abonado las sesiones ya disfrutadas al precio de sesión individual, perdiendo el cliente cualquier beneficio de la oferta en las sesiones ya disfrutadas.",
      en: "If a customer wishes to cancel after partially using a service package (having already completed initial sessions, where cancellation applies), HIDIME BELLEZA S.L. is entitled to deduct the completed sessions at their standard single-session rate, forfeiting package discounts on the sessions already enjoyed.",
    },
    s7Withdrawal3: {
      es: "En caso de que la cancelación se produzca por parte de HIDIME BELLEZA S.L., sin causa que lo justifique, una vez se haya iniciado el servicio y se hayan disfrutado de las primeras sesiones, se reintegrará al cliente el importe íntegro contratado.",
      en: "If cancellation is initiated by HIDIME BELLEZA S.L. without justified cause after services have begun and initial sessions have been completed, the full contracted amount will be refunded to the customer.",
    },
    s8Title: { es: "VIII. Modificaciones", en: "VIII. Modifications" },
    s8P1: {
      es: "HIDIME BELLEZA S.L. se reserva el derecho de efectuar sin previo aviso las modificaciones que considere oportunas en su web, pudiendo cambiar, suprimir o añadir tanto los contenidos y servicios que se presten a través de la misma como la forma en la que estos aparezcan presentados o localizados en su web.",
      en: "HIDIME BELLEZA S.L. reserves the right to make any changes it deems appropriate to its website without prior notice, including modifying, removing, or adding content, services, and the manner in which they are presented or located.",
    },
    s9Title: {
      es: "IX. Modificación de las presentes condiciones y duración",
      en: "IX. Amendment and duration of these terms",
    },
    s9P1: {
      es: "HIDIME BELLEZA S.L. podrá modificar en cualquier momento las condiciones aquí determinadas, siendo debidamente publicadas como aquí aparecen. La vigencia de las citadas condiciones irá en función de su exposición y estarán vigentes hasta que sean modificadas por otras debidamente publicadas, recomendando al usuario que las revise periódicamente para estar al día de estos cambios y mejoras de las condiciones.",
      en: "HIDIME BELLEZA S.L. may amend these terms at any time by publishing updated terms on this page. Their validity lasts for as long as published until superseded by newly published terms; users are advised to review this page periodically.",
    },
    s10Title: {
      es: "X. Legislación aplicable y jurisdicción",
      en: "X. Applicable law and jurisdiction",
    },
    s10P1: {
      es: "La relación entre HIDIME BELLEZA S.L. y el cliente se regirá por la normativa española vigente y cualquier controversia se someterá, a elección del cliente, a los Juzgados y Tribunales correspondientes al foro judicial del domicilio del usuario o a los Juzgados y Tribunales de Málaga.",
      en: "The relationship between HIDIME BELLEZA S.L. and the customer is governed by applicable Spanish law, and any dispute shall be submitted, at the customer's choice, to the Courts and Tribunals of the user's domicile or the Courts and Tribunals of Málaga.",
    },
    s11Title: {
      es: "XI. Aviso legal sobre las transacciones",
      en: "XI. Legal notice on electronic transactions",
    },
    s11P1: {
      es: "En virtud del cumplimiento de la normativa EMVCo, MasterCard, VISA y la Directiva Europea PSDII, durante la operación de pago electrónico se comunicará información referida a la conexión empleada en la sesión al banco emisor de la tarjeta para proceder a la validación de la operación de pago realizada por el usuario.",
      en: "In compliance with EMVCo, MasterCard, VISA regulations and the European PSD2 Directive (PSDII), during electronic payment transactions connection metadata from the session will be shared with the card-issuing bank to validate the payment operation.",
    },
  },
  newsletterPage: {
    seoTitle: {
      es: "Newsletter y preferencias | In&Out Belleza",
      en: "Newsletter & preferences | In&Out Belleza",
    },
    seoDescription: {
      es: "Suscríbete con doble confirmación o gestiona tu baja de la newsletter de In&Out Belleza Málaga en un solo clic.",
      en: "Subscribe with double opt-in or manage your In&Out Belleza Málaga newsletter preferences in one click.",
    },
    backHome: { es: "Volver al inicio", en: "Back to home" },
    eyebrow: { es: "Comunicaciones · Málaga", en: "Communications · Málaga" },
    title: { es: "Newsletter y avisos privados", en: "Newsletter & private offers" },
    subtitle: {
      es: "Suscripción con doble confirmación, enlace seguro de baja y control total sobre tus comunicaciones.",
      en: "Double opt-in subscription, secure unsubscribe link, and full control over your studio updates.",
    },
    confirmingTitle: {
      es: "Confirmando tu suscripción...",
      en: "Confirming your subscription...",
    },
    confirmingDesc: {
      es: "Estamos validando tu enlace de confirmación.",
      en: "We are validating your confirmation link.",
    },
    confirmedTitle: {
      es: "¡Suscripción confirmada!",
      en: "Subscription confirmed!",
    },
    confirmedDesc: {
      es: "Tu correo ya está activo para recibir novedades, lanzamientos y promociones privadas.",
      en: "Your email is now active to receive launches, news, and private studio offers.",
    },
    unsubscribingTitle: {
      es: "Procesando tu baja...",
      en: "Processing your unsubscribe request...",
    },
    unsubscribingDesc: {
      es: "Estamos actualizando tus preferencias de comunicación.",
      en: "We are updating your communication preferences.",
    },
    unsubscribedTokenTitle: {
      es: "Baja completada",
      en: "You have been unsubscribed",
    },
    unsubscribedTokenDesc: {
      es: "No volverás a recibir emails promocionales en esta dirección. Puedes volver cuando quieras.",
      en: "You will no longer receive promotional emails at this address. You can re-subscribe anytime.",
    },
    tokenErrorTitle: {
      es: "Enlace inválido o caducado",
      en: "Invalid or expired link",
    },
    tokenErrorDesc: {
      es: "Este enlace ya ha caducado o no es válido. Solicita uno nuevo desde el formulario.",
      en: "This link has expired or is no longer valid. Request a fresh one using the form.",
    },
    manageManuallyCta: {
      es: "Ir al formulario de newsletter",
      en: "Go to newsletter form",
    },
    accountBadge: { es: "Tu cuenta", en: "Your account" },
    accountSubscribedTitle: {
      es: "Estás suscrita a las novedades de In&Out",
      en: "You are subscribed to In&Out studio updates",
    },
    accountUnsubscribedTitle: {
      es: "No estás recibiendo emails promocionales",
      en: "You are not receiving promotional emails",
    },
    subscribeNowCta: { es: "Activar suscripción", en: "Enable newsletter" },
    unsubscribeNowCta: { es: "Darme de baja", en: "Unsubscribe now" },
    savingLabel: { es: "Guardando...", en: "Saving..." },
    accountProfileHint: {
      es: "Sincronizado también con las preferencias de tu cuenta.",
      en: "Also synced with your account notification preferences.",
    },
    openAccountLink: { es: "Ir a Mi Cuenta", en: "Go to My Account" },
    subscribeTab: { es: "Suscribirme", en: "Subscribe" },
    unsubscribeTab: { es: "Darme de baja", en: "Unsubscribe" },
    emailLabel: { es: "Correo electrónico", en: "Email address" },
    emailPlaceholder: { es: "nombre@correo.com", en: "name@email.com" },
    subscribeButton: { es: "Enviar enlace de confirmación", en: "Send confirmation link" },
    unsubscribeButton: { es: "Solicitar baja por email", en: "Send unsubscribe link" },
    pendingConfirmationTitle: {
      es: "Revisa tu bandeja de entrada",
      en: "Check your inbox",
    },
    pendingConfirmationDesc: {
      es: "Te hemos enviado un correo con un enlace válido durante 48 horas para confirmar tu alta.",
      en: "We sent you an email with a link valid for 48 hours to confirm your subscription.",
    },
    instantSubscribedTitle: {
      es: "¡Suscripción activada!",
      en: "Subscription enabled!",
    },
    instantSubscribedDesc: {
      es: "Hemos activado las novedades para tu cuenta verificada y enviado un correo de bienvenida.",
      en: "We activated studio updates for your verified account and sent a welcome email.",
    },
    unsubscribeEmailSentTitle: {
      es: "Revisa tu correo electrónico",
      en: "Check your email inbox",
    },
    unsubscribeEmailSentDesc: {
      es: "Si esa dirección está dada de alta en nuestra lista, te hemos enviado un enlace seguro para completar la baja.",
      en: "If that address is registered on our list, we have sent a secure link to complete your unsubscription.",
    },
    instantUnsubscribedTitle: {
      es: "Baja aplicada",
      en: "Unsubscribed",
    },
    instantUnsubscribedDesc: {
      es: "Hemos desactivado los avisos promocionales de tu cuenta verificada.",
      en: "We turned off promotional newsletter emails for your verified account.",
    },
    genericError: {
      es: "No pudimos completar la solicitud. Inténtalo de nuevo en unos segundos.",
      en: "We could not complete your request. Please try again in a few seconds.",
    },
    privacyBefore: {
      es: "Tratamos tu correo conforme a nuestra ",
      en: "We process your email according to our ",
    },
    privacyLink: {
      es: "Política de privacidad",
      en: "Privacy policy",
    },
    privacyAfter: {
      es: ". Puedes darte de baja en cualquier momento.",
      en: ". You can unsubscribe at any time.",
    },
  },
  gallery: {
    eyebrow: { es: "Galería · Resultados y centros", en: "Gallery · Results & studios" },
    homeTitle: {
      es: "Resultados reales y espacios con alma",
      en: "Real results and spaces with soul",
    },
    homeSubtitle: {
      es: "Un vistazo a nuestros trabajos de microblading, depilación con hilo, cabinas de alta cosmética y manicura en Málaga.",
      en: "A glimpse into our microblading, threading, haute skincare cabins, and signature manicures in Málaga.",
    },
    homeCta: { es: "Ver galería completa", en: "Explore full gallery" },
    photosCountSuffix: { es: "fotos", en: "photos" },
    pageTitle: { es: "Galería de fotos", en: "Photo gallery" },
    pageSubtitle: {
      es: "Descubre nuestros resultados reales de diseño de cejas, microblading, tratamientos faciales, manicura y el interior de nuestros centros en Málaga.",
      en: "Discover our real results in brow design, microblading, facial treatments, manicure, and the interior of our Málaga studios.",
    },
    seoTitle: {
      es: "Galería de fotos · Resultados y Centros | In&Out Belleza Málaga",
      en: "Photo Gallery · Results & Studios | In&Out Belleza Málaga",
    },
    seoDesc: {
      es: "Explora la galería de fotos de In&Out Belleza en Málaga: resultados de microblading y nanobrows, cabinas faciales Indiba y Biologique Recherche, manicura y Beauty Parties.",
      en: "Explore In&Out Belleza's photo gallery in Málaga: microblading and nanobrows results, Indiba and Biologique Recherche facial suites, manicure, and Beauty Parties.",
    },
    allFilter: { es: "Todas", en: "All" },
    loadMore: { es: "Mostrar más fotos", en: "Load more photos" },
    showingLabel: { es: "Mostrando", en: "Showing" },
    ofLabel: { es: "de", en: "of" },
    openPhotoAria: { es: "Ampliar foto", en: "Enlarge photo" },
    closeLightbox: { es: "Cerrar visor", en: "Close viewer" },
    prevPhoto: { es: "Foto anterior", en: "Previous photo" },
    nextPhoto: { es: "Siguiente foto", en: "Next photo" },
    bookCta: { es: "Reservar cita", en: "Book now" },
    bookBannerTitle: {
      es: "¿Te gustaría vivir la experiencia In&Out?",
      en: "Ready to experience In&Out?",
    },
    bookBannerSubtitle: {
      es: "Elige tu centro en Málaga y reserva tu tratamiento online en menos de un minuto.",
      en: "Choose your Málaga studio and book your treatment online in under a minute.",
    },
    breadcrumbHome: { es: "Inicio", en: "Home" },
  },
  priceList: {
    eyebrow: { es: "Tarifas actualizadas · Málaga", en: "Up-to-date rates · Málaga" },
    pageTitle: { es: "Tarifa de precios", en: "Price list" },
    pageSubtitle: {
      es: "Consulta en tiempo real todos nuestros tratamientos, bonos de ahorro y Beauty Parties con IVA incluido.",
      en: "Browse live pricing for all our treatments, savings packs, and Beauty Parties — VAT included.",
    },
    seoTitle: {
      es: "Tarifa de precios · Tratamientos, Bonos y Beauty Parties | In&Out Belleza Málaga",
      en: "Price List · Treatments, Packs & Beauty Parties | In&Out Belleza Málaga",
    },
    seoDesc: {
      es: "Consulta la tarifa oficial actualizada de In&Out Belleza en Málaga: depilación con hilo, microblading, Indiba, faciales Biologique Recherche, manicura, bonos y Beauty Parties.",
      en: "View the live official price list of In&Out Belleza in Málaga: brow threading, microblading, Indiba, Biologique Recherche facials, manicure, packs, and Beauty Parties.",
    },
    searchPlaceholder: {
      es: "Filtrar por tratamiento, categoría o bono...",
      en: "Filter by treatment, category, or pack...",
    },
    allFilter: { es: "Todo el catálogo", en: "Full catalog" },
    treatmentsLabel: { es: "Tratamientos", en: "Treatments" },
    bonusesSectionTitle: { es: "Bonos y packs de ahorro", en: "Savings packs & bonuses" },
    beautyPartiesSectionTitle: { es: "Beauty Parties", en: "Beauty Parties" },
    bookButton: { es: "Reservar", en: "Book" },
    viewButton: { es: "Ver detalle", en: "View" },
    promoBadge: { es: "Promo", en: "Offer" },
    onlineOnlyNote: { es: "Cita en centro", en: "In-studio booking" },
    vatIncluded: {
      es: "IVA incluido · Precios válidos en todos nuestros centros de Málaga",
      en: "VAT included · Valid across all our Málaga studios",
    },
    emptyResults: {
      es: "No se encontraron servicios que coincidan con tu búsqueda.",
      en: "No services match your search filter.",
    },
    sessionsSingle: { es: "sesión", en: "session" },
    sessionsPlural: { es: "sesiones", en: "sessions" },
    saveLabel: { es: "Ahorra", en: "Save" },
    servicesCountSuffix: { es: "servicios", en: "services" },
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
