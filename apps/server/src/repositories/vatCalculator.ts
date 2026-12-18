import type {
  AdminBbvaEntry,
  AdminQuarterVatSummary,
  AdminVatProfileBreakdown,
  AdminVatRule,
  BbvaEntryType,
  BbvaInvoiceMatchStatus,
  BbvaVatProfile,
  BbvaVatSource,
  SupplierInvoiceVatLine,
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

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Splits a VAT-inclusive Euro amount into Base Imponible and IVA without rounding drift. */
export function splitVatInclusive(
  grossEur: number,
  rate: number,
): { baseEur: number; vatEur: number } {
  if (grossEur === 0) return { baseEur: 0, vatEur: 0 };
  if (rate <= 0) return { baseEur: roundCurrency(grossEur), vatEur: 0 };
  const baseEur = roundCurrency(grossEur / (1 + rate));
  const vatEur = roundCurrency(grossEur - baseEur);
  return { baseEur, vatEur };
}

/** Computes Base Imponible, deductible IVA, and IRPF withholding from a gross bank outflow (>= 0). */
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
      // Bank payment = Base * (1 + 0.21 - 0.19) = Base * 1.02
      const baseEur = roundCurrency(gross / (1 + STANDARD_VAT_RATE - RENT_IRPF_RATE));
      const vatEur = roundCurrency(baseEur * STANDARD_VAT_RATE);
      const irpfEur = roundCurrency(baseEur * RENT_IRPF_RATE);
      return { baseEur, vatEur, irpfEur, ispVatEur: 0 };
    }
    case "professional_21_irpf_15": {
      // Bank payment = Base * (1 + 0.21 - 0.15) = Base * 1.06
      const baseEur = roundCurrency(gross / (1 + STANDARD_VAT_RATE - PROFESSIONAL_IRPF_RATE));
      const vatEur = roundCurrency(baseEur * STANDARD_VAT_RATE);
      const irpfEur = roundCurrency(baseEur * PROFESSIONAL_IRPF_RATE);
      return { baseEur, vatEur, irpfEur, ispVatEur: 0 };
    }
    case "intra_eu_isp": {
      // Reverse charge: +21% devengado and -21% soportado -> net 0 € on Modelo 303
      const ispVatEur = roundCurrency(gross * STANDARD_VAT_RATE);
      return { baseEur: gross, vatEur: 0, irpfEur: 0, ispVatEur };
    }
    case "exempt_0":
      return { baseEur: gross, vatEur: 0, irpfEur: 0, ispVatEur: 0 };
    case "non_deductible":
      return { baseEur: 0, vatEur: 0, irpfEur: 0, ispVatEur: 0 };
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

export interface PersistedBbvaTaxFields {
  reconciled?: boolean;
  invoiceNotRequired?: boolean;
  manualVatProfile?: BbvaVatProfile | null;
  customBaseEur?: number | null;
  customVatEur?: number | null;
  supplierNote?: string | null;
  linkedInvoiceId?: string | null;
  linkedInvoiceIds?: string[];
}

export interface LinkedSupplierInvoiceTax {
  id: string;
  vatProfile: BbvaVatProfile;
  baseEur: number;
  vatEur: number;
  irpfEur: number;
  totalEur?: number;
  vatLines?: SupplierInvoiceVatLine[];
  linkedBbvaIds?: string[];
}

export interface ComputedBbvaTax {
  reconciled: boolean;
  invoiceNotRequired: boolean;
  invoiceMatchStatus: BbvaInvoiceMatchStatus;
  linkedInvoicesTotalEur: number;
  vatProfile: BbvaVatProfile;
  vatSource: BbvaVatSource;
  vatBaseEur: number;
  vatAmountEur: number;
  irpfAmountEur: number;
  customBaseEur: number | null;
  customVatEur: number | null;
  supplierNote: string | null;
  matchedRuleId: string | null;
  linkedInvoiceId: string | null;
  linkedInvoiceIds: string[];
  vatLines: SupplierInvoiceVatLine[];
}

