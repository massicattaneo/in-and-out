import type { AdminBbvaEntry, SupplierInvoice } from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import {
  aggregateSupplierAnnualAudit,
  computeReconciliationSuggestions,
} from "./bbvaReconciliation.js";
import { normalizeBbvaPatternKey } from "./bbvaReconciliation/learnedPatterns.js";
import { computeBbvaEntryTax } from "./vatCalculator.js";

function makeBbva(
  overrides: Partial<AdminBbvaEntry> & { id: string; amount: number },
): AdminBbvaEntry {
  return {
    date: Date.UTC(2026, 2, 10, 12, 0, 0),
    description: "TRANSFERENCIA NATURA BISSE",
    type: "wire-payment",
    user: null,
    reconciled: false,
    vatProfile: "standard_21",
    vatSource: "default",
    vatBaseEur: 0,
    vatAmountEur: 0,
    irpfAmountEur: 0,
    customBaseEur: null,
    customVatEur: null,
    supplierNote: null,
    matchedRuleId: null,
    linkedInvoiceId: null,
    linkedInvoiceIds: [],
    invoiceNotRequired: false,
    invoiceDifferenceAccepted: false,
    invoiceMatchStatus: "unmatched",
    linkedInvoicesTotalEur: 0,
    vatLines: [],
    expenseCategory: "proveedores_estetica",
    expenseCategorySource: "default",
    supplierName: "Natura Bisse",
    ...overrides,
  };
}

function makeInvoice(
  overrides: Partial<SupplierInvoice> & { id: string; totalEur: number | null },
): SupplierInvoice {
  return {
    mailbox: "facturas",
    imapUid: 1,
    messageId: null,
    emailDateMs: Date.UTC(2026, 2, 8, 12, 0, 0),
    fromName: "Natura Bisse S.A.",
    fromEmail: "facturas@naturabisse.com",
    subject: "Factura",
    fileId: null,
    fileName: "factura.pdf",
    mimeType: "application/pdf",
    sha256: null,
    pageCount: 1,
    status: "pending_review",
    extractionStatus: "parsed",
    invoiceDateMs: Date.UTC(2026, 2, 8, 12, 0, 0),
    invoiceNumber: "NB-2026-01",
    supplierName: "NATURA BISSE S.A.",
    supplierNif: "A08556677",
    baseEur: overrides.totalEur ? Math.round((overrides.totalEur / 1.21) * 100) / 100 : null,
    vatRate: 21,
    vatEur: overrides.totalEur
      ? Math.round((overrides.totalEur - overrides.totalEur / 1.21) * 100) / 100
      : null,
    irpfEur: null,
    vatProfile: "standard_21",
    vatLines: [],
    linkedBbvaId: null,
    linkedBbvaIds: [],
    suggestedBbvaMatches: [],
    quarterKey: "2026-Q1",
    notes: null,
    filterScore: 100,
    createdAt: Date.UTC(2026, 2, 8, 12, 0, 0),
    updatedAt: Date.UTC(2026, 2, 8, 12, 0, 0),
    ...overrides,
  };
}

