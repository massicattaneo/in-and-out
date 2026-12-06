import type { BeautyPartyTranslation } from "@in-and-out/domain";

/** Complete English translations dictionary keyed by beauty party code (`BEA-*`). */
export const BEAUTY_PARTY_TRANSLATIONS_EN: Record<string, BeautyPartyTranslation> = {
  "BEA-1": {
    title: "Make up Party Pack",
    description: "<ul><li><p>Self-makeup session</p></li><li><p>Manicure</p></li></ul>",
  },
  "BEA-2": {
    title: "Basic Pack",
    description:
      "<ul><li><p>Facial cleansing and exfoliation session with diamond-tip microdermabrasion</p></li><li><p>Gel polish manicure</p></li><li><p>Pressotherapy session</p></li></ul>",
  },
  "BEA-3": {
    title: "Star Pack",
    description:
      "<ul><li><p>Eyebrow shaping &amp; design</p></li><li><p>Eyebrow threading</p></li><li><p>Upper lip threading</p></li><li><p>Facial rejuvenation session</p></li><li><p>Pressotherapy session</p></li><li><p>Gel polish manicure</p></li><li><p>Eyelash tint</p></li></ul>",
  },
  "BEA-4": {
    title: "Beauty Pack",
    description:
      "<ul><li><p>Eyebrow shaping &amp; design</p></li><li><p>Eyebrow threading</p></li><li><p>Facial rejuvenation session</p></li><li><p>Pressotherapy session</p></li><li><p>Gel polish manicure</p></li></ul>",
  },
};