export function normalizeLinkedIdArray(
  list: readonly string[] | undefined | null,
  legacySingle: string | null | undefined,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(list)) {
    for (const id of list) {
      if (typeof id === "string" && id.trim() && !seen.has(id.trim())) {
        seen.add(id.trim());
        out.push(id.trim());
      }
    }
  }
  if (typeof legacySingle === "string" && legacySingle.trim() && !seen.has(legacySingle.trim())) {
    seen.add(legacySingle.trim());
    out.push(legacySingle.trim());
  }
  return out;
}

function isInvoiceNotRequiredByDefault(args: {
  amount: number;
  type: BbvaEntryType;
  vatProfile: BbvaVatProfile;
  matchedRuleId: string | null;
  invoiceNotRequired: boolean;
}): boolean {
  if (args.amount >= 0) return true;
  if (args.invoiceNotRequired) return true;
  if (LEGALLY_EXEMPT_BBVA_TYPES.has(args.type)) return true;
  if (args.vatProfile === "non_deductible") return true;
  if (args.matchedRuleId === "builtin-bank-fees") return true;
  return false;
}

/**
 * Resolves the effective VAT profile & amounts for a single BBVA entry following the strict
 * precision hierarchy:
 * 1. Linked real supplier invoice(s) (`invoice`) — supports 1:1, 1:N, and pro-rata N:1
 * 2. Manual override saved on the BBVA entry (`manual`)
 * 3. Legally exempt BBVA types (SS / salaries / taxes -> `exempt_0`)
 * 4. User-defined supplier rules, then built-in Spanish rules (`rule`)
 * 5. Fallback default (`standard_21` for expenses, `exempt_0` for deposits) (`default`)
 */
