import type { AdminBbvaEntry } from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import {
  computeQuarterPreviewData,
  type FinanceCashRow,
  type FinanceCenterInfo,
} from "./adminFinance.js";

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

  it("computes cash selection up to BBVA cash-deposit, card totals, new clients, and 21% VAT", () => {
    const day1 = new Date(2026, 3, 5, 11, 0, 0).getTime();
    const day2 = new Date(2026, 3, 6, 11, 0, 0).getTime();

    const bbva: AdminBbvaEntry[] = [
      {
        id: "b1",
        date: day1,
        description: "INGRESO EN EFECTIVO",
        amount: 100,
        type: "cash-deposit",
        user: null,
      },
      {
        id: "b2",
        date: day1,
        description: "PA CON TARJETA PROVEEDOR",
        amount: -200,
        type: "credit-card-payment",
        user: null,
      },
      {
        id: "b3",
        date: day2,
        description: "PAGO NOMINA",
        amount: -1000,
        type: "salary-payment",
        user: null,
      },
      {
        id: "b4",
        date: day2,
        description: "SEGURIDAD SOCIAL",
        amount: -300,
        type: "social-security-payment",
        user: null,
      },
      {
        id: "b5",
        date: day2,
        description: "IMPUESTOS AEAT",
        amount: -150,
        type: "tax-payment",
        user: null,
      },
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

    // Deductible outputs: credit-card (-200) + social-security (-300) + 0.23 * salary (-1000) = -730
    expect(preview.expensesByType.deductibleOutputsEur).toBe(730);
    expect(preview.expensesByType.salariesEur).toBe(1000);
    expect(preview.expensesByType.socialSecurityEur).toBe(300);
    expect(preview.expensesByType.taxesEur).toBe(150);

    // Subject to VAT: 830 - 730 = 100; VAT 21% = 21
    expect(preview.vatSubjectEur).toBe(100);
    expect(preview.vatPayableEur).toBe(21);
    expect(preview.toEmitCount).toBe(3); // c-cash-1, c-cash-2, c-card
    expect(preview.allBillNumbers).toEqual(["16000010"]);
  });
});
