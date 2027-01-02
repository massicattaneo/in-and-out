import type { PublicCenter } from "@in-and-out/domain";
import { getCenterDisplayName } from "../centerHelpers";
import type { Locale, LocalizedText } from "../i18n";
import type { SeoFaqItem } from "../localSeoJsonLd";
import type { LocalizedFaqEntry } from "../treatments/categorySeoGuidesPrimary";

export interface CenterSeoProfile {
  zoneLabel: LocalizedText;
  seoTitle: LocalizedText;
  metaDescription: LocalizedText;
  introParagraph: LocalizedText;
  accessNote: LocalizedText;
  faqs: readonly LocalizedFaqEntry[];
}

const CENTER_SEO_PROFILES: Record<string, CenterSeoProfile> = {
  salitre: {
    zoneLabel: {
      es: "Calle Salitre · Zona Vialia y Soho, Málaga",
      en: "Calle Salitre · Vialia & Soho Area, Málaga",
    },
    seoTitle: {
      es: "Centro de Estética en Calle Salitre, Málaga · In&Out Salitre",
      en: "Beauty Salon in Calle Salitre, Málaga · In&Out Salitre",
    },
    metaDescription: {
      es: "In&Out Belleza Salitre en Calle Salitre 11, Málaga (junto a Vialia). Depilación con hilo, Indiba facial y corporal, depilación eléctrica, faciales, manicura y pedicura.",
      en: "In&Out Belleza Salitre at Calle Salitre 11, Málaga (near Vialia). Eyebrow threading, Indiba, electrolysis, facials, manicure & pedicure. Book online.",
    },
    introParagraph: {
      es: "Nuestro centro In&Out Belleza Salitre está situado en Calle Salitre, a pocos minutos de la estación María Zambrano (Vialia) y del Soho de Málaga. Contamos con cabinas dedicadas a faciales avanzados, radiofrecuencia Indiba, depilación con hilo, cera, manicura y pedicura.",
      en: "Our In&Out Belleza Salitre studio is located on Calle Salitre, steps from María Zambrano station (Vialia) and Málaga's Soho district. Book eyebrow threading, Indiba, advanced facials, waxing, manicure, and pedicure.",
    },
    accessNote: {
      es: "A 4 minutos a pie de Vialia / Estación María Zambrano y metro El Perchel, con parkings públicos cercanos.",
      en: "A 4-minute walk from Vialia / María Zambrano train station and El Perchel metro, with public parking nearby.",
    },
    faqs: [
      {
        question: {
          es: "¿Dónde está el centro In&Out Belleza Salitre en Málaga?",
          en: "Where is In&Out Belleza Salitre located in Málaga?",
        },
        answer: {
          es: "Estamos en Calle Salitre, 11 (29002 Málaga), en la zona de El Perchel / Vialia, muy cerca de la estación de tren María Zambrano y del centro.",
          en: "We are at Calle Salitre, 11 (29002 Málaga), in the El Perchel / Vialia area right by María Zambrano train station.",
        },
      },
      {
        question: {
          es: "¿Qué tratamientos se pueden reservar en In&Out Salitre?",
          en: "Which treatments can I book at In&Out Salitre?",
        },
        answer: {
          es: "Puedes reservar online depilación de cejas con hilo, radiofrecuencia Indiba, tratamientos faciales y Biologique Recherche, depilación con cera y eléctrica, manicura, pedicura y lifting de pestañas.",
          en: "You can book eyebrow threading, Indiba radiofrequency, Biologique Recherche and signature facials, waxing, electrolysis, manicure, pedicure, and lash lift online.",
        },
      },
    ],
  },
  buenaventura: {
    zoneLabel: {
      es: "Puerta Buenaventura · Centro Histórico, Málaga",
      en: "Puerta Buenaventura · Historic Center, Málaga",
    },
    seoTitle: {
      es: "Centro de Estética en Málaga Centro · In&Out Buenaventura",
      en: "Beauty Salon in Málaga Old Town · In&Out Buenaventura",
    },
    metaDescription: {
      es: "In&Out Belleza Buenaventura en el centro histórico de Málaga. Especialistas en depilación con hilo, nanoblading, microblading, Indiba, faciales, manicura y pedicura.",
      en: "In&Out Belleza Buenaventura in Málaga's historic center. Eyebrow threading, nanoblading, microblading, Indiba, facials, manicure & pedicure. Book online.",
    },
    introParagraph: {
      es: "En pleno centro histórico de Málaga, In&Out Belleza Buenaventura reúne nuestras cabinas de diseño de mirada (depilación con hilo, nanoblading y microblading), faciales de autor Biologique Recherche y Natura Bissé, Indiba y servicios de manicura y pedicura.",
      en: "Right in Málaga's historic Old Town, In&Out Belleza Buenaventura offers eyebrow threading, nanoblading and microblading, Biologique Recherche and Natura Bissé facials, Indiba, and nail care.",
    },
    accessNote: {
      es: "Situado en Calle Puerta Buenaventura, junto a Plaza Uncibay y a pocos pasos de Calle Larios.",
      en: "Located on Calle Puerta Buenaventura, next to Plaza Uncibay and a short stroll from Calle Larios.",
    },
    faqs: [
      {
        question: {
          es: "¿Hace falta pedir cita previa en In&Out Buenaventura?",
          en: "Do I need an appointment at In&Out Buenaventura?",
        },
        answer: {
          es: "Recomendamos reservar cita online para asegurar tu franja horaria, especialmente para cejas con hilo, nanoblading, Indiba y pedicura en el centro de Málaga.",
          en: "We recommend booking online to secure your preferred time slot, especially for eyebrow threading, nanoblading, Indiba, and pedicures in central Málaga.",
        },
      },
      {
        question: {
          es: "¿Atendéis también en inglés a residentes y visitantes en Málaga centro?",
          en: "Do you welcome English-speaking clients in Málaga Old Town?",
        },
        answer: {
          es: "Sí, puedes consultar precios y reservar online en inglés o español y nuestro equipo te atenderá encantado en pleno centro de Málaga.",
          en: "Yes, you can browse prices and book online in English or Spanish and visit us right in central Málaga.",
        },
      },
    ],
  },
  portanueva: {
    zoneLabel: {
      es: "Puerta Nueva · Centro y Carretería, Málaga",
      en: "Puerta Nueva · Central Málaga",
    },
    seoTitle: {
      es: "Centro de Estética Puertanueva, Málaga · In&Out Belleza",
      en: "Beauty Salon Puertanueva, Málaga · In&Out Belleza",
    },
    metaDescription: {
      es: "In&Out Belleza Puertanueva en el centro de Málaga. Depilación con hilo, radiofrecuencia Indiba, faciales, depilación eléctrica, lifting de pestañas, manicura y pedicura.",
      en: "In&Out Belleza Puertanueva in central Málaga. Eyebrow threading, Indiba, facials, electrolysis, lash lift, manicure & pedicure. Online booking.",
    },
    introParagraph: {
      es: "Nuestro centro In&Out Belleza Puertanueva, junto a Calle Carretería y el corazón de Málaga, ofrece una experiencia cuidada y tranquila para tus citas de cejas con hilo, tratamientos faciales y corporales Indiba, depilación eléctrica, manicura y pedicura.",
      en: "Our In&Out Belleza Puertanueva studio near Calle Carretería in central Málaga delivers serene cabins for eyebrow threading, Indiba facial and body treatments, electrolysis, manicure, and pedicure.",
    },
    accessNote: {
      es: "Acceso cómodo desde Calle Carretería, Pasillo de Santa Isabel y el casco histórico de Málaga.",
      en: "Easy walking access from Calle Carretería, Pasillo de Santa Isabel, and Málaga's historic center.",
    },
    faqs: [
      {
        question: {
          es: "¿Qué horarios tiene In&Out Belleza Puertanueva?",
          en: "What are the opening hours for In&Out Belleza Puertanueva?",
        },
        answer: {
          es: "Puedes consultar el horario actualizado día a día y posibles festivos en el panel de horarios de esta página y reservar cita online en segundos.",
          en: "You can check live daily hours and any holiday closures in the schedule panel on this page and book online in seconds.",
        },
      },
      {
        question: {
          es: "¿Puedo comprar o canjear tarjetas regalo en Puertanueva?",
          en: "Can I redeem gift cards at In&Out Puertanueva?",
        },
        answer: {
          es: "Sí, todas nuestras tarjetas regalo y bonos de In&Out Belleza son válidos en nuestros 3 centros de Málaga: Salitre, Buenaventura y Puertanueva.",
          en: "Yes, all In&Out Belleza gift cards and packs are valid across all 3 Málaga studios: Salitre, Buenaventura, and Puertanueva.",
        },
      },
    ],
  },
};

