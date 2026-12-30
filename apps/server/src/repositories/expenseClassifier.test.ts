import type { AdminVatRule } from "@in-and-out/domain";
import { describe, expect, it } from "vitest";
import { computeBbvaExpenseMeta, extractSupplierName } from "./expenseClassifier.js";

describe("expenseClassifier", () => {
  it("extracts clean supplier names from BBVA bank descriptions", () => {
    expect(extractSupplierName("TRANSFERENCIAS,Nieves Padilla")).toBe("Nieves Padilla");
    expect(extractSupplierName("TRANSFERENCIAS,Siberian comercial")).toBe("Siberian comercial");
    expect(extractSupplierName("PA CON TARJETA FACEBK 123456")).toBe("FACEBK");
    expect(
      extractSupplierName(
        "PAGO CON TARJETA EN SUPERMERCADOS,************2940 MERCADONA PLAYAMAR TORREMOLINOS ES",
      ),
    ).toBe("MERCADONA PLAYAMAR TORREMOLINOS");
    expect(extractSupplierName("ADEUDO POR DOMICILIAC NOMINA ENDESA ENERGIA")).toBe(
      "ENDESA ENERGIA",
    );
    expect(
      extractSupplierName("PAGO CON TARJETA,************2940 AMAZON* 404-2621950-42 LU"),
    ).toBe("AMAZON");
    expect(
      extractSupplierName("PAGO CON TARJETA,************2940 AMAZON* 4M3IG7MO5 ES"),
    ).toBe("AMAZON");
    expect(
      extractSupplierName("PAGO CON TARJETA,************2940 Amazon Prime*KL86L34I5 ES"),
    ).toBe("Amazon Prime");
  });

  it("classifies built-in Spanish expense categories accurately", () => {
    expect(
      computeBbvaExpenseMeta(
        { amount: -1173, type: "wire-payment", description: "TRANSFERENCIAS,Nieves Padilla" },
        {},
      ),
    ).toMatchObject({
      expenseCategory: "alquiler",
      expenseCategorySource: "rule",
      supplierName: "Nieves Padilla",
    });

    expect(
      computeBbvaExpenseMeta(
        { amount: -226.75, type: "wire-payment", description: "TRANSFERENCIAS,Siberian comercial" },
        {},
      ),
    ).toMatchObject({
      expenseCategory: "proveedores_estetica",
      expenseCategorySource: "rule",
    });

    expect(
      computeBbvaExpenseMeta(
        { amount: -1300, type: "salary-payment", description: "TRANSFERENCIAS,Elena Amador" },
        {},
      ),
    ).toMatchObject({
      expenseCategory: "personal",
      expenseCategorySource: "rule",
    });

    expect(
      computeBbvaExpenseMeta(
        { amount: -180, type: "direct-bank-payment", description: "ADEUDO ENDESA ENERGIA" },
        {},
      ),
    ).toMatchObject({
      expenseCategory: "suministros",
      expenseCategorySource: "rule",
    });

    expect(
      computeBbvaExpenseMeta(
        { amount: -55, type: "credit-card-payment", description: "PA CON TARJETA TIENDA LOCAL" },
        {},
      ),
    ).toMatchObject({
      expenseCategory: "otros",
      expenseCategorySource: "default",
    });
  });

  it("respects priority: manual override > user rule > built-in rule", () => {
    const userRules: AdminVatRule[] = [
      {
        id: "r1",
        pattern: "TIENDA LOCAL",
        vatProfile: "standard_21",
        expenseCategory: "equipamiento",
        label: "Tienda local",
        isBuiltin: false,
        priority: 10,
      },
    ];

    expect(
      computeBbvaExpenseMeta(
        { amount: -55, type: "credit-card-payment", description: "PA CON TARJETA TIENDA LOCAL" },
        {},
        userRules,
      ),
    ).toMatchObject({
      expenseCategory: "equipamiento",
      expenseCategorySource: "rule",
    });

    expect(
      computeBbvaExpenseMeta(
        { amount: -55, type: "credit-card-payment", description: "PA CON TARJETA TIENDA LOCAL" },
        { manualExpenseCategory: "marketing", supplierName: "Imprenta Centro" },
        userRules,
      ),
    ).toMatchObject({
      expenseCategory: "marketing",
      expenseCategorySource: "manual",
      supplierName: "Imprenta Centro",
    });
  });
});
