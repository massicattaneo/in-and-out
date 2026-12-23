import {
  assertNever,
  roundCurrency,
  type AdminVatRule,
  type BbvaEntryType,
  type BbvaVatProfile,
} from "@in-and-out/domain";

export const STANDARD_VAT_RATE = 0.21;
export const REDUCED_VAT_RATE = 0.1;
export const SUPER_REDUCED_VAT_RATE = 0.04;
export const RENT_IRPF_RATE = 0.19;
export const PROFESSIONAL_IRPF_RATE = 0.15;

export const LEGALLY_EXEMPT_BBVA_TYPES = new Set<BbvaEntryType>([
  "social-security-payment",
  "salary-payment",
  "tax-payment",
]);

/**
 * Built-in Spanish accounting rules applied after user-defined rules (and before the 21% fallback).
 * Never override a manual user classification or a linked real invoice.
 */
export const BUILTIN_VAT_RULES: readonly AdminVatRule[] = [
  // Bank fees, interest, loans (Art. 20 LIVA — exempt)
  {
    id: "builtin-bank-fees",
    pattern:
      "COMISION|COMISIÓN|COM\\.\\s*POR|INTERESES|PRESTAMO|PRÉSTAMO|CUOTA TARJETA|MANTENIMIENTO CUENTA",
    vatProfile: "exempt_0",
    expenseCategory: "seguros_banca",
    label: "Comisiones bancarias y préstamos (Exento)",
    isBuiltin: true,
    priority: 500,
  },
  // Insurance (Art. 20.Uno.16 LIVA — exempt)
  {
    id: "builtin-insurance",
    pattern: "SEGURO|MAPFRE|ALLIANZ|ADESLAS|SANITAS|GENERALI|ZURICH|OCCIDENT|AXA ",
    vatProfile: "exempt_0",
    expenseCategory: "seguros_banca",
    label: "Seguros (Exento IVA)",
    isBuiltin: true,
    priority: 510,
  },
  // Intra-EU / foreign B2B digital services (Inversión del Sujeto Pasivo — 0 € net on Modelo 303)
  {
    id: "builtin-intra-eu-isp",
    pattern:
      "FACEBK|META PLATFORMS|GOOGLE IRELAND|GOOGLE ADS|GOOGLE CLOUD|OPENAI|ANTHROPIC|GITHUB|MICROSOFT|ADOBE|CANVA|BREVO|MAILCHIMP|EVENNODE|CLOUDFLARE|DIGITALOCEAN|VERCEL|FIGMA|NOTION|APPLE\\.COM/BILL",
    vatProfile: "intra_eu_isp",
    expenseCategory: "software_it",
    label: "Servicios digitales UE/extranjero (ISP)",
    isBuiltin: true,
    priority: 520,
  },
  // Commercial premises rent (IVA 21% - IRPF 19% Mod. 115)
  {
    id: "builtin-rent",
    pattern:
      "ALQUILER|ARRENDAMIENTO|RENTA LOCAL|NIEVES\\s+PADILLA|PIEDAD\\s+DEL\\s+RIO|LOCAL\\s+MES\\s+CORRIENTE|LOCAL\\s+(CALLE\\s+)?PUERTA(\\s+DE)?\\s*BUENAVENTURA|LOCAL\\s+MURO|TRANSFERENCIAS?,\\s*(LOCAL|MES\\s+CORRIENTE)$",
    vatProfile: "rent_21_irpf_19",
    expenseCategory: "alquiler",
    label: "Alquiler local (IVA 21% / IRPF 19%)",
    isBuiltin: true,
    priority: 530,
  },
  // Known Spanish 21% aesthetics & medical suppliers (verified by rule)
  {
    id: "builtin-aesthetics-suppliers-21",
    pattern:
      "NATURA BISSE|INDIBA|SEPHORA|DIMACO TRADING|ZOEVA QUALITY|REFERENCE MEDICAL|WELLA PRESTIGE|MARAN MEDICAL|MARIA DEL CARMEN NEBRO|PHISHOP|SIBERIAN|BIOLOGIQUE|SILVIA MORENO|CONSENUR|PRIMOR|EDERBEL|YTQ BEAUTY|LIPOBODY|ESMALTES|MICROBLAI?DING|PEDIDO LIMPIADORES|INTERESA LABS|LE PETITE? MONDE|DROGUERIAS[ /Y]+PERF|GAUDINAIL",
    vatProfile: "standard_21",
    expenseCategory: "proveedores_estetica",
    label: "Proveedores estética, droguería y sanitarios (IVA 21%)",
    isBuiltin: true,
    priority: 535,
  },
  // Spanish utilities, security alarms, telecoms, asesoria & couriers (21% IVA)
  {
    id: "builtin-utilities-21",
    pattern:
      "ENDESA|IBERDROLA|NATURGY|VODAFONE|MOVISTAR|TELEFONICA|ORANGE|DIGI SPAIN|\\bO2\\b|LOWI|TRANSFERENCIAS?,\\s*LUZ(\\s+CALLE)?(\\s+SALITRE)?$|SECURITAS DIRECT|TYCO INTEGRATED|\\bADT\\b|AG ASESORIA GENERAL|QUIRON PREVENCION|DONDOMINIO|SMASSA|AURGI|SOLUCAR TALLERES|TRANSPORTE URGENTE|SEUR|MRW|NACEX|CORREOS|MANITAS|REPARACI|TERMO BUENAVENTURA|AUTOPISTA DEL SOL",
    vatProfile: "standard_21",
    expenseCategory: "suministros",
    label: "Suministros, asesoría, envíos y alarmas (IVA 21%)",
    isBuiltin: true,
    priority: 538,
  },
  // Equipment, furniture, marketing & online B2B purchases (21% IVA)
  {
    id: "builtin-equipment-marketing-21",
    pattern:
      "SPOTIFY|FERRETERIAS?|LEROY MERLIN|IKEA|MEDIAMARKT|SKLUM|APPLE\\.COM/ES|TARJETAS VISITA|DIARIO SUR|MULTIROTULOS|TEMU\\.COM|WWW\\.AMAZON|AMZN MKTP|AMAZON PRIME|WERKHAUS|BAZAR|HOGAR[.,]\\s*MUEBLES",
    vatProfile: "standard_21",
    expenseCategory: "equipamiento",
    label: "Equipamiento, mobiliario, compras online y marketing (IVA 21%)",
    isBuiltin: true,
    priority: 539,
  },
  // Water, Transport & Hospitality (Reduced 10% IVA in Spain)
  {
    id: "builtin-reduced-10",
    pattern:
      "ADEUDO DE AGUA|VIVA AQUA|EMASA|HOTELES Y ALOJAMIENTOS|RESTAURANTES Y CAFETERIAS|RENFE|TRANSP/ALQU/VE|CABIFY|UBER",
    vatProfile: "reduced_10",
    expenseCategory: "suministros",
    label: "Agua, hoteles, transporte y hostelería (IVA 10%)",
    isBuiltin: true,
    priority: 540,
  },
  // Supermarkets, fashion, medical/pharmacy, leisure & personal card spending (non-deductible IVA by default)
  {
    id: "builtin-personal-non-deductible",
    pattern:
      "SUPERMERCAD|GRANDES SUPERFICIES|MODA[.,]\\s*CALZADO|MEDICINA[.,]\\s*FAR|OPTICA |ESPECTACULOS, MUSEOS Y DEPORTES|DEPORTES Y JUGUETES|PRIVALIA|RYANAIR|COLEGIOELPINAR|STIKETS|TUTETE|BIOPARC",
    vatProfile: "non_deductible",
    expenseCategory: "viajes_personal",
    label: "Supermercados, farmacia, moda y ocio (IVA no deducible por defecto)",
    isBuiltin: true,
    priority: 570,
  },
];

