import type {
  AdminVatRule,
  BbvaEntryType,
  BbvaExpenseCategory,
  BbvaExpenseCategorySource,
} from "@in-and-out/domain";
import { matchesVatRule } from "./vatCalculator.js";

export interface BuiltinExpenseCategoryRule {
  pattern: string;
  category: BbvaExpenseCategory;
}

/**
 * Built-in Spanish supplier/expense category rules applied after manual overrides and user rules.
 */
export const BUILTIN_EXPENSE_CATEGORY_RULES: readonly BuiltinExpenseCategoryRule[] = [
  {
    pattern:
      "ALQUILER|ARRENDAMIENTO|RENTA LOCAL|NIEVES\\s+PADILLA|PIEDAD\\s+DEL\\s+RIO|LOCAL\\s+MES\\s+CORRIENTE|LOCAL\\s+(CALLE\\s+)?PUERTA(\\s+DE)?\\s*BUENAVENTURA|LOCAL\\s+MURO|TRANSFERENCIAS?,\\s*(LOCAL|MES\\s+CORRIENTE)$|COMUNIDAD DE PROPIETARIOS",
    category: "alquiler",
  },
  {
    pattern:
      "ENDESA|IBERDROLA|NATURGY|REPSOL LUZ|EMASA|AGUAS DE|ADEUDO DE AGUA|VIVA AQUA|VODAFONE|MOVISTAR|TELEFONICA|ORANGE|DIGI SPAIN|\\bO2\\b|LOWI|YOIGO|MASMOVIL|TRANSFERENCIAS?,\\s*LUZ(\\s+CALLE)?(\\s+SALITRE)?$",
    category: "suministros",
  },
  {
    pattern:
      "FACEBK|META PLATFORMS|GOOGLE ADS|INSTAGRAM|TIKTOK|BREVO|MAILCHIMP|CANVA|PUBLI|MARKETING|TARJETAS VISITA|DIARIO SUR|MULTIROTULOS",
    category: "marketing",
  },
  {
    pattern:
      "GOOGLE CLOUD|GOOGLE WORKSPACE|GOOGLE IRELAND|OPENAI|ANTHROPIC|GITHUB|MICROSOFT|ADOBE|EVENNODE|CLOUDFLARE|DIGITALOCEAN|VERCEL|FIGMA|NOTION|DONDOMINIO|APPLE\\.COM/BILL|NAMECHEAP|AWS|AMAZON WEB SERVICES|SPOTIFY",
    category: "software_it",
  },
  {
    pattern: "AMORTIZACION DE PRESTAMO|CREDITOS\\s*-\\s*PRESTAMOS|PRESTAMO|PRÉSTAMO",
    category: "prestamos",
  },
  {
    pattern:
      "SEGURO|MAPFRE|ALLIANZ|ADESLAS|SANITAS|GENERALI|ZURICH|OCCIDENT|AXA |COMISION|COMISIÓN|COM\\.\\s*POR|INTERESES|CUOTA TARJETA|MANTENIMIENTO CUENTA",
    category: "seguros_banca",
  },
  {
    pattern:
      "ASESORIA|ASESORÍA|GESTORIA|GESTORÍA|ABOGAD|NOTARIA|NOTARÍA|PREVENCION|QUIRÓNPREVENCION|QUIRÓN|CONSENUR|LIMPIEZA|MANTENIMIENTO|TALLERES|REPARACI|MANITAS|TERMO BUENAVENTURA|TRANSPORTE URGENTE|SEUR|MRW|NACEX|CORREOS|SEGURITAS|SECURITAS DIRECT|TYCO INTEGRATED|\\bADT\\b|PROSEGUR|ALARM|SMASSA|AURGI|AUTOPISTA|PEAJES",
    category: "asesoria_servicios",
  },
  {
    pattern:
      "SIBERIAN|SEPHORA|DIMACO TRADING|ZOEVA QUALITY|REFERENCE MEDICAL|WELLA PRESTIGE|MARAN MEDICAL|MARIA DEL CARMEN NEBRO|PHISHOP|SILVIA MORENO|PRIMOR|EDERBEL|YTQ BEAUTY|LIPOBODY|ESMALTES|MICROBLAI?DING|PEDIDO LIMPIADORES|INTERESA LABS|LE PETITE? MONDE|DROGUERIAS[ /Y]+PERF|GAUDINAIL|GERMAINE|NATURA BISSE|INDIBA|SORISA|PHARMACOSMET|COSMETIC|ESTETICA|ESTÉTICA|BELLEZA|DERMOCOSMET|BIOLOGIQUE|MESOESTETIC|CASMARA|SKEYNDOR|SELVERT|THALGO|MARIA GALLAND",
    category: "proveedores_estetica",
  },
  {
    pattern:
      "IKEA|LEROY MERLIN|BAUHAUS|MEDIAMARKT|SKLUM|APPLE\\.COM/ES|APARATOLOGIA|LEASING|RENTING|TEMU\\.COM|AMAZON|AMZN MKTP|FERRETERIAS?|WERKHAUS|HOGAR[.,]\\s*MUEBLES|BAZAR",
    category: "equipamiento",
  },
  {
    pattern:
      "AGENCIA TRIBUTARIA|\\bAEAT\\b|HACIENDA|AYUNTAMIENTO|PATRONATO DE MAL|TRIBUTOS|IMPUESTOS",
    category: "impuestos",
  },
  {
    pattern:
      "SUPERMERCAD|GRANDES SUPERFICIES|RESTAURANTES Y CAFETERIAS|HOTELES Y ALOJAMIENTOS|MODA[.,]\\s*CALZADO|MEDICINA[.,]\\s*FAR|OPTICA |RENFE|TRANSP/ALQU/VE|CABIFY|UBER|ESPECTACULOS, MUSEOS Y DEPORTES|DEPORTES Y JUGUETES|PRIVALIA|RYANAIR|COLEGIOELPINAR|STIKETS|TUTETE|BIOPARC",
    category: "viajes_personal",
  },
];