describe("M:N BBVA <-> Invoice VAT calculation", () => {
  it("sums multiple linked invoices (1:N) and marks matched when totals align", () => {
    const tax = computeBbvaEntryTax(
      {
        id: "bbva-1",
        amount: -363,
        type: "wire-payment",
        description: "TRANSFERENCIA NATURA BISSE",
      },
      { linkedInvoiceIds: ["inv-1", "inv-2"] },
      [],
      [
        {
          id: "inv-1",
          vatProfile: "standard_21",
          baseEur: 100,
          vatEur: 21,
          irpfEur: 0,
          totalEur: 121,
          linkedBbvaIds: ["bbva-1"],
        },
        {
          id: "inv-2",
          vatProfile: "standard_21",
          baseEur: 200,
          vatEur: 42,
          irpfEur: 0,
          totalEur: 242,
          linkedBbvaIds: ["bbva-1"],
        },
      ],
    );

    expect(tax.vatSource).toBe("invoice");
    expect(tax.vatBaseEur).toBe(300);
    expect(tax.vatAmountEur).toBe(63);
    expect(tax.linkedInvoicesTotalEur).toBe(363);
    expect(tax.invoiceMatchStatus).toBe("matched");
    expect(tax.linkedInvoiceIds).toEqual(["inv-1", "inv-2"]);
  });

  it("marks partial when 1:N linked invoices only cover part of the BBVA payment", () => {
    const tax = computeBbvaEntryTax(
      {
        id: "bbva-1",
        amount: -500,
        type: "wire-payment",
        description: "TRANSFERENCIA PROVEEDOR",
      },
      { linkedInvoiceIds: ["inv-1"] },
      [],
      [
        {
          id: "inv-1",
          vatProfile: "standard_21",
          baseEur: 200,
          vatEur: 42,
          irpfEur: 0,
          totalEur: 242,
          linkedBbvaIds: ["bbva-1"],
        },
      ],
    );

    expect(tax.invoiceMatchStatus).toBe("partial");
    expect(tax.linkedInvoicesTotalEur).toBe(242);
  });

  it("allocates VAT pro-rata without double-counting when 2 BBVA payments cover 1 invoice (N:1)", () => {
    const sharedInvoice = {
      id: "inv-shared",
      vatProfile: "standard_21" as const,
      baseEur: 1000,
      vatEur: 210,
      irpfEur: 0,
      totalEur: 1210,
      linkedBbvaIds: ["bbva-a", "bbva-b"],
    };
    const bbvaAmounts = new Map([
      ["bbva-a", -484], // 40%
      ["bbva-b", -726], // 60%
    ]);

    const taxA = computeBbvaEntryTax(
      { id: "bbva-a", amount: -484, type: "wire-payment", description: "ANTICIPO" },
      { linkedInvoiceIds: ["inv-shared"] },
      [],
      [sharedInvoice],
      bbvaAmounts,
    );
    const taxB = computeBbvaEntryTax(
      { id: "bbva-b", amount: -726, type: "wire-payment", description: "RESTO" },
      { linkedInvoiceIds: ["inv-shared"] },
      [],
      [sharedInvoice],
      bbvaAmounts,
    );

    expect(taxA.vatAmountEur).toBe(84);
    expect(taxB.vatAmountEur).toBe(126);
    expect(taxA.vatAmountEur + taxB.vatAmountEur).toBe(210);
    expect(taxA.invoiceMatchStatus).toBe("matched");
    expect(taxB.invoiceMatchStatus).toBe("matched");
  });

  it("marks invoiceNotRequired entries as not_required", () => {
    const tax = computeBbvaEntryTax(
      { id: "bbva-nr", amount: -50, type: "credit-card-payment", description: "VARIOS" },
      { invoiceNotRequired: true },
    );
    expect(tax.invoiceMatchStatus).toBe("not_required");
  });

  it("requires invoices by default for supermarkets/department stores and lets explicit invoiceNotRequired=false override automatic not_required rules", () => {
    const lidlTax = computeBbvaEntryTax(
      {
        id: "bbva-lidl",
        amount: -1.99,
        type: "credit-card-payment",
        description: "PAGO CON TARJETA EN SUPERMERCADOS,****2940 LIDL TORREMOLINOS",
      },
      {},
    );
    expect(lidlTax.invoiceMatchStatus).toBe("unmatched");

    const eciTax = computeBbvaEntryTax(
      {
        id: "bbva-eci",
        amount: -291,
        type: "credit-card-payment",
        description: "PAGO CON TARJETA EN GRANDES SUPERFICIES,****2940 EL CORTE INGLES",
      },
      {},
    );
    expect(eciTax.invoiceMatchStatus).toBe("unmatched");

    const overriddenBankFee = computeBbvaEntryTax(
      {
        id: "bbva-fee",
        amount: -125,
        type: "generic-payment",
        description: "CARGO POR GASTOS Y COMISIONES,0182-4101-43-0830116427",
      },
      { invoiceNotRequired: false },
    );
    expect(overriddenBankFee.invoiceMatchStatus).toBe("unmatched");

    const overriddenTax = computeBbvaEntryTax(
      {
        id: "bbva-tax",
        amount: -2006.4,
        type: "tax-payment",
        description: "CARGO POR PAGO DE IMPUESTOS - TRIBUTOS",
      },
      { invoiceNotRequired: false },
    );
    expect(overriddenTax.invoiceMatchStatus).toBe("unmatched");
  });

  it("marks partial linked invoice as matched when invoiceDifferenceAccepted is true (e.g. rent + comunidad)", () => {
    const tax = computeBbvaEntryTax(
      {
        id: "bbva-rent",
        amount: -1351,
        type: "wire-payment",
        description: "TRANSFERENCIAS,ALQUILER LOCAL CALLE SALITRE",
      },
      { linkedInvoiceIds: ["inv-emilio"], invoiceDifferenceAccepted: true },
      [],
      [
        {
          id: "inv-emilio",
          vatProfile: "rent_21_irpf_19",
          baseEur: 1250,
          vatEur: 262.5,
          irpfEur: 237.5,
          totalEur: 1275,
          linkedBbvaIds: ["bbva-rent"],
        },
      ],
    );

    expect(tax.invoiceMatchStatus).toBe("matched");
    expect(tax.invoiceDifferenceAccepted).toBe(true);
    expect(tax.vatBaseEur).toBe(1250);
    expect(tax.vatAmountEur).toBe(262.5);
    expect(tax.irpfAmountEur).toBe(237.5);
    expect(tax.linkedInvoicesTotalEur).toBe(1275);
  });
});