export function computeBbvaEntryTax(
  entry: { id?: string; amount: number; type: BbvaEntryType; description: string },
  persisted: PersistedBbvaTaxFields,
  userRules: readonly AdminVatRule[] = [],
  linkedInvoiceOrList?: LinkedSupplierInvoiceTax | readonly LinkedSupplierInvoiceTax[] | null,
  bbvaAmountsById?: ReadonlyMap<string, number>,
): ComputedBbvaTax {
  const reconciled = Boolean(persisted.reconciled);
  const invoiceNotRequired = Boolean(persisted.invoiceNotRequired);
  const customBaseEur =
    typeof persisted.customBaseEur === "number" && Number.isFinite(persisted.customBaseEur)
      ? roundCurrency(persisted.customBaseEur)
      : null;
  const customVatEur =
    typeof persisted.customVatEur === "number" && Number.isFinite(persisted.customVatEur)
      ? roundCurrency(persisted.customVatEur)
      : null;
  const supplierNote = persisted.supplierNote?.trim() ? persisted.supplierNote.trim() : null;

  const linkedList: LinkedSupplierInvoiceTax[] = Array.isArray(linkedInvoiceOrList)
    ? [...linkedInvoiceOrList]
    : linkedInvoiceOrList
      ? [linkedInvoiceOrList]
      : [];
  const linkedInvoiceIds = normalizeLinkedIdArray(
    linkedList.length > 0 ? linkedList.map((i) => i.id) : persisted.linkedInvoiceIds,
    linkedList[0]?.id ?? persisted.linkedInvoiceId,
  );
  const linkedInvoiceId = linkedInvoiceIds[0] ?? null;

  // Positive inflows (deposits) do not contribute to IVA soportado
  if (entry.amount >= 0) {
    return {
      reconciled,
      invoiceNotRequired: true,
      invoiceMatchStatus: "not_required",
      linkedInvoicesTotalEur: 0,
      vatProfile: "exempt_0",
      vatSource: "default",
      vatBaseEur: 0,
      vatAmountEur: 0,
      irpfAmountEur: 0,
      customBaseEur: null,
      customVatEur: null,
      supplierNote,
      matchedRuleId: null,
      linkedInvoiceId,
      linkedInvoiceIds,
      vatLines: [],
    };
  }

  const grossOutflow = Math.abs(entry.amount);

  // Priority 1: Linked real supplier invoice(s) (1:1, 1:N, or pro-rata N:1)
  if (linkedList.length > 0) {
    let totalBase = 0;
    let totalVat = 0;
    let totalIrpf = 0;
    let allocatedInvoicesTotal = 0;
    const mergedVatLinesByRate = new Map<number, { baseEur: number; vatEur: number }>();

    for (const inv of linkedList) {
      let share = 1;
      const peerBbvaIds = inv.linkedBbvaIds ?? [];
      if (peerBbvaIds.length > 1) {
        if (bbvaAmountsById && entry.id) {
          let sumPeers = 0;
          for (const peerId of peerBbvaIds) {
            const peerAmt = bbvaAmountsById.get(peerId);
            if (typeof peerAmt === "number") sumPeers += Math.abs(peerAmt);
          }
          if (sumPeers > 0) {
            share = grossOutflow / sumPeers;
          } else {
            share = 1 / peerBbvaIds.length;
          }
        } else {
          share = 1 / peerBbvaIds.length;
        }
      }

      const invBase = inv.baseEur * share;
      const invVat = inv.vatEur * share;
      const invIrpf = inv.irpfEur * share;
      const invTotal =
        typeof inv.totalEur === "number" && Number.isFinite(inv.totalEur)
          ? inv.totalEur * share
          : (inv.baseEur + inv.vatEur - inv.irpfEur) * share;

      totalBase += invBase;
      totalVat += invVat;
      totalIrpf += invIrpf;
      allocatedInvoicesTotal += invTotal;

      const lines =
        inv.vatLines && inv.vatLines.length > 0
          ? inv.vatLines
          : inv.baseEur > 0 || inv.vatEur > 0
            ? [
                {
                  rate:
                    inv.baseEur > 0
                      ? Math.round((inv.vatEur / inv.baseEur) * 100)
                      : inv.vatProfile === "exempt_0" || inv.vatProfile === "intra_eu_isp"
                        ? 0
                        : 21,
                  baseEur: inv.baseEur,
                  vatEur: inv.vatEur,
                },
              ]
            : [];
      for (const line of lines) {
        const prev = mergedVatLinesByRate.get(line.rate) ?? { baseEur: 0, vatEur: 0 };
        mergedVatLinesByRate.set(line.rate, {
          baseEur: roundCurrency(prev.baseEur + line.baseEur * share),
          vatEur: roundCurrency(prev.vatEur + line.vatEur * share),
        });
      }
    }

    const roundedAllocatedTotal = roundCurrency(allocatedInvoicesTotal);
    const mergedVatLines: SupplierInvoiceVatLine[] =
      linkedList.length === 1 && (linkedList[0]!.vatLines?.length ?? 0) <= 1
        ? (linkedList[0]!.vatLines ?? [])
        : Array.from(mergedVatLinesByRate.entries())
            .map(([rate, vals]) => ({ rate, baseEur: vals.baseEur, vatEur: vals.vatEur }))
            .sort((a, b) => b.rate - a.rate);

    const diffEur = Math.abs(grossOutflow - roundedAllocatedTotal);
    const invoiceMatchStatus: BbvaInvoiceMatchStatus = diffEur <= 0.5 ? "matched" : "partial";

    return {
      reconciled: true,
      invoiceNotRequired: false,
      invoiceMatchStatus,
      linkedInvoicesTotalEur: roundedAllocatedTotal,
      vatProfile: linkedList[0]!.vatProfile,
      vatSource: "invoice",
      vatBaseEur: roundCurrency(totalBase),
      vatAmountEur: roundCurrency(totalVat),
      irpfAmountEur: roundCurrency(totalIrpf),
      customBaseEur,
      customVatEur,
      supplierNote,
      matchedRuleId: null,
      linkedInvoiceId,
      linkedInvoiceIds,
      vatLines: mergedVatLines,
    };
  }

  // Helper to compute match status when no invoice tax payload was resolved
  const resolveUnlinkedStatus = (
    vatProfile: BbvaVatProfile,
    matchedRuleId: string | null,
  ): BbvaInvoiceMatchStatus => {
    if (linkedInvoiceIds.length > 0) return "partial";
    return isInvoiceNotRequiredByDefault({
      amount: entry.amount,
      type: entry.type,
      vatProfile,
      matchedRuleId,
      invoiceNotRequired,
    })
      ? "not_required"
      : "unmatched";
  };

  // Priority 2: Explicit manual override (custom amounts or manual profile)
  if (customVatEur !== null) {
    const profile = persisted.manualVatProfile ?? "standard_21";
    const base =
      customBaseEur !== null
        ? customBaseEur
        : roundCurrency(Math.max(0, grossOutflow - customVatEur));
    return {
      reconciled,
      invoiceNotRequired,
      invoiceMatchStatus: resolveUnlinkedStatus(profile, null),
      linkedInvoicesTotalEur: 0,
      vatProfile: profile,
      vatSource: "manual",
      vatBaseEur: base,
      vatAmountEur: customVatEur,
      irpfAmountEur: 0,
      customBaseEur,
      customVatEur,
      supplierNote,
      matchedRuleId: null,
      linkedInvoiceId,
      linkedInvoiceIds,
      vatLines: [],
    };
  }

  if (persisted.manualVatProfile) {
    const calc = computeAmountsForVatProfile(grossOutflow, persisted.manualVatProfile);
    return {
      reconciled,
      invoiceNotRequired,
      invoiceMatchStatus: resolveUnlinkedStatus(persisted.manualVatProfile, null),
      linkedInvoicesTotalEur: 0,
      vatProfile: persisted.manualVatProfile,
      vatSource: "manual",
      vatBaseEur: calc.baseEur,
      vatAmountEur: calc.vatEur,
      irpfAmountEur: calc.irpfEur,
      customBaseEur: null,
      customVatEur: null,
      supplierNote,
      matchedRuleId: null,
      linkedInvoiceId,
      linkedInvoiceIds,
      vatLines: [],
    };
  }

  // Priority 3: Legally VAT-exempt BBVA categories (SS, salaries, taxes -> legally 0%, not estimated)
  if (LEGALLY_EXEMPT_BBVA_TYPES.has(entry.type)) {
    return {
      reconciled,
      invoiceNotRequired: true,
      invoiceMatchStatus: "not_required",
      linkedInvoicesTotalEur: 0,
      vatProfile: "exempt_0",
      vatSource: "rule",
      vatBaseEur: roundCurrency(grossOutflow),
      vatAmountEur: 0,
      irpfAmountEur: 0,
      customBaseEur: null,
      customVatEur: null,
      supplierNote,
      matchedRuleId: null,
      linkedInvoiceId,
      linkedInvoiceIds,
      vatLines: [],
    };
  }

  // Priority 4: Supplier rules (user rules first sorted by priority asc, then built-in rules)
  const orderedRules = [...userRules, ...BUILTIN_VAT_RULES].sort((a, b) => a.priority - b.priority);
  for (const rule of orderedRules) {
    if (matchesVatRule(entry.description, rule.pattern)) {
      const calc = computeAmountsForVatProfile(grossOutflow, rule.vatProfile);
      return {
        reconciled,
        invoiceNotRequired,
        invoiceMatchStatus: resolveUnlinkedStatus(rule.vatProfile, rule.id),
        linkedInvoicesTotalEur: 0,
        vatProfile: rule.vatProfile,
        vatSource: "rule",
        vatBaseEur: calc.baseEur,
        vatAmountEur: calc.vatEur,
        irpfAmountEur: calc.irpfEur,
        customBaseEur: null,
        customVatEur: null,
        supplierNote,
        matchedRuleId: rule.id,
        linkedInvoiceId,
        linkedInvoiceIds,
        vatLines: [],
      };
    }
  }

  // Priority 5: Default fallback for operational expenses -> standard 21% (estimated)
  const calc = computeAmountsForVatProfile(grossOutflow, "standard_21");
  return {
    reconciled,
    invoiceNotRequired,
    invoiceMatchStatus: resolveUnlinkedStatus("standard_21", null),
    linkedInvoicesTotalEur: 0,
    vatProfile: "standard_21",
    vatSource: "default",
    vatBaseEur: calc.baseEur,
    vatAmountEur: calc.vatEur,
    irpfAmountEur: calc.irpfEur,
    customBaseEur: null,
    customVatEur: null,
    supplierNote,
    matchedRuleId: null,
    linkedInvoiceId,
    linkedInvoiceIds,
    vatLines: [],
  };
}

