export { roundCurrency } from "@in-and-out/domain";
export { computeBbvaEntryTax } from "./vatCalculator/bbvaEntryTax.js";
export type {
  BbvaEntryTaxContextArgs,
  BbvaEntryTaxInput,
  ComputedBbvaTax,
  LinkedSupplierInvoiceTax,
  PersistedBbvaTaxFields,
} from "./vatCalculator/bbvaTaxTypes.js";
export { normalizeLinkedIdArray } from "./vatCalculator/linkedInvoiceAllocation.js";
export { computeQuarterVatSummary } from "./vatCalculator/quarterVatSummary.js";
export {
  BUILTIN_VAT_RULES,
  LEGALLY_EXEMPT_BBVA_TYPES,
  PROFESSIONAL_IRPF_RATE,
  REDUCED_VAT_RATE,
  RENT_IRPF_RATE,
  STANDARD_VAT_RATE,
  SUPER_REDUCED_VAT_RATE,
  computeAmountsForVatProfile,
  matchesVatRule,
  splitVatInclusive,
} from "./vatCalculator/vatRatesAndRules.js";
