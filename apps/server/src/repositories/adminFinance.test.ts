import type { AdminBbvaEntry, BbvaEntryType } from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import {
  computeBenefitsPreviewData,
  computeQuarterComparisonData,
  computeQuarterPreviewData,
  type FinanceCashRow,
  type FinanceCenterInfo,
} from "./adminFinance.js";
import { computeBbvaExpenseMeta } from "./expenseClassifier.js";
import { computeBbvaEntryTax } from "./vatCalculator.js";

function makeBbva(input: {
  id: string;
  date: number;
  description: string;
  amount: number;
  type: BbvaEntryType;
  user?: AdminBbvaEntry["user"];
}): AdminBbvaEntry {
  return {
    id: input.id,
    date: input.date,
    description: input.description,
    amount: input.amount,
    type: input.type,
    user: input.user ?? null,
    ...computeBbvaEntryTax(input, {}),
    ...computeBbvaExpenseMeta(input, {}),
  };
}

describe("computeQuarterPreviewData", () => {
  const centers: FinanceCenterInfo[] = [
    { id: "salitre", label: "Salitre", physical: true, closed: false, billRef: "14" },
    { id: "buenaventura", label: "Buenaventura", physical: true, closed: false, billRef: "15" },
    { id: "online", label: "Online", physical: false, closed: false, billRef: "16" },
    { id: "compania", label: "Compañía", physical: true, closed: true, billRef: "11" },
  ];

  const fromMs = new Date(2026, 3, 1, 0, 0, 0).getTime();
  const toMs = new Date(2026, 5, 30, 23, 59, 59).getTime();

  it("detects unemitted rows related to preemitted bills on the same Madrid day", () => {
    const dayMs = new Date(2026, 3, 10, 12, 0, 0).getTime();
    const cash: FinanceCashRow[] = [
      {
        id: "c1",
        date: dayMs,
        amount: 50,
        type: "tarjeta",
        user: "salitre",
        clientId: "cli-1",
        description: "Limpieza",
        billNumber: "14000001",
      },
      {
        id: "c2",
        date: dayMs + 3600_000,
        amount: 30,
        type: "efectivo",
        user: "salitre",
        clientId: "cli-1",
        description: "Crema",
        billNumber: null,
      },
    ];

    const preview = computeQuarterPreviewData({
      fromMs,
      toMs,
      centers,
      bbva: [],
      cash,
      clients: [],
    });

    expect(preview.canPreview).toBe(false);
    expect(preview.preemittedCount).toBe(1);
    expect(preview.relatedToUpdateCount).toBe(1);
    expect(preview.relatedToUpdateIds).toEqual(["c2"]);
  });

  it("computes cash selection up to BBVA cash-deposit, card totals, new clients, and real Modelo 303 VAT", () => {
    const day1 = new Date(2026, 3, 5, 11, 0, 0).getTime();
    const day2 = new Date(2026, 3, 6, 11, 0, 0).getTime();

    const bbva: AdminBbvaEntry[] = [
      makeBbva({
        id: "b1",
        date: day1,
        description: "INGRESO EN EFECTIVO",
        amount: 100,
        type: "cash-deposit",
      }),
      makeBbva({
        id: "b2",
        date: day1,
        description: "PA CON TARJETA PROVEEDOR",
        amount: -242,
        type: "credit-card-payment",
      }),
      makeBbva({
        id: "b3",
        date: day2,
        description: "PAGO NOMINA",
        amount: -1000,
        type: "salary-payment",
      }),
      makeBbva({
        id: "b4",
        date: day2,
        description: "SEGURIDAD SOCIAL",
        amount: -300,
        type: "social-security-payment",
      }),
      makeBbva({
        id: "b5",
        date: day2,
        description: "IMPUESTOS AEAT",
        amount: -150,
        type: "tax-payment",
      }),
    ];

    const cash: FinanceCashRow[] = [
      {
        id: "c-card",
        date: day1,
        amount: 500,
        type: "tarjeta",
        user: "salitre",
        clientId: "cli-a",
        description: "Facial",
        billNumber: null,
      },
      {
        id: "c-online",
        date: day1,
        amount: 200,
        type: "sabadell",
        user: "online",
        clientId: "cli-b",
        description: "Bono regalo",
        billNumber: "16000010",
      },
      {
        id: "c-cash-1",
        date: day1,
        amount: 60,
        type: "efectivo",
        user: "salitre",
        clientId: "cli-c",
        description: "Manicura",
        billNumber: null,
      },
      {
        id: "c-cash-2",
        date: day2,
        amount: 70,
        type: "efectivo",
        user: "buenaventura",
        clientId: "cli-d",
        description: "Pedicura",
        billNumber: null,
      },
      {
        id: "c-cash-extra",
        date: day2 + 86_400_000,
        amount: 90,
        type: "efectivo",
        user: "salitre",
        clientId: "cli-e",
        description: "Masaje",
        billNumber: null,
      },
      {
        id: "c-bank-deposit",
        date: day2,
        amount: -100,
        type: "efectivo",
        user: "salitre",
        clientId: "",
        description: "Deposito en Banco",
        billNumber: null,
      },
    ];

    const preview = computeQuarterPreviewData({
      fromMs,
      toMs,
      centers,
      bbva,
      cash,
      clients: [
        { created: day1, user: "salitre" },
        { created: day2, user: "salitre" },
        { created: day2, user: "online" },
      ],
    });

    expect(preview.canPreview).toBe(true);
    // cash-deposit is 100 -> picks c-cash-1 (60) + c-cash-2 (70) = 130 (> 100), stops before c-cash-extra
    expect(preview.totals.cashEur).toBe(130);
    expect(preview.totals.cardEur).toBe(700);
    expect(preview.totals.inputsEur).toBe(830);
    expect(preview.totals.newClientsCount).toBe(3);

    // Only credit-card (-242 -> base 200, IVA 42) has deductible VAT; SS, salaries, taxes are 0% VAT
    expect(preview.expensesByType.deductibleOutputsEur).toBe(242);
    expect(preview.expensesByType.salariesEur).toBe(1000);
    expect(preview.expensesByType.socialSecurityEur).toBe(300);
    expect(preview.expensesByType.taxesEur).toBe(150);

    // IVA Repercutido (split per row at 21%):
    // 500 -> 86.78, 200 -> 34.71, 60 -> 10.41, 70 -> 12.15 => 144.05
    expect(preview.vatSummary.repercutido.vatEur).toBe(144.05);
    // IVA Soportado: 242 -> 42.00
    expect(preview.vatSummary.soportado.totalVatEur).toBe(42);
    // Net VAT payable: 144.05 - 42.00 = 102.05
    expect(preview.vatSummary.netVatPayableEur).toBe(102.05);
    expect(preview.vatPayableEur).toBe(102.05);
    expect(preview.toEmitCount).toBe(3); // c-cash-1, c-cash-2, c-card
    expect(preview.allBillNumbers).toEqual(["16000010"]);
  });
});