/** Extracts a clean, human-readable supplier/beneficiary name from a raw BBVA description. */
export function extractSupplierName(description: string): string {
  // Handle BBVA card descriptions with masked card number: "... ,************2940 MERCHANT NAME ..."
  const maskedCardIdx = description.search(/\*{4,}\d{4}\s*/);
  let cleaned: string;
  if (maskedCardIdx !== -1) {
    cleaned = description
      .slice(maskedCardIdx)
      .replace(/^\*{4,}\d{4}\s*/, "")
      .replace(/^"+|"+$/g, "")
      .replace(/\s+[A-Z]{2}$/, "")
      .replace(/\s+/g, " ")
      .trim();
  } else {
    cleaned = description
      .replace(
        /^"?(TRANSFERENCIAS?,?|PA(GO)? CON TARJETA,?|COMPRA TARJETA,?|ADEUDO POR DOMICILIAC\w*\s*(N[oó]MINA)?,?|ADEUDO DE [^,]*,?|ADEUDO A SU CARGO,?|RECIBO DOMICILIADO,?|PAGO\s+N[oó]MINA,?|INGRESO EN EFECTIVO,?|LIQUIDACION REMESA DE COMERCIOS,?)\s*"?/i,
        "",
      )
      .replace(/^N\s+\d{12,}\s+/i, "")
      .replace(/^"+|"+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  if (!cleaned) return description.trim().slice(0, 60);

  // Strip trailing card/reference numbers if meaningful text precedes them
  const withoutTrailingIds = cleaned.replace(/\s+\d{4,}$/, "").trim();
  const base = withoutTrailingIds.length >= 3 ? withoutTrailingIds : cleaned;
  return base.slice(0, 60);
}

export interface PersistedBbvaExpenseFields {
  manualExpenseCategory?: BbvaExpenseCategory | null;
  supplierName?: string | null;
}

export interface ComputedBbvaExpenseMeta {
  expenseCategory: BbvaExpenseCategory;
  expenseCategorySource: BbvaExpenseCategorySource;
  supplierName: string;
}

/**
 * Resolves the expense category ("Tipo de gasto") and clean supplier name for a BBVA entry:
 * 1. Explicit manual category saved on the BBVA entry (`manual`)
 * 2. User-defined supplier rule in `vat_rules` that specifies `expenseCategory` (`rule`)
 * 3. Canonical BBVA types (salaries/SS -> `personal`, taxes -> `impuestos`) (`default`)
 * 4. Built-in Spanish supplier category rules (`rule`)
 * 5. Fallback -> `otros` (`default`, shows up under "Sin clasificar")
 */
export function computeBbvaExpenseMeta(
  entry: { amount: number; type: BbvaEntryType; description: string },
  persisted: PersistedBbvaExpenseFields,
  userRules: readonly AdminVatRule[] = [],
): ComputedBbvaExpenseMeta {
  const supplierName = persisted.supplierName?.trim()
    ? persisted.supplierName.trim()
    : extractSupplierName(entry.description);

  if (entry.amount >= 0) {
    return {
      expenseCategory: "otros",
      expenseCategorySource: "default",
      supplierName,
    };
  }

  // Priority 1: Manual override
  if (persisted.manualExpenseCategory) {
    return {
      expenseCategory: persisted.manualExpenseCategory,
      expenseCategorySource: "manual",
      supplierName,
    };
  }

  // Priority 2: User-defined rules with an explicit expenseCategory
  const orderedUserRules = [...userRules]
    .filter((r) => !r.isBuiltin && r.expenseCategory)
    .sort((a, b) => a.priority - b.priority);
  for (const rule of orderedUserRules) {
    if (rule.expenseCategory && matchesVatRule(entry.description, rule.pattern)) {
      return {
        expenseCategory: rule.expenseCategory,
        expenseCategorySource: "rule",
        supplierName,
      };
    }
  }

  // Priority 3: Canonical BBVA types
  if (entry.type === "salary-payment" || entry.type === "social-security-payment") {
    return {
      expenseCategory: "personal",
      expenseCategorySource: "rule",
      supplierName,
    };
  }
  if (entry.type === "tax-payment") {
    return {
      expenseCategory: "impuestos",
      expenseCategorySource: "rule",
      supplierName,
    };
  }

  // Priority 4: Built-in supplier category rules
  for (const rule of BUILTIN_EXPENSE_CATEGORY_RULES) {
    if (matchesVatRule(entry.description, rule.pattern)) {
      return {
        expenseCategory: rule.category,
        expenseCategorySource: "rule",
        supplierName,
      };
    }
  }

  // Priority 5: Unclassified fallback
  return {
    expenseCategory: "otros",
    expenseCategorySource: "default",
    supplierName,
  };
}
