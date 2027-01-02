import type { CategorySeoGuide } from "./categorySeoGuidesPrimary";

/** Editorial SEO guides for secondary treatment categories in Málaga (ES + EN). */
export const SECONDARY_CATEGORY_SEO_GUIDES: Record<string, CategorySeoGuide> = {
  beauty: {
    h1: {
      es: "Manicura, Pedicura y Lifting de Pestañas en Málaga",
      en: "Manicure, Pedicure & Lash Lift in Málaga",
    },
    seoTitlePrefix: {
      es: "Manicura, Pedicura y Lifting de Pestañas en Málaga",
      en: "Manicure, Pedicure & Lash Lift in Málaga",
    },
    metaSummary: {
      es: "Manicura, pedicura spa, esmaltado semipermanente OPI, lifting de pestañas con keratina y laminado de cejas en Málaga. Reserva online en nuestros 3 centros.",
      en: "Manicure, spa pedicure, gel polish, keratin lash lift, brow lamination, and makeup in Málaga. Easy online booking across 3 central studios.",
    },
    introHeading: {
      es: "Uñas, pedicura, pestañas y belleza exprés en el centro de Málaga",
      en: "Nails, pedicure, lash lift & brow lamination in Málaga",
    },
    introParagraphs: [
      {
        es: "Nuestra carta Beauty reúne los servicios esenciales para manos, pies y mirada en Málaga: manicura y pedicura tradicional o semipermanente con esmaltes profesionales, lifting de pestañas con keratina, tinte y laminado de cejas y maquillaje para eventos.",
        en: "Our Beauty menu brings together Málaga's favorite nail and eye treatments: classic and gel manicure & pedicure, keratin lash lift, brow lamination, tinting, and event makeup.",
      },
      {
        es: "Cuidamos la higiene, la salud de la uña natural y el acabado impecable en nuestros 3 centros de Málaga (Salitre, Buenaventura y Puertanueva), ideales tanto para residentes como si estás de visita en la ciudad.",
        en: "We prioritize nail health, strict hygiene, and long-lasting finishes at our 3 central Málaga locations—ideal for locals and visitors alike.",
      },
    ],
    highlights: [
      {
        es: "Manicura y pedicura clásica o semipermanente de larga duración",
        en: "Classic and long-wear gel manicure & spa pedicure",
      },
      {
        es: "Lifting de pestañas con keratina y laminado de cejas sin dañar el pelo",
        en: "Keratin lash lift and brow lamination with natural results",
      },
      {
        es: "Reserva online inmediata en español o inglés en 3 centros de Málaga",
        en: "Instant online booking in English or Spanish across 3 Málaga studios",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿Cuánto dura el lifting de pestañas con keratina?",
          en: "How long does a keratin lash lift last?",
        },
        answer: {
          es: "El efecto curvado y elevado del lifting de pestañas dura entre 6 y 8 semanas, siguiendo el ciclo natural de renovación de la pestaña.",
          en: "A keratin lash lift lasts 6 to 8 weeks, following your natural lash renewal cycle.",
        },
      },
      {
        question: {
          es: "¿Puedo reservar manicura y pedicura juntas online?",
          en: "Can I book a manicure and pedicure together online?",
        },
        answer: {
          es: "Sí, puedes añadir ambos tratamientos en una sola cita desde nuestra reserva online eligiendo el centro de Málaga y la hora que mejor te venga.",
          en: "Yes, you can select both manicure and pedicure in a single online booking and choose your preferred Málaga studio and time.",
        },
      },
    ],
  },
  "depilacion con cera": {
    h1: {
      es: "Depilación con Cera en Málaga",
      en: "Waxing in Málaga",
    },
    seoTitlePrefix: {
      es: "Depilación con Cera en Málaga",
      en: "Waxing Hair Removal in Málaga",
    },
    metaSummary: {
      es: "Depilación con cera tibia y caliente de baja fusión en Málaga para piernas, ingles, axilas y cuerpo. Piel suave sin irritación en In&Out Belleza.",
      en: "Gentle warm and hot waxing in Málaga for legs, bikini, underarms, and full body. Hygienic studios in central Málaga with online booking.",
    },
    introHeading: {
      es: "Depilación con cera higiénica y respetuosa con tu piel en Málaga",
      en: "Gentle, hygienic waxing across our Málaga studios",
    },
    introParagraphs: [
      {
        es: "Trabajamos con ceras de baja fusión y protocolos de máxima higiene para lograr una depilación eficaz, rápida y confortable en zonas corporales y delicadas (piernas, axilas, ingles, brazos y espalda).",
        en: "We use gentle low-temperature waxes and strict hygiene standards for fast, thorough, and comfortable body and bikini waxing in Málaga.",
      },
    ],
    highlights: [
      {
        es: "Ceras de baja fusión suaves con pieles sensibles",
        en: "Low-temperature wax formulas gentle on sensitive skin",
      },
      {
        es: "Servicios rápidos para mujer y hombre en 3 centros de Málaga",
        en: "Quick waxing sessions for women and men across 3 Málaga studios",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿Cuánto debe medir el vello para la depilación con cera?",
          en: "How long should hair be before waxing?",
        },
        answer: {
          es: "Lo ideal es un mínimo de 4–5 mm (aproximadamente 2 a 3 semanas tras el rasurado) para que la cera agarre de raíz con una sola pasada.",
          en: "Hair should be at least 4–5 mm long (about 2–3 weeks after shaving) for clean removal from the root.",
        },
      },
    ],
  },
  faciales: {
    h1: {
      es: "Tratamientos Faciales y Limpieza Facial en Málaga",
      en: "Facial Treatments & Deep Cleansing in Málaga",
    },
    seoTitlePrefix: {
      es: "Limpieza Facial y Tratamientos Faciales en Málaga",
      en: "Facials & Deep Skin Cleansing in Málaga",
    },
    metaSummary: {
      es: "Limpieza facial profunda, hidratación, luminosidad y tratamientos faciales personalizados en Málaga. Diagnóstico profesional en Salitre, Buenaventura y Puertanueva.",
      en: "Deep cleansing facials, hydration, glow, and customized skincare treatments in Málaga. Book online at our 3 central studios.",
    },
    introHeading: {
      es: "Higiene facial profunda y protocolos a medida en Málaga",
      en: "Bespoke facials tailored to your skin in Málaga",
    },
    introParagraphs: [
      {
        es: "Cada piel tiene necesidades distintas según la estación y su estado actual. En In&Out Belleza Málaga combinamos higiene facial profunda, exfoliación controlada y cosmética profesional de alta eficacia para devolver equilibrio, luminosidad y confort al rostro.",
        en: "Every facial at In&Out Belleza Málaga starts with a skin assessment, combining deep pore cleansing, gentle exfoliation, and high-performance skincare for lasting radiance.",
      },
    ],
    highlights: [
      {
        es: "Diagnóstico previo para adaptar activos a tu tipo de piel",
        en: "Personalized skin consultation before every facial",
      },
      {
        es: "Limpieza facial profunda, hidratación, vitamina C y antiedad",
        en: "Deep cleansing, hydration, vitamin C glow, and anti-aging protocols",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿Cada cuánto tiempo conviene hacerse una limpieza facial profesional?",
          en: "How often should I get a professional facial?",
        },
        answer: {
          es: "Recomendamos una higiene facial cada 4 a 8 semanas, o al menos en cada cambio de estación, para mantener el poro limpio y potenciar tu rutina diaria.",
          en: "We recommend a professional facial every 4 to 8 weeks—or at every seasonal shift—to keep pores clear and boost your daily routine.",
        },
      },
    ],
  },
  "biologique recherche": {
    h1: {
      es: "Biologique Recherche en Málaga",
      en: "Biologique Recherche Facials in Málaga",
    },
    seoTitlePrefix: {
      es: "Biologique Recherche en Málaga · Centro Autorizado",
      en: "Biologique Recherche in Málaga · Authorized Studio",
    },
    metaSummary: {
      es: "Centro autorizado Biologique Recherche en Málaga. Tratamientos faciales de cabina y asesoramiento en cosmética Biologique Recherche en In&Out Belleza.",
      en: "Authorized Biologique Recherche studio in Málaga. Clinical cabin facials and tailored product guidance at In&Out Belleza.",
    },
    introHeading: {
      es: "Protocolos de cabina y cosmética Biologique Recherche en Málaga",
      en: "Authorized Biologique Recherche protocols in Málaga",
    },
    introParagraphs: [
      {
        es: "Como centro autorizado Biologique Recherche en Málaga, aplicamos la metodología clínica de la firma francesa basada en el diagnóstico de tu Instante de Piel, activos botánicos y marinos en alta concentración y técnicas manuales remodelantes.",
        en: "As an authorized Biologique Recherche center in Málaga, we follow the French clinical methodology tailored to your Skin Instant with concentrated actives and sculpting manual techniques.",
      },
    ],
    highlights: [
      {
        es: "Diagnóstico personalizado según tu Instante de Piel",
        en: "Personalized Skin Instant diagnosis before treatment",
      },
      {
        es: "Protocolos exclusivos de cabina y venta de productos autorizada",
        en: "Authentic cabin protocols and authorized retail advice",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿Puedo comprar productos Biologique Recherche con asesoramiento en Málaga?",
          en: "Can I buy Biologique Recherche products with consultation in Málaga?",
        },
        answer: {
          es: "Sí. En nuestros centros de Málaga y en nuestra tienda online para clientes registrados te ayudamos a elegir los productos adecuados para tu Instante de Piel.",
          en: "Yes. Both in our Málaga studios and through our registered-client online shop, our specialists guide you to the right routine for your Skin Instant.",
        },
      },
    ],
  },
  microblading: {
    h1: {
      es: "Microblading de Cejas en Málaga",
      en: "Eyebrow Microblading in Málaga",
    },
    seoTitlePrefix: {
      es: "Microblading de Cejas en Málaga",
      en: "Eyebrow Microblading in Málaga",
    },
    metaSummary: {
      es: "Microblading pelo a pelo en Málaga con diseño personalizado, pigmentos seguros y acabado natural. Consulta precios y reserva cita en In&Out Belleza.",
      en: "Natural hair-stroke eyebrow microblading in Málaga with custom brow mapping and transparent prices. Book online at In&Out Belleza.",
    },
    introHeading: {
      es: "Diseño semipermanente de cejas pelo a pelo en Málaga",
      en: "Hair-stroke semi-permanent brows in Málaga",
    },
    introParagraphs: [
      {
        es: "El microblading reconstruye y rellena cejas despobladas o asimétricas dibujando pelo a pelo con precisión artesanal para lograr una mirada expresiva y armoniosa.",
        en: "Microblading fills sparse or uneven brows with fine, hand-drawn hair strokes designed to frame your eyes naturally.",
      },
    ],
    highlights: [
      {
        es: "Visagismo previo adaptado a la armonía de tu rostro",
        en: "Custom facial mapping before every procedure",
      },
      {
        es: "Opciones de diseño inicial, relleno y repaso anual",
        en: "Initial design, fill, and annual touch-up options",
      },
    ],
    faqs: [
      {
        question: {
          es: "¿El microblading incluye estudio previo de la forma?",
          en: "Does microblading include brow shape mapping?",
        },
        answer: {
          es: "Sí, siempre diseñamos y validamos contigo la forma y el tono antes de comenzar el tratamiento.",
          en: "Yes, we always map and confirm the brow shape and pigment tone with you before starting.",
        },
      },
    ],
  },
};