describe("computeBenefitsPreviewData", () => {
  const centers: FinanceCenterInfo[] = [
    { id: "salitre", label: "Salitre", physical: true, closed: false },
    { id: "buenaventura", label: "Buenaventura", physical: true, closed: false },
    { id: "online", label: "Online", physical: false, closed: false },
  ];

  it("allocates online revenue and BBVA expenses proportionally and supports onlyEmitted", () => {
    const day = new Date(2026, 3, 10, 12, 0, 0).getTime();
    const cash: FinanceCashRow[] = [
      {
        id: "1",
        date: day,
        amount: 600,
        type: "tarjeta",
        user: "salitre",
        clientId: "c1",
        description: "Facial",
        billNumber: "14000001",
      },
      {
        id: "2",
        date: day,
        amount: 400,
        type: "efectivo",
        user: "buenaventura",
        clientId: "c2",
        description: "Manicura",
        billNumber: null,
      },
      {
        id: "3",
        date: day,
        amount: 200,
        type: "sabadell",
        user: "online",
        clientId: "c3",
        description: "Bono",
        billNumber: "16000001",
      },
    ];
    const bbva: AdminBbvaEntry[] = [
      makeBbva({
        id: "b1",
        date: day,
        description: "ALQUILER",
        amount: -500,
        type: "direct-bank-payment",
      }),
    ];

    const allRes = computeBenefitsPreviewData({ centers, bbva, cash, onlyEmitted: false });
    expect(allRes.totalPhysicalRevenueEur).toBe(1000);
    expect(allRes.totalOnlineRevenueEur).toBe(200);
    expect(allRes.totalExpensesEur).toBe(500);
    expect(allRes.totalNetProfitEur).toBe(700);
    expect(allRes.centers[0]).toMatchObject({
      centerId: "salitre",
      sharePct: 60,
      allocatedOnlineEur: 120,
      allocatedExpensesEur: -300,
      netProfitEur: 420,
    });

    const emittedRes = computeBenefitsPreviewData({ centers, bbva, cash, onlyEmitted: true });
    expect(emittedRes.totalPhysicalRevenueEur).toBe(600);
    expect(emittedRes.centers[0]?.sharePct).toBe(100);
    expect(emittedRes.centers[1]?.netProfitEur).toBe(0);
  });

  it("handles zero physical revenue without NaN", () => {
    const res = computeBenefitsPreviewData({
      centers,
      bbva: [
        makeBbva({
          id: "b1",
          date: Date.now(),
          description: "Gasto",
          amount: -100,
          type: "generic-payment",
        }),
      ],
      cash: [],
      onlyEmitted: false,
    });
    expect(res.centers.every((c) => Number.isFinite(c.netProfitEur))).toBe(true);
    expect(res.totalNetProfitEur).toBe(-100);
  });
});

