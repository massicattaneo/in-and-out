import type { LocalizedText } from "../i18n";

export interface LocalizedFaqEntry {
  question: LocalizedText;
  answer: LocalizedText;
}

export interface CategorySeoGuide {
  h1: LocalizedText;
  seoTitlePrefix: LocalizedText;
  metaSummary: LocalizedText;
  introHeading: LocalizedText;
  introParagraphs: readonly LocalizedText[];
  highlights: readonly LocalizedText[];
  faqs: readonly LocalizedFaqEntry[];
}

/** High-priority editorial SEO guides aligned with top Málaga non-brand search demand (ES + EN). */
export const PRIMARY_CATEGORY_SEO_GUIDES: Record<string, CategorySeoGuide> = {
  "radiofrecuencia indiba": {
    h1: {
      es: "Radiofrecuencia Indiba en Málaga",
      en: "Indiba Radiofrequency in Málaga",
    },
    seoTitlePrefix: {
      es: "Indiba Facial y Corporal en Málaga",
      en: "Indiba Facial & Body Radiofrequency in Málaga",
    },
    metaSummary: {
      es: "Tratamientos de radiofrecuencia Indiba facial y corporal en Málaga. Reafirmación, luminosidad y remodelación sin dolor en Salitre, Buenaventura y Puertanueva.",
      en: "Indiba facial and body radiofrequency in Málaga. Non-invasive lifting, glow, and sculpting across our Salitre, Buenaventura, and Puertanueva studios.",
    },
    introHeading: {
      es: "Indiba facial y corporal en nuestros 3 centros de Málaga",
      en: "Indiba facial & body treatments in Málaga",
    },
    introParagraphs: [
      {
        es: "La radiofrecuencia pro-iónica Indiba trabaja a 448 kHz para activar la regeneración celular desde el interior, estimular el colágeno y mejorar la firmeza del rostro y el cuerpo sin agujas ni tiempo de recuperación.",
        en: "Pro-ionic Indiba radiofrequency works at 448 kHz to boost cellular regeneration, stimulate collagen synthesis, and visibly firm face and body contours with zero downtime.",
      },
      {
        es: "En In&Out Belleza Málaga personalizamos cada sesión de Indiba facial (efecto lifting, contorno de ojos, luminosidad y óvalo facial) e Indiba corporal (reafirmación, celulitis y remodelación) en nuestros centros de Calle Salitre, Buenaventura y Puertanueva.",
        en: "At In&Out Belleza Málaga we tailor every Indiba facial (lifting, eye contour, glow) and Indiba body session (firming, cellulite, sculpting) at our Salitre, Buenaventura, and Puertanueva studios.",
      },
    ],
    highlights: [
      {
        es: "Indiba Facial: efecto buena cara inmediato, firmeza y luminosidad",
        en: "Indiba Facial: immediate glow, lifting, and skin tightening",
      },
      {
        es: "Indiba Corporal: remodelación, drenaje y mejora de la piel de naranja",
        en: "Indiba Body: sculpting, lymphatic drainage, and smoother skin",
      },
      {
        es: "Indoloro, agradable y apto durante todo el año en Málaga",
        en: "Painless, relaxing, and safe year-round in Málaga",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿Cuántas sesiones de Indiba facial o corporal se recomiendan?",
          en: "How many Indiba facial or body sessions are recommended?",
        },
        answer: {
          es: "Desde la primera sesión se nota la piel más luminosa y firme. Para resultados duraderos solemos recomendar un protocolo de 6 a 10 sesiones y mantenimiento mensual, que ajustamos tras valorar tu piel en cabina.",
          en: "Skin feels brighter and firmer from the first session. For lasting results we typically recommend a course of 6 to 10 sessions followed by monthly maintenance tailored to your skin.",
        },
      },
      {
        question: {
          es: "¿Cuál es la diferencia entre Indiba facial e Indiba corporal?",
          en: "What is the difference between Indiba facial and Indiba body?",
        },
        answer: {
          es: "Ambas emplean la misma tecnología pro-iónica de 448 kHz con electrodos y cosmética específica: Indiba facial se enfoca en colágeno, arrugas finas y óvalo facial, mientras que Indiba corporal actúa sobre flacidez, retención y remodelación.",
          en: "Both use 448 kHz pro-ionic technology with tailored electrodes and actives: Indiba facial targets collagen, fine lines, and jawline definition, while Indiba body targets firmness, circulation, and contouring.",
        },
      },
      {
        question: {
          es: "¿Se puede hacer Indiba en verano o antes de un evento?",
          en: "Can I get Indiba before an event or in summer?",
        },
        answer: {
          es: "Sí. Indiba no es fotosensibilizante ni deja marcas, por lo que es uno de los tratamientos favoritos en Málaga antes de bodas, eventos o durante los meses de sol.",
          en: "Yes. Indiba is non-photosensitizing and leaves no redness, making it ideal before events and throughout the sunny Málaga summer.",
        },
      },
    ],
  },
  nanobrows: {
    h1: {
      es: "Nanoblading y Nanobrows en Málaga",
      en: "Nanoblading & Nanobrows in Málaga",
    },
    seoTitlePrefix: {
      es: "Nanoblading y Nanobrows en Málaga · Precio",
      en: "Nanoblading & Nanobrows in Málaga · Prices",
    },
    metaSummary: {
      es: "Nanoblading y Nanobrows en Málaga con diseño hiperrealista pelo a pelo. Consulta precios transparentes, repaso mensual y reserva online en In&Out Belleza.",
      en: "Hyper-realistic Nanoblading & Nanobrows in Málaga. View transparent prices, touch-up sessions, and book online at In&Out Belleza.",
    },
    introHeading: {
      es: "Nanoblading de cejas en Málaga: precio, técnica y resultados naturales",
      en: "Nanoblading eyebrows in Málaga: pricing, technique & natural results",
    },
    introParagraphs: [
      {
        es: "El nanoblading (o Nanobrows) es la evolución más delicada del diseño semipermanente de cejas: utiliza nano-agujas ultrafinas para dibujar trazos pelo a pelo suaves, precisos y respetuosos incluso con pieles sensibles o mixtas.",
        en: "Nanoblading (Nanobrows) is the most refined semi-permanent brow technique, using ultra-fine nano needles to create feathery hair-like strokes that heal softly even on sensitive or combination skin.",
      },
      {
        es: "Antes de empezar realizamos un visagismo personalizado adaptado a tus facciones y tono natural. Todos nuestros precios de nanoblading en Málaga están publicados de forma transparente, incluyendo opciones de retoque mensual y mantenimiento.",
        en: "Every appointment begins with custom brow mapping tailored to your facial symmetry and natural tone, with transparent pricing covering initial design, touch-up, and color refresh.",
      },
    ],
    highlights: [
      {
        es: "Trazos ultrafinos pelo a pelo con acabado natural y suave",
        en: "Ultra-fine hair-like strokes with a soft, natural healed finish",
      },
      {
        es: "Diseño y visagismo previo personalizado para tu rostro",
        en: "Bespoke facial mapping before any pigment is applied",
      },
      {
        es: "Precios cerrados en Málaga para diseño inicial y repasos",
        en: "Clear Málaga pricing for initial design and touch-ups",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿Cuál es el precio del nanoblading en Málaga en In&Out?",
          en: "How much does nanoblading cost in Málaga at In&Out?",
        },
        answer: {
          es: "Puedes ver el precio actualizado de cada sesión de diseño Nanobrows, repaso mensual y refresco de color justo arriba en esta misma página, con reserva online directa.",
          en: "You can check the live price for initial Nanobrows design, monthly touch-up, and color refresh directly above on this page and book online.",
        },
      },
      {
        question: {
          es: "¿En qué se diferencia el nanoblading del microblading tradicional?",
          en: "What is the difference between nanoblading and microblading?",
        },
        answer: {
          es: "El nanoblading emplea una aguja todavía más fina y flexible que permite trazos más delicados, menor molestia y mejor retención del pigmento en una mayor variedad de tipos de piel.",
          en: "Nanoblading uses an even finer, flexible nano needle for softer strokes, gentler healing, and better pigment retention across more skin types.",
        },
      },
      {
        question: {
          es: "¿Cuánto dura el resultado de Nanobrows?",
          en: "How long do Nanobrows results last?",
        },
        answer: {
          es: "Tras el repaso inicial, el resultado suele mantenerse entre 12 y 24 meses según el tipo de piel y los cuidados diarios.",
          en: "After the initial touch-up, results typically last 12 to 24 months depending on skin type and daily skincare.",
        },
      },
    ],
  },
  "depilacion electrica": {
    h1: {
      es: "Depilación Eléctrica en Málaga",
      en: "Electrolysis Hair Removal in Málaga",
    },
    seoTitlePrefix: {
      es: "Depilación Eléctrica Definitiva en Málaga",
      en: "Electrolysis Permanent Hair Removal in Málaga",
    },
    metaSummary: {
      es: "Depilación eléctrica definitiva pelo a pelo en Málaga. Eficaz en pelo blanco, rubio, fino o facial y cualquier fototipo. Reserva tu sesión en In&Out Belleza.",
      en: "Permanent electrolysis hair removal in Málaga. Effective on white, blonde, fine, or facial hair across all skin tones. Book online at In&Out Belleza.",
    },
    introHeading: {
      es: "La única depilación definitiva eficaz en pelo blanco, rubio o hormonal",
      en: "The only permanent hair removal for blonde, white, and fine hair",
    },
    introParagraphs: [
      {
        es: "La depilación eléctrica actúa directamente sobre cada folículo piloso de forma individual, lo que la convierte en el único método definitivo eficaz incluso en vello blanco, canoso, rubio, pelirrojo o muy fino donde el láser no funciona.",
        en: "Electrolysis treats each individual hair follicle directly, making it the only truly permanent method effective on white, grey, blonde, red, or fine facial hair where laser cannot work.",
      },
      {
        es: "Es especialmente demandada en Málaga para zonas faciales (mentón, labio superior, patillas, entrecejo), remates tras depilación láser y pieles bronceadas durante todo el año.",
        en: "It is ideal in Málaga for facial areas (chin, upper lip, brow detailing), finishing stubborn hairs after laser, and tanned skin year-round.",
      },
    ],
    highlights: [
      {
        es: "Eficaz en cualquier color de vello (incluido blanco y rubio) y piel",
        en: "Works on every hair color (including white and blonde) and skin tone",
      },
      {
        es: "Precisión pelo a pelo ideal para rostro y remates post-láser",
        en: "Hair-by-hair precision ideal for facial areas and post-laser touch-ups",
      },
      {
        es: "Especialistas cualificadas en nuestros centros de Málaga",
        en: "Qualified electrolysis specialists in our Málaga studios",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿La depilación eléctrica sirve para pelo blanco o rubio?",
          en: "Does electrolysis work on white or blonde hair?",
        },
        answer: {
          es: "Sí. A diferencia del láser, la depilación eléctrica no depende de la melanina del pelo, por lo que elimina de forma definitiva vello blanco, canoso, rubio o fino.",
          en: "Yes. Unlike laser, electrolysis does not rely on hair pigment, so it permanently removes white, grey, blonde, and fine hair.",
        },
      },
      {
        question: {
          es: "¿Cómo se tarifica la depilación eléctrica?",
          en: "How are electrolysis sessions priced?",
        },
        answer: {
          es: "Las sesiones se ajustan al tiempo necesario según la densidad y la zona a tratar (desde sesiones cortas de mantenimiento facial hasta sesiones más amplias).",
          en: "Sessions are booked by duration based on the area and hair density, from quick facial sessions to longer appointments.",
        },
      },
    ],
  },
  "depilacion con hilo": {
    h1: {
      es: "Depilación con Hilo y Cejas en Málaga",
      en: "Eyebrow Threading in Málaga",
    },
    seoTitlePrefix: {
      es: "Depilación con Hilo y Cejas en Málaga",
      en: "Eyebrow Threading & Brow Design in Málaga",
    },
    metaSummary: {
      es: "Pioneros en depilación con hilo y diseño de cejas en Málaga. Precisión milimétrica para cejas, labio y rostro sin irritar la piel. 3 centros en Málaga.",
      en: "Eyebrow threading pioneers in Málaga. Precision brow shaping and gentle facial hair removal across 3 Málaga studios. Book online today.",
    },
    introHeading: {
      es: "Pioneros en depilación de cejas con hilo en Málaga",
      en: "Málaga's eyebrow threading specialists",
    },
    introParagraphs: [
      {
        es: "Fuimos pioneros en traer la depilación con hilo a Málaga y hemos perfeccionado el diseño de cejas respetando la estructura natural de cada mirada. El hilo de algodón 100% extrae el vello de raíz con precisión milimétrica y sin calor ni ceras.",
        en: "As eyebrow threading pioneers in Málaga, we sculpt clean, symmetrical brows using 100% cotton thread with zero wax or heat—ideal for sensitive skin.",
      },
      {
        es: "Realizamos diseño de cejas con hilo, labio superior y depilación facial completa en nuestros 3 centros de Málaga (Salitre, Buenaventura y Puertanueva), con cita online rápida en 15–20 minutos.",
        en: "Book eyebrow threading, upper lip, or full facial threading in 15–20 minutes across our 3 Málaga studios (Salitre, Buenaventura, and Puertanueva).",
      },
    ],
    highlights: [
      {
        es: "100% suave con pieles sensibles, reactivas o con tratamientos faciales",
        en: "Gentle on sensitive, reactive, or retinol-treated skin",
      },
      {
        es: "Diseño de cejas simétrico y definido sin tirones ni quemaduras",
        en: "Crisp, symmetrical brow shaping without tugging or heat",
      },
      {
        es: "3 centros en Málaga centro y zona Vialia con reserva online",
        en: "3 central Málaga studios with fast online booking",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿Cuánto dura una cita de depilación de cejas con hilo?",
          en: "How long does eyebrow threading take?",
        },
        answer: {
          es: "Una sesión de diseño y depilación de cejas con hilo dura unos 15–20 minutos y el resultado se mantiene limpio entre 3 y 4 semanas.",
          en: "An eyebrow threading session takes around 15–20 minutes and keeps brows neatly shaped for 3 to 4 weeks.",
        },
      },
      {
        question: {
          es: "¿Es recomendable la depilación con hilo para piel sensible?",
          en: "Is threading good for sensitive skin?",
        },
        answer: {
          es: "Sí, es la técnica más respetuosa para el rostro porque no aplica calor ni productos adhesivos sobre la piel y evita la irritación habitual de la cera.",
          en: "Yes, threading is the gentlest facial hair removal method because no hot wax or adhesives touch the skin.",
        },
      },
    ],
  },
};