describe("computeReconciliationSuggestions (1:1, 1:N, N:1)", () => {
  it("suggests 1:N match when 1 BBVA payment equals sum of 2 supplier invoices", () => {
    const bbva = [makeBbva({ id: "b1", amount: -363 })];
    const invoices = [
      makeInvoice({ id: "i1", totalEur: 121 }),
      makeInvoice({ id: "i2", totalEur: 242 }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions.some((s) => s.kind === "1_to_n" && s.bbvaIds[0] === "b1")).toBe(true);
    const match = suggestions.find((s) => s.kind === "1_to_n")!;
    expect(match.invoiceIds.sort()).toEqual(["i1", "i2"]);
    expect(match.diffEur).toBe(0);
  });

  it("suggests N:1 match when 2 BBVA payments equal 1 invoice total", () => {
    const bbva = [
      makeBbva({ id: "b1", amount: -200, date: Date.UTC(2026, 2, 5, 12, 0, 0) }),
      makeBbva({ id: "b2", amount: -300, date: Date.UTC(2026, 2, 12, 12, 0, 0) }),
    ];
    const invoices = [makeInvoice({ id: "i1", totalEur: 500 })];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions.some((s) => s.kind === "n_to_1" && s.invoiceIds[0] === "i1")).toBe(true);
    const match = suggestions.find((s) => s.kind === "n_to_1")!;
    expect(match.bbvaIds.sort()).toEqual(["b1", "b2"]);
    expect(match.diffEur).toBe(0);
  });

  it("does NOT suggest random 1:N or N:1 subsets from unrelated suppliers", () => {
    const bbva = [
      makeBbva({
        id: "b1",
        amount: -300,
        description: "TRANSFERENCIA ENDESA ENERGIA",
        supplierName: "Endesa",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "i1",
        totalEur: 120,
        supplierName: "VODAFONE ESPAÑA S.A.",
        fromName: "Vodafone",
        fromEmail: "facturas@vodafone.es",
      }),
      makeInvoice({
        id: "i2",
        totalEur: 180,
        supplierName: "INDIBA S.A.",
        fromName: "Indiba",
        fromEmail: "billing@indiba.com",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(0);
  });

  it("does NOT suggest unrelated 1:1 round amounts far apart in date", () => {
    const bbva = [
      makeBbva({
        id: "b1",
        amount: -50,
        date: Date.UTC(2026, 2, 20, 12, 0, 0),
        description: "PAGO CON TARJETA AMAZON",
        supplierName: "Amazon",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "i1",
        totalEur: 50,
        invoiceDateMs: Date.UTC(2026, 2, 5, 12, 0, 0),
        supplierName: "PROVEEDOR COMPLETAMENTE DISTINTO S.L.",
        fromName: "Otro Proveedor",
        fromEmail: "info@otroproveedor.es",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(0);
  });

  it("matches recurring monthly rent with different bank vs legal name when exact amount is locally unique", () => {
    const bbva = [
      makeBbva({
        id: "b-oct",
        amount: -1173,
        date: Date.UTC(2026, 9, 8, 12, 0, 0),
        description: "TRANSFERENCIAS,Nieves Padilla",
        supplierName: "Nieves Padilla",
      }),
      makeBbva({
        id: "b-nov",
        amount: -1173,
        date: Date.UTC(2026, 10, 9, 12, 0, 0),
        description: "TRANSFERENCIAS,Nieves Padilla",
        supplierName: "Nieves Padilla",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "inv-oct",
        totalEur: 1173,
        invoiceDateMs: Date.UTC(2026, 9, 1, 12, 0, 0),
        supplierName: "ALFINM INVERSIONES SL",
        fromName: "ALFINM INVERSIONES SL",
        fromEmail: "admin@alfinm.es",
      }),
      makeInvoice({
        id: "inv-nov",
        totalEur: 1173,
        invoiceDateMs: Date.UTC(2026, 10, 3, 12, 0, 0),
        supplierName: "ALFINM INVERSIONES SL",
        fromName: "ALFINM INVERSIONES SL",
        fromEmail: "admin@alfinm.es",
      }),
      makeInvoice({
        id: "inv-dec",
        totalEur: 1173,
        invoiceDateMs: Date.UTC(2026, 11, 1, 12, 0, 0),
        supplierName: "ALFINM INVERSIONES SL",
        fromName: "ALFINM INVERSIONES SL",
        fromEmail: "admin@alfinm.es",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(2);
    expect(suggestions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ bbvaIds: ["b-oct"], invoiceIds: ["inv-oct"], diffEur: 0 }),
        expect.objectContaining({ bbvaIds: ["b-nov"], invoiceIds: ["inv-nov"], diffEur: 0 }),
      ]),
    );
  });

  it("matches grouped 1:N supplier invoices across more than 30 days within the same year (e.g. Dimaco)", () => {
    const bbva = [
      makeBbva({
        id: "b-dimaco",
        amount: -320.53,
        date: Date.UTC(2026, 10, 27, 12, 0, 0),
        description: "ADEUDO A SU CARGO DIMACO TRADING S.L.",
        supplierName: "DIMACO TRADING S.L.",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "d-1",
        totalEur: 14.52,
        invoiceDateMs: Date.UTC(2026, 8, 15, 12, 0, 0), // 73 days earlier
        supplierName: "Dimaco",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
      makeInvoice({
        id: "d-2",
        totalEur: 174.12,
        invoiceDateMs: Date.UTC(2026, 9, 2, 12, 0, 0), // 56 days earlier
        supplierName: "Dimaco",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
      makeInvoice({
        id: "d-3",
        totalEur: 131.89,
        invoiceDateMs: Date.UTC(2026, 9, 20, 12, 0, 0), // 38 days earlier
        supplierName: "Dimaco",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.kind).toBe("1_to_n");
    expect(suggestions[0]?.invoiceIds.sort()).toEqual(["d-1", "d-2", "d-3"]);
  });

  it("reapplies learned manual pairings with accepted differences automatically (e.g. Salitre rent -> Emilio)", () => {
    const bbva = [
      makeBbva({
        id: "b-aug",
        amount: -1351,
        date: Date.UTC(2026, 7, 2, 12, 0, 0),
        description: "TRANSFERENCIAS,ALQUILER LOCAL CALLE SALITRE",
        supplierName: "",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "inv-emilio-aug",
        totalEur: 1275,
        invoiceDateMs: Date.UTC(2026, 7, 1, 12, 0, 0),
        supplierName: "EMILIO DE LA CRUZ CANTERO",
        supplierNif: "24.850.935-X",
        fromName: "Emilio",
        fromEmail: "emilio@example.com",
      }),
    ];
    const learnedKey = normalizeBbvaPatternKey("", "TRANSFERENCIAS,ALQUILER LOCAL CALLE SALITRE")!;

    const suggestions = computeReconciliationSuggestions(bbva, invoices, [
      {
        bbvaKey: learnedKey,
        supplierNifKey: "24850935X",
        supplierNameKey: "emilio de la cruz cantero",
        acceptDifference: true,
        acceptedDiffEur: 76,
      },
    ]);

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.bbvaIds).toEqual(["b-aug"]);
    expect(suggestions[0]?.invoiceIds).toEqual(["inv-emilio-aug"]);
    expect(suggestions[0]?.acceptDifference).toBe(true);
    expect(suggestions[0]?.diffEur).toBe(76);
  });

  it("does NOT match recurring monthly subscriptions (e.g. Spotify) to invoices from earlier months", () => {
    const bbva = [
      makeBbva({
        id: "b-oct",
        amount: -20.99,
        date: Date.UTC(2026, 9, 5, 12, 0, 0),
        description: "Spotify P478F98027",
        supplierName: "Spotify P478F98027",
      }),
      makeBbva({
        id: "b-nov",
        amount: -20.99,
        date: Date.UTC(2026, 10, 4, 12, 0, 0),
        description: "Spotify P48BE0AADD",
        supplierName: "Spotify P48BE0AADD",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "inv-feb",
        totalEur: 20.99,
        invoiceDateMs: Date.UTC(2026, 1, 2, 12, 0, 0),
        invoiceNumber: "SP-2026-02",
        supplierName: "Spotify AB",
        fromName: "Spotify AB",
        fromEmail: "no-reply@spotify.com",
      }),
      makeInvoice({
        id: "inv-mar",
        totalEur: 20.99,
        invoiceDateMs: Date.UTC(2026, 2, 2, 12, 0, 0),
        invoiceNumber: "SP-2026-03",
        supplierName: "Spotify AB",
        fromName: "Spotify AB",
        fromEmail: "no-reply@spotify.com",
      }),
      makeInvoice({
        id: "inv-sep",
        totalEur: 20.99,
        invoiceDateMs: Date.UTC(2026, 8, 2, 12, 0, 0), // 33 days before Oct 5
        invoiceNumber: "SP-2026-09",
        supplierName: "Spotify AB",
        fromName: "Spotify AB",
        fromEmail: "no-reply@spotify.com",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(0);
  });

  it("does NOT suggest 1:N matches using invoices issued AFTER the BBVA payment (e.g. future Dimaco invoices)", () => {
    const bbva = [
      makeBbva({
        id: "b-dimaco-oct6",
        amount: -246.97,
        date: Date.UTC(2026, 9, 6, 12, 0, 0),
        description: "ADEUDO A SU CARGO DIMACO TRADING S.L.",
        supplierName: "DIMACO TRADING S.L.",
      }),
    ];
    const invoices = [
      makeInvoice({
        id: "d-sep30",
        totalEur: 10.29,
        invoiceDateMs: Date.UTC(2026, 8, 30, 12, 0, 0),
        supplierName: "Dimaco Trading SL",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
      makeInvoice({
        id: "d-oct07",
        totalEur: 11.62,
        invoiceDateMs: Date.UTC(2026, 9, 7, 12, 0, 0),
        supplierName: "Dimaco Trading SL",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
      makeInvoice({
        id: "d-oct14",
        totalEur: 11.74,
        invoiceDateMs: Date.UTC(2026, 9, 14, 12, 0, 0),
        supplierName: "Dimaco Trading SL",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
      makeInvoice({
        id: "d-oct21",
        totalEur: 94.14,
        invoiceDateMs: Date.UTC(2026, 9, 21, 12, 0, 0),
        supplierName: "Dimaco Trading SL",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
      makeInvoice({
        id: "d-oct22",
        totalEur: 60.5,
        invoiceDateMs: Date.UTC(2026, 9, 22, 12, 0, 0),
        supplierName: "Dimaco Trading SL",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
      makeInvoice({
        id: "d-nov11",
        totalEur: 58.69,
        invoiceDateMs: Date.UTC(2026, 10, 11, 12, 0, 0),
        supplierName: "Dimaco Trading SL",
        fromName: "Dimaco Trading SL",
        fromEmail: "facturas@dimaco.es",
      }),
    ];

    const suggestions = computeReconciliationSuggestions(bbva, invoices);
    expect(suggestions).toHaveLength(0);
  });
});

describe("aggregateSupplierAnnualAudit", () => {
  it("groups BBVA & invoices by supplier/learned alias and flags missing invoices, overpayments, and unlinked invoices", () => {
    const bbvaOutflows = [
      makeBbva({
        id: "b-rent",
        amount: -1351,
        description: "TRANSFERENCIAS,ALQUILER LOCAL CALLE SALITRE",
        supplierName: "",
        invoiceMatchStatus: "partial",
        linkedInvoiceIds: ["inv-emilio"],
        linkedInvoicesTotalEur: 1275,
      }),
      makeBbva({
        id: "b-dimaco",
        amount: -320.53,
        description: "ADEUDO DIMACO TRADING S.L.",
        supplierName: "DIMACO TRADING S.L.",
        invoiceMatchStatus: "unmatched",
      }),
    ];
    const activeInvoices = [
      makeInvoice({
        id: "inv-emilio",
        supplierName: "EMILIO DE LA CRUZ CANTERO",
        supplierNif: "24850935X",
        totalEur: 1275,
        linkedBbvaIds: ["b-rent"],
      }),
      makeInvoice({
        id: "inv-orange",
        supplierName: "Orange Espagne, S.A.U.",
        supplierNif: "A82009812",
        totalEur: 366.1,
        linkedBbvaIds: [],
      }),
    ];

    const items = aggregateSupplierAnnualAudit({
      bbvaOutflows,
      activeInvoices,
      learnedPatterns: [],
    });

    const emilio = items.find((i) => i.supplierNif === "24850935X");
    const dimaco = items.find((i) => i.supplierName.includes("DIMACO"));
    const orange = items.find((i) => i.supplierNif === "A82009812");

    expect(emilio?.status).toBe("possible_overpayment");
    expect(emilio?.deltaEur).toBe(76);
    expect(dimaco?.status).toBe("missing_invoices");
    expect(dimaco?.deltaEur).toBe(320.53);
    expect(orange?.status).toBe("invoices_without_payment");
    expect(orange?.deltaEur).toBe(-366.1);
  });

  it("ignores own-company forwarded fromName and uses learned patterns even when the supplier has no period invoices", () => {
    const bbvaOutflows = [
      makeBbva({
        id: "b-rent-q4",
        amount: -1351,
        description: "TRANSFERENCIAS,ALQUILER LOCAL CALLE SALITRE",
        supplierName: "",
        invoiceMatchStatus: "unmatched",
      }),
    ];
    const activeInvoices = [
      makeInvoice({
        id: "inv-nicolas",
        supplierName: "Nicolas Gonzales",
        supplierNif: "Y9080888L",
        fromName: "In&Out Salitre",
        fromEmail: "info@inandoutbelleza.com",
        totalEur: 320,
        linkedBbvaIds: [],
      }),
    ];

    // Without learned patterns, own-company fromName ("In&Out Salitre") must NOT absorb the rent payment
    const withoutPatterns = aggregateSupplierAnnualAudit({
      bbvaOutflows,
      activeInvoices,
      learnedPatterns: [],
    });
    const nicolasWithout = withoutPatterns.find((i) => i.supplierNif === "Y9080888L");
    expect(nicolasWithout?.bbvaCount).toBe(0);
    expect(nicolasWithout?.unmatchedBbva).toHaveLength(0);

    // With learned pattern from earlier months, the Q4 rent payment resolves to Emilio directly
    const withPatterns = aggregateSupplierAnnualAudit({
      bbvaOutflows,
      activeInvoices,
      learnedPatterns: [
        {
          bbvaKey: "alquiler local calle salitre",
          supplierNifKey: "24850935X",
          supplierNameKey: "emilio de la cruz cantero",
          supplierDisplayName: "EMILIO DE LA CRUZ CANTERO",
          acceptDifference: true,
          acceptedDiffEur: 76,
        },
      ],
    });
    const emilio = withPatterns.find((i) => i.supplierKey === "nif:24850935X");
    expect(emilio?.supplierName).toBe("EMILIO DE LA CRUZ CANTERO");
    expect(emilio?.supplierNif).toBe("24850935X");
    expect(emilio?.unmatchedBbva).toHaveLength(1);
    expect(emilio?.unmatchedBbva[0]?.id).toBe("b-rent-q4");

    const nicolasWith = withPatterns.find((i) => i.supplierNif === "Y9080888L");
    expect(nicolasWith?.unmatchedBbva).toHaveLength(0);
  });
});
