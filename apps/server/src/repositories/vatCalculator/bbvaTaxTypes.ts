import type {
  AdminVatRule,
  BbvaEntryType,
  BbvaInvoiceMatchStatus,
  BbvaVatProfile,
  BbvaVatSource,
  SupplierInvoiceVatLine,
} from "@in-and-out/domain";

export interface PersistedBbvaTaxFields {
  reconciled?: boolean;
  invoiceNotRequired?: boolean;
  invoiceDifferenceAccepted?: boolean;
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
  invoiceDifferenceAccepted: boolean;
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

export interface BbvaEntryTaxInput {
  id?: string;
  amount: number;
  type: BbvaEntryType;
  description: string;
}

export type BbvaEntryTaxContextArgs = [
  userRules?: readonly AdminVatRule[],
  linkedInvoiceOrList?: LinkedSupplierInvoiceTax | readonly LinkedSupplierInvoiceTax[] | null,
  bbvaAmountsById?: ReadonlyMap<string, number>,
];