/** Resolves tailored Local SEO copy for a Málaga studio with safe fallback. */
export function getCenterSeoProfile(center: PublicCenter): CenterSeoProfile {
  const existing = CENTER_SEO_PROFILES[center.id.toLowerCase()];
  if (existing) return existing;

  const displayName = getCenterDisplayName(center);
  return {
    zoneLabel: { es: `${displayName} · Málaga`, en: `${displayName} · Málaga` },
    seoTitle: {
      es: `Centro de Estética ${displayName} en Málaga | In&Out Belleza`,
      en: `${displayName} Beauty Salon in Málaga | In&Out Belleza`,
    },
    metaDescription: {
      es: `In&Out Belleza ${displayName} en Málaga (${center.address}). Depilación con hilo, Indiba, faciales, manicura y pedicura con reserva online.`,
      en: `In&Out Belleza ${displayName} in Málaga (${center.address}). Eyebrow threading, Indiba, facials, manicure & pedicure with online booking.`,
    },
    introParagraph: {
      es: `Visita In&Out Belleza ${displayName} en ${center.address}, Málaga, para disfrutar de nuestros tratamientos faciales, corporales, cejas con hilo y manicura.`,
      en: `Visit In&Out Belleza ${displayName} at ${center.address}, Málaga for signature facials, body rituals, eyebrow threading, and nail care.`,
    },
    accessNote: {
      es: center.address,
      en: center.address,
    },
    faqs: [],
  };
}

/** Extracts localized FAQ items for a Málaga studio page. */
export function getCenterFaqs(center: PublicCenter, locale: Locale): SeoFaqItem[] {
  return getCenterSeoProfile(center).faqs.map((faq) => ({
    question: faq.question[locale],
    answer: faq.answer[locale],
  }));
}
