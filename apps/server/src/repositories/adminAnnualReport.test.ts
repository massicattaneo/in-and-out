import { describe, expect, it } from "vitest";
import { buildAnnualFinancialReportData } from "./adminAnnualReport.js";
import { madridLocalToUtcMs } from "./booking.js";
import { computeBbvaEntryTax } from "./vatCalculator.js";

describe("adminAnnualReport — Europe/Madrid quarter boundaries & verified invoice aggregation", () => {
  it("classifies late-night Q1/Q2 boundary transactions strictly in Europe/Madrid time", () => {
    // 2026-03-31 23:30 Europe/Madrid (CEST = UTC+2 -> 21:30 UTC) belongs to Q1
    const q1LateNightMs = madridLocalToUtcMs("2026-03-31", 23.5);
    // 2026-04-01 00:30 Europe/Madrid (CEST = UTC+2 -> 2026-03-31 22:30 UTC) belongs to Q2
    const q2EarlyMorningMs = madridLocalToUtcMs("2026-04-01", 0.5);

    const linkedExpense = {
      id: "bbva-1",
      date: q2EarlyMorningMs,
      description: "PROVEEDOR GENERICO",
      amount: -110,
      type: "wire-payment" as const,
      user: null,
      expenseCategory: "proveedores_estetica" as const,
      expenseCategorySource: "rule" as const,
      supplierName: "PROVEEDOR GENERICO",
      ...computeBbvaEntryTax(
        { id: "bbva-1", amount: -110, type: "wire-payment", description: "PROVEEDOR GENERICO" },
        { linkedInvoiceIds: ["inv-1"] },
        [],
        [
          {
            id: "inv-1",
            vatProfile: "reduced_10",
            baseEur: 100,
            vatEur: 10,
            irpfEur: 0,
            totalEur: 110,
          },
        ],
      ),
    };

    const report = buildAnnualFinancialReportData({
      year: 2026,
      nowMs: madridLocalToUtcMs("2026-06-15", 12),
      centers: [{ id: "salitre", label: "Salitre", physical: true, closed: false }],
      bbvaYear: [linkedExpense],
      cashYear: [
        {
          id: "c1",
          date: q1LateNightMs,
          amount: 121,
          type: "tarjeta",
          user: "salitre",
          clientId: "cli-1",
          description: "Servicio Q1",
          billNumber: null,
        },
        {
          id: "c2",
          date: q2EarlyMorningMs,
          amount: 242,
          type: "tarjeta",
          user: "salitre",
          clientId: "cli-2",
          description: "Servicio Q2",
          billNumber: null,
        },
      ],
      cashPrevYear: [],
      clientsYear: [],
    });

    expect(report.quarters[0]?.revenueEur).toBe(121);
    expect(report.quarters[1]?.revenueEur).toBe(242);
    expect(report.quarters[1]?.vatSoportadoEur).toBe(10);
    expect(report.vat.soportadoVatEur).toBe(10);
    expect(report.kpis.totalRevenueEur).toBe(363);
    expect(report.kpis.totalExpensesEur).toBe(110);
    expect(report.kpis.netResultEur).toBe(253);
  });
});