describe("computeQuarterComparisonData", () => {
  const centers: FinanceCenterInfo[] = [
    { id: "salitre", label: "Salitre", physical: true, closed: false },
    { id: "online", label: "Online", physical: false, closed: false },
  ];

  it("compares 3 months and quarter total YoY in Europe/Madrid timezone", () => {
    const cash: FinanceCashRow[] = [
      {
        id: "c-2026-apr",
        date: new Date(2026, 3, 15, 12, 0, 0).getTime(),
        amount: 1200,
        type: "tarjeta",
        user: "salitre",
        clientId: "",
        description: "Ventas",
        billNumber: null,
      },
      {
        id: "c-2025-apr",
        date: new Date(2025, 3, 15, 12, 0, 0).getTime(),
        amount: 1000,
        type: "tarjeta",
        user: "salitre",
        clientId: "",
        description: "Ventas",
        billNumber: null,
      },
      {
        id: "c-2026-may",
        date: new Date(2026, 4, 10, 12, 0, 0).getTime(),
        amount: 300,
        type: "sabadell",
        user: "online",
        clientId: "",
        description: "Online",
        billNumber: null,
      },
    ];

    const comparison = computeQuarterComparisonData({
      year: 2026,
      quarter: 2,
      centers,
      cash,
    });

    expect(comparison.months.map((m) => m.title)).toEqual(["Abril", "Mayo", "Junio"]);
    expect(comparison.months[0]?.totalCurrentEur).toBe(1200);
    expect(comparison.months[0]?.totalPreviousEur).toBe(1000);
    expect(comparison.months[0]?.totalDeltaPct).toBe(20);
    expect(comparison.quarterTotal.totalCurrentEur).toBe(1500);
    expect(comparison.quarterTotal.totalPreviousEur).toBe(1000);
    expect(comparison.quarterTotal.totalDeltaEur).toBe(500);
    expect(comparison.quarterTotal.totalDeltaPct).toBe(50);
  });
});