/**
 * Splits a VAT-inclusive Euro amount into Base Imponible and IVA without rounding drift.
 * Algebraic invariant: `roundCurrency(baseEur + vatEur) === roundCurrency(grossEur)`.
 */
export function splitVatInclusive(
  grossEur: number,
  rate: number,
): { baseEur: number; vatEur: number } {
  const normalizedGross = roundCurrency(grossEur);
  if (normalizedGross === 0) return { baseEur: 0, vatEur: 0 };
  if (rate <= 0) return { baseEur: normalizedGross, vatEur: 0 };
  const baseEur = roundCurrency(normalizedGross / (1 + rate));
  const vatEur = roundCurrency(normalizedGross - baseEur);
  return { baseEur, vatEur };
}

/**
 * Computes Base Imponible, deductible IVA, and IRPF withholding from a gross bank outflow (>= 0).
 *
 * For IRPF-withheld profiles (`rent_21_irpf_19`, `professional_21_irpf_15`), `vatEur` is
 * derived from `gross - baseEur + irpfEur` so the cash-outflow conservation identity
 * `baseEur + vatEur - irpfEur === gross` holds exactly to the cent.
 */
export function computeAmountsForVatProfile(
  grossOutflowEur: number,
  profile: BbvaVatProfile,
): { baseEur: number; vatEur: number; irpfEur: number; ispVatEur: number } {
  const gross = roundCurrency(Math.abs(grossOutflowEur));
  if (gross === 0) {
    return { baseEur: 0, vatEur: 0, irpfEur: 0, ispVatEur: 0 };
  }

  switch (profile) {
    case "standard_21": {
      const { baseEur, vatEur } = splitVatInclusive(gross, STANDARD_VAT_RATE);
      return { baseEur, vatEur, irpfEur: 0, ispVatEur: 0 };
    }
    case "reduced_10": {
      const { baseEur, vatEur } = splitVatInclusive(gross, REDUCED_VAT_RATE);
      return { baseEur, vatEur, irpfEur: 0, ispVatEur: 0 };
    }
    case "super_reduced_4": {
      const { baseEur, vatEur } = splitVatInclusive(gross, SUPER_REDUCED_VAT_RATE);
      return { baseEur, vatEur, irpfEur: 0, ispVatEur: 0 };
    }
    case "rent_21_irpf_19": {
      // Bank payment = Base * (1 + 0.21 - 0.19) = Base * 1.02 (Modelo 115: 19% rent IRPF)
      const baseEur = roundCurrency(gross / (1 + STANDARD_VAT_RATE - RENT_IRPF_RATE));
      const irpfEur = roundCurrency(baseEur * RENT_IRPF_RATE);
      const vatEur = roundCurrency(gross - baseEur + irpfEur);
      return { baseEur, vatEur, irpfEur, ispVatEur: 0 };
    }
    case "professional_21_irpf_15": {
      // Bank payment = Base * (1 + 0.21 - 0.15) = Base * 1.06 (Modelo 111: 15% professional IRPF)
      const baseEur = roundCurrency(gross / (1 + STANDARD_VAT_RATE - PROFESSIONAL_IRPF_RATE));
      const irpfEur = roundCurrency(baseEur * PROFESSIONAL_IRPF_RATE);
      const vatEur = roundCurrency(gross - baseEur + irpfEur);
      return { baseEur, vatEur, irpfEur, ispVatEur: 0 };
    }
    case "intra_eu_isp": {
      // Reverse charge (Modelo 303 ISP): +21% devengado and -21% soportado -> net 0 €
      const ispVatEur = roundCurrency(gross * STANDARD_VAT_RATE);
      return { baseEur: gross, vatEur: 0, irpfEur: 0, ispVatEur };
    }
    case "exempt_0":
      return { baseEur: gross, vatEur: 0, irpfEur: 0, ispVatEur: 0 };
    case "non_deductible":
      return { baseEur: 0, vatEur: 0, irpfEur: 0, ispVatEur: 0 };
    default:
      return assertNever(profile, "computeAmountsForVatProfile");
  }
}

export function matchesVatRule(description: string, pattern: string): boolean {
  const trimmed = pattern.trim();
  if (!trimmed) return false;
  try {
    return new RegExp(trimmed, "i").test(description);
  } catch {
    return description.toLowerCase().includes(trimmed.toLowerCase());
  }
}