/**
 * Computes the complete Modelo 303-style VAT summary from declared revenue rows and enriched
 * BBVA entries.
 */
export function computeQuarterVatSummary(params: {
  revenueRows: ReadonlyArray<{ amount: number }>;
  bbvaEntries: readonly AdminBbvaEntry[];
  cashCardEur: number;
  carryOverCreditEur?: number;
}): AdminQuarterVatSummary {
  const { revenueRows, bbvaEntries, cashCardEur } = params;
  const carryOverCreditEur = roundCurrency(Math.max(0, params.carryOverCreditEur ?? 0));

  // 1. IVA Repercutido (Devengado) — split each VAT-inclusive revenue row at 21%
  let grossRev = 0;
  let baseRev = 0;
  let vatRev = 0;
  let refundsEur = 0;

  for (const row of revenueRows) {
    const split = splitVatInclusive(row.amount, STANDARD_VAT_RATE);
    grossRev += row.amount;
    baseRev += split.baseEur;
    vatRev += split.vatEur;
    if (row.amount < 0) {
      refundsEur += Math.abs(row.amount);
    }
  }

  const repercutido = {
    grossEur: roundCurrency(grossRev),
    baseEur: roundCurrency(baseRev),
    vatEur: roundCurrency(vatRev),
    refundsEur: roundCurrency(refundsEur),
  };

  // 2. IVA Soportado (Deducible) — aggregate negative BBVA entries by profile & source
  const profileBuckets = new Map<BbvaVatProfile, AdminVatProfileBreakdown>();
  let totalGrossSoportado = 0;
  let totalBaseSoportado = 0;
  let totalVatSoportado = 0;
  let verifiedVatEur = 0;
  let estimatedVatEur = 0;

  let ispCount = 0;
  let ispBaseEur = 0;
  let ispVatEur = 0;

  let rentIrpf115Eur = 0;
  let professionalIrpf111Eur = 0;

  let totalExpensesCount = 0;
  let verifiedCount = 0;
  let invoiceLinkedCount = 0;
  let ruleMatchedCount = 0;
  let estimatedCount = 0;

  let bbvaPosAndStripeEur = 0;

  for (const entry of bbvaEntries) {
    if (entry.type === "pos-deposit" || entry.type === "stripe-deposit") {
      bbvaPosAndStripeEur += entry.amount;
    }

    if (entry.amount >= 0) continue;

    const gross = roundCurrency(Math.abs(entry.amount));
    const profile = entry.vatProfile;
    const base = roundCurrency(entry.vatBaseEur);
    const vat = roundCurrency(entry.vatAmountEur);
    const irpf = roundCurrency(entry.irpfAmountEur);

    const addBucket = (
      targetProfile: BbvaVatProfile,
      lineGross: number,
      lineBase: number,
      lineVat: number,
      lineIrpf: number,
    ) => {
      const bucket = profileBuckets.get(targetProfile) ?? {
        profile: targetProfile,
        count: 0,
        grossEur: 0,
        baseEur: 0,
        vatEur: 0,
        irpfEur: 0,
      };
      bucket.count += 1;
      bucket.grossEur = roundCurrency(bucket.grossEur + lineGross);
      bucket.baseEur = roundCurrency(bucket.baseEur + lineBase);
      bucket.vatEur = roundCurrency(bucket.vatEur + lineVat);
      bucket.irpfEur = roundCurrency(bucket.irpfEur + lineIrpf);
      profileBuckets.set(targetProfile, bucket);
    };

    if (entry.vatLines && entry.vatLines.length >= 2) {
      for (const line of entry.vatLines) {
        const lineProfile: BbvaVatProfile =
          line.rate === 0
            ? "exempt_0"
            : line.rate === 4
              ? "super_reduced_4"
              : line.rate === 10
                ? "reduced_10"
                : "standard_21";
        addBucket(
          lineProfile,
          roundCurrency(line.baseEur + line.vatEur),
          roundCurrency(line.baseEur),
          roundCurrency(line.vatEur),
          0,
        );
      }
    } else {
      addBucket(profile, gross, base, vat, irpf);
    }

    if (profile === "intra_eu_isp") {
      ispCount += 1;
      ispBaseEur = roundCurrency(ispBaseEur + base);
      ispVatEur = roundCurrency(ispVatEur + roundCurrency(base * STANDARD_VAT_RATE));
    }

    if (vat > 0) {
      totalGrossSoportado += gross;
      totalBaseSoportado += base;
      totalVatSoportado += vat;
    }

    if (profile === "rent_21_irpf_19") {
      rentIrpf115Eur += irpf;
    } else if (profile === "professional_21_irpf_15") {
      professionalIrpf111Eur += irpf;
    }

    // Coverage metrics apply to operational expenses (excluding legally exempt SS/salaries/taxes)
    if (!LEGALLY_EXEMPT_BBVA_TYPES.has(entry.type)) {
      totalExpensesCount += 1;
      if (entry.vatSource === "invoice") {
        invoiceLinkedCount += 1;
        verifiedCount += 1;
        verifiedVatEur += vat;
      } else if (entry.vatSource === "manual" || entry.reconciled) {
        verifiedCount += 1;
        verifiedVatEur += vat;
      } else if (entry.vatSource === "rule") {
        ruleMatchedCount += 1;
        verifiedCount += 1;
        verifiedVatEur += vat;
      } else {
        estimatedCount += 1;
        estimatedVatEur += vat;
      }
    }
  }

  const netVatPayableEur = roundCurrency(
    repercutido.vatEur - roundCurrency(totalVatSoportado) - carryOverCreditEur,
  );
  const coveragePct =
    totalExpensesCount > 0 ? roundCurrency((verifiedCount / totalExpensesCount) * 100) : 100;

  const roundedPosStripe = roundCurrency(bbvaPosAndStripeEur);
  const roundedCashCard = roundCurrency(cashCardEur);

  return {
    repercutido,
    soportado: {
      totalGrossEur: roundCurrency(totalGrossSoportado),
      totalBaseEur: roundCurrency(totalBaseSoportado),
      totalVatEur: roundCurrency(totalVatSoportado),
      verifiedVatEur: roundCurrency(verifiedVatEur),
      estimatedVatEur: roundCurrency(estimatedVatEur),
      byProfile: Array.from(profileBuckets.values()),
    },
    intraEuIsp: {
      count: ispCount,
      baseEur: roundCurrency(ispBaseEur),
      vatEur: roundCurrency(ispVatEur),
    },
    carryOverCreditEur,
    netVatPayableEur,
    isCredit: netVatPayableEur < 0,
    coverage: {
      totalExpensesCount,
      verifiedCount,
      invoiceLinkedCount,
      ruleMatchedCount,
      estimatedCount,
      coveragePct,
    },
    withholdingsInfo: {
      rentIrpf115Eur: roundCurrency(rentIrpf115Eur),
      professionalIrpf111Eur: roundCurrency(professionalIrpf111Eur),
    },
    reconciliationCheck: {
      cashCardEur: roundedCashCard,
      bbvaPosAndStripeEur: roundedPosStripe,
      diffEur: roundCurrency(roundedCashCard - roundedPosStripe),
    },
  };
}
