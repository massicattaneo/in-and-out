import {
  adminVatRulesListResponseSchema,
  type AdminBbvaEntry,
  type AdminVatRule,
} from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import {
  BUILTIN_VAT_RULES,
  computeAmountsForVatProfile,
  computeBbvaEntryTax,
  computeQuarterVatSummary,
  splitVatInclusive,
} from "./vatCalculator.js";

describe("vatCalculator — Spanish Modelo 303 math", () => {
  it("validates all built-in VAT rules against adminVatRulesListResponseSchema", () => {
    const parsed = adminVatRulesListResponseSchema.parse({ rules: [...BUILTIN_VAT_RULES] });
    expect(parsed.rules.length).toBe(BUILTIN_VAT_RULES.length);
  });

  it("splits VAT-inclusive revenue accurately at 21% without +21% overestimation", () => {
    expect(splitVatInclusive(121, 0.21)).toEqual({ baseEur: 100, vatEur: 21 });
    expect(splitVatInclusive(100, 0.21)).toEqual({ baseEur: 82.64, vatEur: 17.36 });
    expect(splitVatInclusive(-121, 0.21)).toEqual({ baseEur: -100, vatEur: -21 });
    expect(splitVatInclusive(0, 0.21)).toEqual({ baseEur: 0, vatEur: 0 });
  });

  it("computes rent (21% IVA - 19% IRPF) and professional (21% IVA - 15% IRPF) correctly", () => {
    // 1000 base + 210 IVA - 190 IRPF = 1020 paid in bank
    expect(computeAmountsForVatProfile(1020, "rent_21_irpf_19")).toEqual({
      baseEur: 1000,
      vatEur: 210,
      irpfEur: 190,
      ispVatEur: 0,
    });

    // 1000 base + 210 IVA - 150 IRPF = 1060 paid in bank
    expect(computeAmountsForVatProfile(1060, "professional_21_irpf_15")).toEqual({
      baseEur: 1000,
      vatEur: 210,
      irpfEur: 150,
      ispVatEur: 0,
    });
  });

  it("computes reduced 10%, super-reduced 4%, intra-EU ISP, exempt 0%, and non-deductible", () => {
    expect(computeAmountsForVatProfile(110, "reduced_10")).toEqual({
      baseEur: 100,
      vatEur: 10,
      irpfEur: 0,
      ispVatEur: 0,
    });
    expect(computeAmountsForVatProfile(104, "super_reduced_4")).toEqual({
      baseEur: 100,
      vatEur: 4,
      irpfEur: 0,
      ispVatEur: 0,
    });
    expect(computeAmountsForVatProfile(100, "intra_eu_isp")).toEqual({
      baseEur: 100,
      vatEur: 0,
      irpfEur: 0,
      ispVatEur: 21,
    });
    expect(computeAmountsForVatProfile(300, "exempt_0")).toEqual({
      baseEur: 300,
      vatEur: 0,
      irpfEur: 0,
      ispVatEur: 0,
    });
    expect(computeAmountsForVatProfile(50, "non_deductible")).toEqual({
      baseEur: 0,
      vatEur: 0,
      irpfEur: 0,
      ispVatEur: 0,
    });
  });

  it("applies strict priority: invoice > manual > exempt BBVA type > user rule > builtin rule > default 21%", () => {
    // Social security, salaries, taxes -> exempt 0% by default
    const ss = computeBbvaEntryTax(
      { amount: -500, type: "social-security-payment", description: "SEGURIDAD SOCIAL" },
      {},
    );
    expect(ss.vatProfile).toBe("exempt_0");
    expect(ss.vatAmountEur).toBe(0);

    const salary = computeBbvaEntryTax(
      { amount: -1500, type: "salary-payment", description: "NOMINA MARZO" },
      {},
    );
    expect(salary.vatProfile).toBe("exempt_0");
    expect(salary.vatAmountEur).toBe(0);

    // Built-in ISP rule for Meta/Google
    const meta = computeBbvaEntryTax(
      { amount: -250, type: "credit-card-payment", description: "PA CON TARJETA FACEBK *ADS" },
      {},
    );
    expect(meta.vatProfile).toBe("intra_eu_isp");
    expect(meta.vatSource).toBe("rule");
    expect(meta.vatAmountEur).toBe(0);

    // Built-in rent rule for landlord Nieves Padilla (1173 = 1150 base + 241.50 IVA - 218.50 IRPF)
    const nievesRent = computeBbvaEntryTax(
      { amount: -1173, type: "wire-payment", description: "TRANSFERENCIAS,Nieves Padilla" },
      {},
    );
    expect(nievesRent.vatProfile).toBe("rent_21_irpf_19");
    expect(nievesRent.vatSource).toBe("rule");
    expect(nievesRent.vatBaseEur).toBe(1150);
    expect(nievesRent.vatAmountEur).toBe(241.5);
    expect(nievesRent.irpfAmountEur).toBe(218.5);

    // User rule beats built-in rule
    const userRules: AdminVatRule[] = [
      {
        id: "r1",
        pattern: "GESTORIA",
        vatProfile: "professional_21_irpf_15",
        expenseCategory: "asesoria_servicios",
        label: "Gestoría",
        isBuiltin: false,
        priority: 10,
      },
    ];
    const gestoria = computeBbvaEntryTax(
      { amount: -106, type: "direct-bank-payment", description: "RECIBO GESTORIA GENERAL" },
      {},
      userRules,
    );
    expect(gestoria.vatProfile).toBe("professional_21_irpf_15");
    expect(gestoria.vatSource).toBe("rule");
    expect(gestoria.vatBaseEur).toBe(100);
    expect(gestoria.vatAmountEur).toBe(21);
    expect(gestoria.irpfAmountEur).toBe(15);

    // Manual override beats rules
    const manual = computeBbvaEntryTax(
      { amount: -110, type: "credit-card-payment", description: "RESTAURANTE" },
      { manualVatProfile: "reduced_10", reconciled: true },
      userRules,
    );
    expect(manual.vatSource).toBe("manual");
    expect(manual.vatAmountEur).toBe(10);

    // Custom exact VAT beats profile calculation (e.g. mixed-rate invoice)
    const custom = computeBbvaEntryTax(
      { amount: -150, type: "credit-card-payment", description: "CARREFOUR MIXTO" },
      { manualVatProfile: "standard_21", customBaseEur: 132, customVatEur: 18 },
    );
    expect(custom.vatSource).toBe("manual");
    expect(custom.vatBaseEur).toBe(132);
    expect(custom.vatAmountEur).toBe(18);

    // Linked invoice beats everything
    const invoiced = computeBbvaEntryTax(
      { amount: -121, type: "wire-payment", description: "PROVEEDOR X" },
      { manualVatProfile: "exempt_0" },
      userRules,
      { id: "inv-1", vatProfile: "standard_21", baseEur: 100, vatEur: 21, irpfEur: 0 },
    );
    expect(invoiced.vatSource).toBe("invoice");
    expect(invoiced.reconciled).toBe(true);
    expect(invoiced.vatAmountEur).toBe(21);
  });

  it("computes full Modelo 303 summary including carry-over credit, ISP, IRPF info, and coverage", () => {
    const bbvaEntries: AdminBbvaEntry[] = [
      {
        id: "b1",
        date: 1,
        description: "LIQUIDACION REMESA DE COMERCIOS",
        amount: 1200,
        type: "pos-deposit",
        user: null,
        expenseCategory: "otros",
        expenseCategorySource: "default",
        supplierName: "",
        ...computeBbvaEntryTax(
          { amount: 1200, type: "pos-deposit", description: "LIQUIDACION REMESA DE COMERCIOS" },
          {},
        ),
      },
      {
        id: "b2",
        date: 2,
        description: "ALQUILER LOCAL SALITRE",
        amount: -1020,
        type: "wire-payment",
        user: null,
        expenseCategory: "alquiler",
        expenseCategorySource: "rule",
        supplierName: "ALQUILER LOCAL SALITRE",
        ...computeBbvaEntryTax(
          { amount: -1020, type: "wire-payment", description: "ALQUILER LOCAL SALITRE" },
          {},
        ),
      },
      {
        id: "b3",
        date: 3,
        description: "PA CON TARJETA PROVEEDOR COSMETICA",
        amount: -121,
        type: "credit-card-payment",
        user: null,
        expenseCategory: "proveedores_estetica",
        expenseCategorySource: "rule",
        supplierName: "PROVEEDOR COSMETICA",
        ...computeBbvaEntryTax(
          {
            amount: -121,
            type: "credit-card-payment",
            description: "PA CON TARJETA PROVEEDOR COSMETICA",
          },
          {},
        ),
      },
      {
        id: "b4",
        date: 4,
        description: "SEGURIDAD SOCIAL",
        amount: -800,
        type: "social-security-payment",
        user: null,
        expenseCategory: "personal",
        expenseCategorySource: "rule",
        supplierName: "SEGURIDAD SOCIAL",
        ...computeBbvaEntryTax(
          { amount: -800, type: "social-security-payment", description: "SEGURIDAD SOCIAL" },
          {},
        ),
      },
      {
        id: "b5",
        date: 5,
        description: "PA CON TARJETA FACEBK ADS",
        amount: -200,
        type: "credit-card-payment",
        user: null,
        expenseCategory: "marketing",
        expenseCategorySource: "rule",
        supplierName: "FACEBK ADS",
        ...computeBbvaEntryTax(
          { amount: -200, type: "credit-card-payment", description: "PA CON TARJETA FACEBK ADS" },
          {},
        ),
      },
    ];

    const summary = computeQuarterVatSummary({
      revenueRows: [{ amount: 1210 }, { amount: 121 }], // Total 1331 -> Base 1100, IVA 231
      bbvaEntries,
      cashCardEur: 1210,
      carryOverCreditEur: 50,
    });

    expect(summary.repercutido).toEqual({
      grossEur: 1331,
      baseEur: 1100,
      vatEur: 231,
      refundsEur: 0,
    });
    // Soportado: rent (210 verified via rule) + supplier (21 estimated) = 231. SS=0, Meta ISP=0.
    expect(summary.soportado.totalVatEur).toBe(231);
    expect(summary.soportado.verifiedVatEur).toBe(210);
    expect(summary.soportado.estimatedVatEur).toBe(21);
    expect(summary.intraEuIsp).toEqual({ count: 1, baseEur: 200, vatEur: 42 });
    expect(summary.withholdingsInfo.rentIrpf115Eur).toBe(190);
    // Net: 231 - 231 - 50 = -50 (credit / a compensar)
    expect(summary.netVatPayableEur).toBe(-50);
    expect(summary.isCredit).toBe(true);
    // Coverage: 3 operational expenses (b2 rule, b3 default, b5 rule) -> 2/3 verified = 66.67%
    expect(summary.coverage.totalExpensesCount).toBe(3);
    expect(summary.coverage.verifiedCount).toBe(2);
    expect(summary.coverage.estimatedCount).toBe(1);
    expect(summary.coverage.coveragePct).toBe(66.67);
    // Reconciliation check: cashCard 1210 vs BBVA POS 1200 -> diff 10
    expect(summary.reconciliationCheck).toEqual({
      cashCardEur: 1210,
      bbvaPosAndStripeEur: 1200,
      diffEur: 10,
    });
  });

  it("preserves exact cent conservation across 1-cent remainders for VAT-inclusive and IRPF profiles", () => {
    for (let cents = 1; cents <= 10500; cents += 37) {
      const gross = cents / 100;
      const split21 = splitVatInclusive(gross, 0.21);
      expect(Math.round((split21.baseEur + split21.vatEur) * 100)).toBe(cents);

      const rent = computeAmountsForVatProfile(gross, "rent_21_irpf_19");
      expect(Math.round((rent.baseEur + rent.vatEur - rent.irpfEur) * 100)).toBe(cents);

      const prof = computeAmountsForVatProfile(gross, "professional_21_irpf_15");
      expect(Math.round((prof.baseEur + prof.vatEur - prof.irpfEur) * 100)).toBe(cents);
    }

    // Specific 1-cent remainder case (`100.02` on professional 21%/15%)
    const prof10002 = computeAmountsForVatProfile(100.02, "professional_21_irpf_15");
    expect(Math.round((prof10002.baseEur + prof10002.vatEur - prof10002.irpfEur) * 100)).toBe(
      10002,
    );
  });

  it("scales single-line vatLines and conserves exact cents across 3-way N:1 pro-rata BBVA splits", () => {
    const invoice = {
      id: "inv-n1",
      vatProfile: "standard_21" as const,
      baseEur: 82.64,
      vatEur: 17.36,
      irpfEur: 0,
      totalEur: 100,
      vatLines: [{ rate: 21, baseEur: 82.64, vatEur: 17.36 }],
      linkedBbvaIds: ["b1", "b2", "b3"],
    };
    const amountsById = new Map<string, number>([
      ["b1", -33.34],
      ["b2", -33.33],
      ["b3", -33.33],
    ]);

    const t1 = computeBbvaEntryTax(
      { id: "b1", amount: -33.34, type: "wire-payment", description: "PARTIAL 1" },
      { linkedInvoiceIds: ["inv-n1"] },
      [],
      [invoice],
      amountsById,
    );
    const t2 = computeBbvaEntryTax(
      { id: "b2", amount: -33.33, type: "wire-payment", description: "PARTIAL 2" },
      { linkedInvoiceIds: ["inv-n1"] },
      [],
      [invoice],
      amountsById,
    );
    const t3 = computeBbvaEntryTax(
      { id: "b3", amount: -33.33, type: "wire-payment", description: "PARTIAL 3" },
      { linkedInvoiceIds: ["inv-n1"] },
      [],
      [invoice],
      amountsById,
    );

    // Each peer must carry scaled vatLines (never unscaled 100% 82.64 / 17.36)
    expect(t1.vatLines).toHaveLength(1);
    expect(t1.vatLines[0]!.baseEur).toBeLessThan(30);
    // Sum across all 3 peers must conserve exact invoice base, VAT, and total to the single cent
    expect(Math.round((t1.vatBaseEur + t2.vatBaseEur + t3.vatBaseEur) * 100)).toBe(8264);
    expect(Math.round((t1.vatAmountEur + t2.vatAmountEur + t3.vatAmountEur) * 100)).toBe(1736);
    expect(
      Math.round(
        (t1.linkedInvoicesTotalEur + t2.linkedInvoicesTotalEur + t3.linkedInvoicesTotalEur) * 100,
      ),
    ).toBe(10000);
  });
});
