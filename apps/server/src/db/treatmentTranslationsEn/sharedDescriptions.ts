export interface RawTreatmentEntry {
  type: string;
  title: string;
  description: string;
}

export const SHARED_TREATMENT_DESCRIPTIONS = {
  sugaring:
    'Known as "sugaring", sugar paste hair removal is a natural, gentle technique that avoids pain and irritation thanks to its natural ingredients while exfoliating, toning, and hydrating the skin.',
  sugaringWomen:
    'Known as "sugaring", sugar paste hair removal is a natural, gentle technique that avoids pain and irritation thanks to its natural ingredients while exfoliating, toning, and hydrating the skin. *WOMEN-ONLY SERVICE.',
  waxing: "Gentle and delicate hair removal technique using warm, low-melting-point natural wax.",
  waxingWomen:
    "Gentle and delicate hair removal technique using warm, low-melting-point natural wax. *WOMEN-ONLY SERVICE.",
  threading:
    "In&Out, Málaga's pioneering eyebrow threading studio. An ancient hair-removal technique that removes facial hair from the root using only a cotton thread.",
  manicure:
    "Beautifies the hands through nail trimming, filing, hydration, and polish using top professional brands: OPI, Chanel, Morgan Taylor, and Fedua.",
  pedicure:
    "Beautifies the feet through exfoliation, nail trimming, filing, hydration, and polish using top professional brands: OPI, Chanel, Morgan Taylor, and Fedua.",
  makeup:
    "Enhances and highlights your facial features with tailored techniques and luxury cosmetics from Too Faced, Urban Decay, Benefit, Becca, and NARS.",
  microblading:
    "Performed by certified PhiBrows specialists, enhancing your gaze with delicate hair-by-hair micro-strokes in the upper epidermis for a natural, lasting finish.",
  massage:
    "Combines varied manual techniques, pressures, and intensities on targeted areas of the body for therapeutic, sports, or aesthetic benefits.",
  electrolysis:
    "Introduces an ultra-fine probe to reach the hair follicle and apply a gentle current that destroys the hair root hair by hair across a tailored series of sessions.",
  nanobrows:
    "Nanobrows (nanoblading) is a semi-permanent eyebrow treatment using an ultra-fine needle for minimal skin stress and a softer, natural-looking finish that fades gradually.",
  lpg: "Promotes natural, healthy, and lasting beauty—a safe, non-invasive, side-effect-free approach to visibly soften the signs of aging.",
  hygieneInOut:
    "An essential foundational skincare treatment that deeply cleanses and hydrates the skin, restoring healthy radiance.",
  kobido:
    "Traditional Japanese Kobido lifting facial combining facial massage and acupressure along energy meridians to soften wrinkles, refine skin texture, boost circulation, and stimulate collagen.",
  bellaction:
    "BellAction DUO is a physio-active massage system for face and body reaching deep muscle and adipose tissue with targeted vibration to smooth stubborn cellulite and firm skin.",
  vela: "Combines bipolar radiofrequency, infrared energy, vacuum suction, and massage to firm the skin, reduce cellulite, break down fat nodules, and improve texture.",
  indibaBody:
    "INDIBA® Deep Beauty raises internal tissue temperature to support fat reduction, body contouring, and skin firming while helping prevent new fat accumulation.",
} as const;
