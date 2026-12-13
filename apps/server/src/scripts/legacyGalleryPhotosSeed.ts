import type { GalleryCategoryId, GalleryLocalizedTitle } from "@in-and-out/domain";

export interface LegacyGalleryPhotoSeedItem {
  id: string;
  file: string;
  category: GalleryCategoryId;
  title: GalleryLocalizedTitle;
  featured?: boolean;
}

export const LEGACY_GALLERY_PHOTO_SEEDS: readonly LegacyGalleryPhotoSeedItem[] = [
  {
    id: "078-puertanueva",
    file: "078---nuevo-centro-malaga-in-and-out-puertanueva.jpg",
    category: "centers",
    title: {
      es: "Centro In&Out Belleza Puerta Nueva, Málaga",
      en: "In&Out Belleza Puerta Nueva studio, Málaga",
    },
    featured: true,
  },
  {
    id: "078-nanobrows",
    file: "078---cejas-perfectas-nanobrows-microblading-phybrows-malaga-depilacion-hilo.jpg",
    category: "brows",
    title: {
      es: "Diseño de cejas perfectas, Nanobrows y Microblading",
      en: "Perfect brow design, Nanobrows & Microblading",
    },
    featured: true,
  },
  {
    id: "077-microblading-hilo",
    file: "077---cejas-microblaiding-nanobrows-depilacion-hilo-.jpg",
    category: "brows",
    title: {
      es: "Microblading pelo a pelo y depilación con hilo",
      en: "Hair-stroke Microblading & threading",
    },
    featured: true,
  },
  {
    id: "059-instalaciones",
    file: "059---instalaciones-centro-de-belleza-malaga-interior-decoracion.jpg",
    category: "centers",
    title: {
      es: "Interior y decoración de nuestros centros en Málaga",
      en: "Interior design at our Málaga beauty studios",
    },
    featured: true,
  },
  {
    id: "068-natura-bisse-vitc",
    file: "068---natura-bisse-malaga-faciales-vitamina-c.jpg",
    category: "facials",
    title: {
      es: "Tratamientos faciales con Vitamina C de Natura Bissé",
      en: "Natura Bissé Vitamin C facial treatments",
    },
    featured: true,
  },
  {
    id: "055-fedua-manicura",
    file: "055--fedua-italia-esmaltes-manicura-centro-de-belleza.jpg",
    category: "nails",
    title: {
      es: "Esmaltes italianos Fedua y manicura de autor",
      en: "Fedua Italian nail lacquers & signature manicure",
    },
    featured: true,
  },
  {
    id: "076-shading-pmu",
    file: "076---cejas-microblaiding-shading-cejas-perfectas-nanobrows-pmu-.jpg",
    category: "brows",
    title: {
      es: "Microblading y Shading PMU de acabado natural",
      en: "Natural-finish Microblading & PMU Shading",
    },
  },
  {
    id: "075-nanobrows-phibrows",
    file: "075--nanobrows-cejas-microblaiding-cejas-perfectas-phybrows.jpg",
    category: "brows",
    title: {
      es: "Nanobrows y diseño personalizado de cejas",
      en: "Nanobrows & bespoke brow architecture",
    },
  },
  {
    id: "074-pmu-5",
    file: "074---microbladingnanobrowspmu5.jpg",
    category: "brows",
    title: {
      es: "Resultado real de Microblading y Nanobrows",
      en: "Real Microblading & Nanobrows result",
    },
  },
  {
    id: "074-pmu-5-1",
    file: "074---microbladingnanobrowspmu5-1.jpg",
    category: "brows",
    title: {
      es: "Detalle de trazo Nanobrows y PMU",
      en: "Close-up Nanobrows & PMU stroke detail",
    },
  },
  {
    id: "073-pmu-4",
    file: "073---microbladingnanobrowspmu4.jpg",
    category: "brows",
    title: {
      es: "Simetría y definición en Microblading",
      en: "Symmetry and definition in Microblading",
    },
  },
  {
    id: "073-pmu-4-1",
    file: "073---microbladingnanobrowspmu4-1.jpg",
    category: "brows",
    title: {
      es: "Acabado natural de cejas Nanobrows",
      en: "Natural Nanobrows finish",
    },
  },
  {
    id: "072-pmu-3-1",
    file: "072---microbladingnanobrowspmu3-1.jpg",
    category: "brows",
    title: {
      es: "Corrección y relleno de cejas con Nanobrows",
      en: "Brow restoration & fullness with Nanobrows",
    },
  },
  {
    id: "072-pmu-3",
    file: "072---microbladingnanobrowspmu3.jpg",
    category: "brows",
    title: {
      es: "Microblading personalizado según facciones",
      en: "Microblading tailored to facial features",
    },
  },
  {
    id: "071-pmu-2",
    file: "071---microbladingnanobrowspmu2.jpg",
    category: "brows",
    title: {
      es: "Micropigmentación de cejas pelo a pelo",
      en: "Hair-by-hair brow micropigmentation",
    },
  },
  {
    id: "071-pmu-2-1",
    file: "071---microbladingnanobrowspmu2-1.jpg",
    category: "brows",
    title: {
      es: "Resultado inmediato de Nanobrows PMU",
      en: "Immediate Nanobrows PMU result",
    },
  },
  {
    id: "070-pmu-1",
    file: "070---microbladingnanobrowspmu1.jpg",
    category: "brows",
    title: {
      es: "Cejas definidas con técnica Microblading",
      en: "Defined brows with Microblading technique",
    },
  },
  {
    id: "070-pmu-1-1",
    file: "070---microbladingnanobrowspmu1-1.jpg",
    category: "brows",
    title: {
      es: "Diseño de mirada y Nanobrows en Málaga",
      en: "Eye framing & Nanobrows in Málaga",
    },
  },
  {
    id: "069-pmu",
    file: "069---microbladingnanobrowspmu.jpg",
    category: "brows",
    title: {
      es: "Antes y después de Microblading en In&Out",
      en: "Microblading transformation at In&Out",
    },
  },
  {
    id: "069-pmu-1",
    file: "069---microbladingnanobrowspmu-1.jpg",
    category: "brows",
    title: {
      es: "Estudio de visagismo para cejas perfectas",
      en: "Brow mapping for balanced, natural arches",
    },
  },
  {
    id: "061-marcas-centro",
    file: "061---centro-de-belleza-biologique-p50-natura-bisse-opi-fedua-carita-indiba.jpg",
    category: "centers",
    title: {
      es: "Selección de firmas de alta cosmética en boutique",
      en: "Curated luxury skincare boutique",
    },
  },
  {
    id: "063-lujo-malaga",
    file: "063---centro-de-belleza-malaga-lujo-beauty-malaga.jpg",
    category: "centers",
    title: {
      es: "Espacio de bienestar y estética en Málaga",
      en: "Wellness and beauty sanctuary in Málaga",
    },
  },
  {
    id: "058-cabina-cosmetica",
    file: "058---centro-de-belleza-in-and-out-lujo-cabina-cosmetica.jpg",
    category: "centers",
    title: {
      es: "Cabina privada de tratamientos faciales y corporales",
      en: "Private facial & body treatment suite",
    },
  },
  {
    id: "065-tratamientos-vip",
    file: "065---centro-de-belleza-tratamientos-vip-lujo-indiba-biologique-p50.jpg",
    category: "facials",
    title: {
      es: "Protocolos VIP con Indiba y Biologique Recherche",
      en: "VIP protocols with Indiba & Biologique Recherche",
    },
  },
  {
    id: "062-recepcion",
    file: "062---recepcion-centro-de-belleza-malaga-p50-tratamientos-faciales-indiba-biologique.jpg",
    category: "centers",
    title: {
      es: "Recepción y asesoramiento personalizado",
      en: "Reception & bespoke skincare consultation",
    },
  },
  {
    id: "064-relajacion-indiba",
    file: "064---malaga-relajacion-masajes-indiba-centro-de-belleza-.jpg",
    category: "facials",
    title: {
      es: "Relajación, masajes y tecnología Indiba",
      en: "Relaxation, massage & Indiba technology",
    },
  },
  {
    id: "060-interior-centro",
    file: "060---centro-de-belleza-interior-in-and-out-malaga-.jpg",
    category: "centers",
    title: {
      es: "Salón principal de In&Out Belleza",
      en: "Main lounge at In&Out Belleza",
    },
  },
  {
    id: "058-beautybox",
    file: "058---promocionbeautybox.jpg",
    category: "facials",
    title: {
      es: "Cofres y ediciones especiales Beauty Box",
      en: "Beauty Box curated skincare sets",
    },
  },
  {
    id: "066-vitaminac",
    file: "066---vitaminac-natura-bisse-cremas-.jpg",
    category: "facials",
    title: {
      es: "Línea C+C Vitamin de Natura Bissé",
      en: "Natura Bissé C+C Vitamin collection",
    },
  },
  {
    id: "067-natura-bisse-cocoon",
    file: "067---natura-bisse-cocoon-lujo-vip-cosmetica-malaga.jpg",
    category: "facials",
    title: {
      es: "Experiencia Cocoon de Natura Bissé en Málaga",
      en: "Natura Bissé Cocoon experience in Málaga",
    },
  },
  {
    id: "032-relax-prensa",
    file: "032---relax-time-prensa-malaga-inandout.jpg",
    category: "centers",
    title: {
      es: "Zona de descanso y lectura entre tratamientos",
      en: "Relaxation lounge between treatments",
    },
  },
  {
    id: "031-regalo-belleza",
    file: "031---centro-de-belleza-andalucia-regalo.jpg",
    category: "centers",
    title: {
      es: "Detalles y tarjetas Regala Belleza",
      en: "Gift Beauty cards & presentation",
    },
  },
  {
    id: "035-opi-toofaced",
    file: "035---opi-malaga-españa-toofaced.jpg",
    category: "nails",
    title: {
      es: "Color y esmaltado profesional con OPI",
      en: "Professional OPI nail color bar",
    },
  },
  {
    id: "057-beauty-party-expertas",
    file: "057--beauty-party-centro-de-belleza-malaga-mimate-expertas.jpg",
    category: "parties",
    title: {
      es: "Beauty Parties privadas con amigas en Málaga",
      en: "Private Beauty Parties with friends in Málaga",
    },
  },
  {
    id: "056-centro-belleza",
    file: "056-in-and-out-malaga-centro-de-belleza.jpg",
    category: "centers",
    title: {
      es: "Ambiente luminoso en nuestro estudio de Málaga",
      en: "Bright studio atmosphere in Málaga",
    },
  },
  {
    id: "054-opi-chanel-manicura",
    file: "054--opi-chanel-ysl-manicura-nails-beauty-centro-de-belleza.jpg",
    category: "nails",
    title: {
      es: "Barra de manicura con esmaltes de alta gama",
      en: "Luxury nail bar with designer lacquers",
    },
  },
  {
    id: "053-manzana",
    file: "053--manzana-centro-de-belleza-beauty-la-gran-manzana.jpg",
    category: "centers",
    title: {
      es: "La manzana verde, icono de In&Out Belleza",
      en: "The green apple, signature icon of In&Out Belleza",
    },
  },
  {
    id: "052-premios-hilo",
    file: "052--premios-belleza-depilacion-hilo-pionera-cejas-malaga.jpg",
    category: "brows",
    title: {
      es: "Pioneras en depilación con hilo y diseño de cejas",
      en: "Pioneers in brow threading & shaping in Málaga",
    },
  },
  {
    id: "051-cabina-belleza",
    file: "051--cabina-belleza-in-and-out-malaga-marbella-andalucia.jpg",
    category: "centers",
    title: {
      es: "Cabina equipada para rituales de estética avanzada",
      en: "Suite equipped for advanced aesthetic rituals",
    },
  },
  {
    id: "050-carita-paris",
    file: "050--carita-paris-cosmetica-centro-de-belleza-.jpg",
    category: "facials",
    title: {
      es: "Alta cosmética Carita Paris en cabina",
      en: "Carita Paris haute skincare in cabin",
    },
  },
  {
    id: "049-beauty-party",
    file: "049--beauty-party-centro-de-belleza-malaga.jpg",
    category: "parties",
    title: {
      es: "Celebraciones Beauty Party con brindis y mimos",
      en: "Beauty Party celebrations with treats & pampering",
    },
  },
  {
    id: "048-beauty-party-malaga",
    file: "048--beauty-party-malaga-centro-de-belleza.jpg",
    category: "parties",
    title: {
      es: "Mesa de bienvenida para Beauty Parties en Málaga",
      en: "Welcome table for Beauty Parties in Málaga",
    },
  },
  {
    id: "047-biologique-p50",
    file: "047--biologique-recherche-p50-leche-vip-02-sueros-serum.jpg",
    category: "facials",
    title: {
      es: "Lotion P50, Lait VIP O2 y sueros Biologique Recherche",
      en: "Biologique Recherche Lotion P50, Lait VIP O2 & serums",
    },
  },
  {
    id: "046-centro-estetica",
    file: "046--beauty-in-and-out-centro-de-estetica.jpg",
    category: "centers",
    title: {
      es: "Rincones cuidados al detalle en In&Out Belleza",
      en: "Thoughtfully styled spaces at In&Out Belleza",
    },
  },
  {
    id: "045-oro-facial",
    file: "045--oro-belleza-facial-centro-de-belleza.jpg",
    category: "facials",
    title: {
      es: "Tratamiento facial iluminador con velo de oro",
      en: "Illuminating gold-veil facial ritual",
    },
  },
  {
    id: "044-comfort-zone",
    file: "044--relax-tranquility-comfort-zone-belleza-italiana.jpg",
    category: "facials",
    title: {
      es: "Ritual sensorial Tranquillity de Comfort Zone",
      en: "Comfort Zone Tranquillity sensory ritual",
    },
  },
  {
    id: "043-guerlain-manicura",
    file: "043--guerlain-manicura-nails-belleza.jpg",
    category: "nails",
    title: {
      es: "Manicura de lujo con acabados brillantes",
      en: "Luxury manicure with glossy finishes",
    },
  },
  {
    id: "042-recepcion-relax",
    file: "042--relax-belleza-recepcion-centro-de-belleza-malaga.jpg",
    category: "centers",
    title: {
      es: "Bienvenida cálida en nuestra recepción",
      en: "Warm welcome at our reception desk",
    },
  },
  {
    id: "033-biologique-sueros",
    file: "033---biologiquerecherche-sueros-colageno-elastina-oligoproteinas.jpg",
    category: "facials",
    title: {
      es: "Sueros auténticos de colágeno y elastina Biologique Recherche",
      en: "Biologique Recherche collagen & elastin authentic serums",
    },
  },
  {
    id: "043-esmaltes-vip",
    file: "043---guerlein-esmaltes-manicura-belleza-cosmetica-vip.jpg",
    category: "nails",
    title: {
      es: "Paleta de esmaltes de manicura VIP",
      en: "VIP manicure polish palette",
    },
  },
  {
    id: "041-carita-piel",
    file: "041--carita-cosmetica-cuida-tu-piel-malaga-belleza.jpg",
    category: "facials",
    title: {
      es: "Cuidado facial personalizado con Carita",
      en: "Tailored facial care with Carita",
    },
  },
  {
    id: "040-carita-hidratacion",
    file: "040--carita-paris-cosmetica-cuidar-piel-hidratacion.jpg",
    category: "facials",
    title: {
      es: "Hidratación profunda facial Carita Paris",
      en: "Carita Paris deep hydration facial",
    },
  },
  {
    id: "039-decleor",
    file: "039---decleor-limpiadora-centro-de-belleza-malaga.jpg",
    category: "facials",
    title: {
      es: "Aromaterapia y limpieza facial Decléor",
      en: "Decléor aromatherapy & facial cleansing",
    },
  },
  {
    id: "038-fedua-esmaltes",
    file: "038---fedua-esmaltes-manicura-italia-in-and-out-malaga-centro-de-belleza.jpg",
    category: "nails",
    title: {
      es: "Colección de tonos Fedua Italia en exclusiva",
      en: "Exclusive Fedua Italia shade collection",
    },
  },
  {
    id: "037-manicura-chanel",
    file: "037---manicura-chanel-in-and-out-malaga-.jpg",
    category: "nails",
    title: {
      es: "Manicura clásica y cuidado de cutículas",
      en: "Classic manicure & cuticle care",
    },
  },
  {
    id: "036-maderoterapia",
    file: "036---matriskin-maderoterapia-maderox-masaje.jpg",
    category: "facials",
    title: {
      es: "Maderoterapia remodelante y masaje drenante",
      en: "Sculpting wood therapy & draining massage",
    },
  },
  {
    id: "034-depilacion-hilo",
    file: "034---inandout-malaga-centro-de-belleza-depilacionhilo.jpg",
    category: "brows",
    title: {
      es: "Especialistas en depilación facial con hilo",
      en: "Specialists in facial threading",
    },
  },
  {
    id: "030-remodeling-face",
    file: "030---biologique-recherche-remodeling-face.jpg",
    category: "facials",
    title: {
      es: "Remodeling Face de Biologique Recherche",
      en: "Biologique Recherche Remodeling Face",
    },
  },
  {
    id: "028-malaga-estudio",
    file: "028---in-and-out-malaga-octubre-2019.jpg",
    category: "centers",
    title: {
      es: "In&Out Belleza en el corazón de Málaga",
      en: "In&Out Belleza in the heart of Málaga",
    },
  },
  {
    id: "025-eau-micellaire",
    file: "025---eau-micellaire-biologique-recherche.jpg",
    category: "facials",
    title: {
      es: "Eau Micellaire Biosensible Biologique Recherche",
      en: "Biologique Recherche Eau Micellaire Biosensible",
    },
  },
  {
    id: "027-carita-octubre",
    file: "027---carita-paris-malaga-octubre-2019.jpg",
    category: "facials",
    title: {
      es: "Selección de tratamientos Carita Paris",
      en: "Carita Paris treatment selection",
    },
  },
  {
    id: "029-indiba-facial",
    file: "029---indiba-deep-beauty-facial-malaga-octubre-2019.jpg",
    category: "facials",
    title: {
      es: "Radiofrecuencia facial Indiba Deep Beauty",
      en: "Indiba Deep Beauty facial radiofrequency",
    },
  },
  {
    id: "023-indiba-pro",
    file: "023---indiba-professional.jpeg",
    category: "facials",
    title: {
      es: "Tecnología Indiba profesional en cabina",
      en: "Professional Indiba technology in cabin",
    },
  },
  {
    id: "024-indiba-deep",
    file: "024---indiba-deep-beauty.jpeg",
    category: "facials",
    title: {
      es: "Rejuvenecimiento celular con Indiba Deep Beauty",
      en: "Cellular rejuvenation with Indiba Deep Beauty",
    },
  },
  {
    id: "022-tarjeta-regalo",
    file: "022---tarjeta-regalo.jpg",
    category: "centers",
    title: {
      es: "Tarjeta regalo personalizada In&Out Belleza",
      en: "Personalized In&Out Belleza gift card",
    },
  },
  {
    id: "021-mascarilla-oro",
    file: "021---mascarilla-de-oro-malaga-in-and-out.jpeg",
    category: "facials",
    title: {
      es: "Mascarilla facial de oro 24K iluminadora",
      en: "Illuminating 24K gold facial mask",
    },
  },
  {
    id: "020-microblading-buenaventura",
    file: "020---microblading-in-and-out-buenaventura-malaga.jpeg",
    category: "brows",
    title: {
      es: "Microblading en nuestro centro de Puerta Buenaventura",
      en: "Microblading at our Puerta Buenaventura studio",
    },
  },
  {
    id: "019-faciales-alta-costura",
    file: "019---trataminetos-faciales-de-alta-costura.jpg",
    category: "facials",
    title: {
      es: "Tratamientos faciales de alta costura",
      en: "Haute couture facial treatments",
    },
  },
  {
    id: "018-mamas-bebes",
    file: "018---cosmeticas-para-mamas-y-bebes.jpg",
    category: "facials",
    title: {
      es: "Cosmética suave para mamás y pieles sensibles",
      en: "Gentle skincare for moms & sensitive skin",
    },
  },
  {
    id: "003-centro-malaga",
    file: "003---centro-belleza-in-and-out-malaga.jpg",
    category: "centers",
    title: {
      es: "Centro de estética In&Out Belleza Málaga",
      en: "In&Out Belleza aesthetic center Málaga",
    },
  },
  {
    id: "006-carita-inout",
    file: "006---carita-en-inout-malaga.jpg",
    category: "facials",
    title: {
      es: "Rituales Carita en In&Out Málaga",
      en: "Carita rituals at In&Out Málaga",
    },
  },
  {
    id: "007-productos-inout",
    file: "007---los-productos-de-inout-malaga.jpg",
    category: "facials",
    title: {
      es: "Cosmética profesional disponible en tienda",
      en: "Professional skincare available in-store",
    },
  },
  {
    id: "005-decleor-inout",
    file: "005---decleor-en-inout-malaga.jpg",
    category: "facials",
    title: {
      es: "Aceites esenciales y tratamientos Decléor",
      en: "Decléor essential oils & treatments",
    },
  },
  {
    id: "001-hilo-inout",
    file: "001---depilacion-con-hilo-inout-malaga.jpg",
    category: "brows",
    title: {
      es: "Depilación con hilo de precisión en Málaga",
      en: "Precision brow threading in Málaga",
    },
  },
  {
    id: "004-salitre-centre",
    file: "004---beauty-centre-calle-salitre-in-and-out-malaga.jpg",
    category: "centers",
    title: {
      es: "Centro In&Out Belleza Calle Salitre",
      en: "In&Out Belleza Calle Salitre studio",
    },
  },
  {
    id: "017-opi-gel-color",
    file: "017---opi-gel-color-in-and-out-buenaventura-malaga.jpg",
    category: "nails",
    title: {
      es: "Esmaltado semipermanente OPI GelColor",
      en: "OPI GelColor semi-permanent manicure",
    },
  },
  {
    id: "002-centro-salitre",
    file: "002---centro-calle-salitre-inout-malaga.jpg",
    category: "centers",
    title: {
      es: "Salón Calle Salitre, Málaga",
      en: "Calle Salitre salon, Málaga",
    },
  },
  {
    id: "008-salitre-detalle",
    file: "008---inout-malaga-centro-calle-salitre.jpg",
    category: "centers",
    title: {
      es: "Detalles del estudio Calle Salitre",
      en: "Inside our Calle Salitre studio",
    },
  },
  {
    id: "015-relax-masajes",
    file: "015---relax-y-masajes-in-and-out-buenaventura.jpg",
    category: "facials",
    title: {
      es: "Masajes relajantes en Puerta Buenaventura",
      en: "Relaxing massages at Puerta Buenaventura",
    },
  },
  {
    id: "012-mascarilla-facial",
    file: "012---in-and-out-beauty-mascarilla-facial-tratamientos-belleza.jpg",
    category: "facials",
    title: {
      es: "Mascarillas faciales personalizadas en cabina",
      en: "Bespoke facial masks in cabin",
    },
  },
  {
    id: "014-carita-buenaventura",
    file: "014---carita-paris-in-and-out-buenaventura.jpg",
    category: "facials",
    title: {
      es: "Cabina Carita Paris en Puerta Buenaventura",
      en: "Carita Paris cabin at Puerta Buenaventura",
    },
  },
  {
    id: "015-masajes-sinestesia",
    file: "015---masajes-relajantes-sinestasia-colores.jpg",
    category: "facials",
    title: {
      es: "Masaje sensorial con cromoterapia",
      en: "Sensory massage with chromotherapy",
    },
  },
  {
    id: "013-manicura-pedicura",
    file: "013---manicura-y-pedicura-con-productos-de-dior-en-malaga-para-el-verano.jpg",
    category: "nails",
    title: {
      es: "Manicura y pedicura spa para todo el año",
      en: "Spa manicure & pedicure year-round",
    },
  },
  {
    id: "016-dior-productos",
    file: "016---dior-in-and-out-malaga-venta-productos.jpg",
    category: "facials",
    title: {
      es: "Expositor de belleza y cosmética selecta",
      en: "Selected luxury beauty showcase",
    },
  },
  {
    id: "010-carita-venta",
    file: "010---carita-paris-in-and-out-beauty-salon-malaga-venta.jpg",
    category: "facials",
    title: {
      es: "Asesoramiento en productos Carita Paris",
      en: "Carita Paris skincare consultation",
    },
  },
  {
    id: "009-fedua-exclusiva",
    file: "009---fedua-en-exclusiva-en-malaga.jpg",
    category: "nails",
    title: {
      es: "Fedua en exclusiva en In&Out Belleza Málaga",
      en: "Fedua exclusively at In&Out Belleza Málaga",
    },
  },
  {
    id: "011-puerta-buenaventura",
    file: "011--in-and-out-puerta-buenaventura-4-centro-belleza-malaga.jpg",
    category: "centers",
    title: {
      es: "Centro In&Out Belleza Puerta Buenaventura 4",
      en: "In&Out Belleza Puerta Buenaventura 4 studio",
    },
  },
];
