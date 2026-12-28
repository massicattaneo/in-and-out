import { describe, expect, it } from "vitest";
import { classifyBbvaEntry, parseBbvaCsvBuffer, resolveEffectiveBbvaType } from "./bbvaParser.js";

describe("bbvaParser", () => {
  it("classifies all 11 BBVA entry types and applies date shifts", () => {
    // Monday 2026-04-06 -> shifted back 3 days to Friday 2026-04-03
    const mondayMs = new Date(2026, 3, 6).getTime();
    const posMonday = classifyBbvaEntry({
      date: mondayMs,
      description: "LIQUIDACION REMESA DE COMERCIOS 1234",
      amount: 850.5,
    });
    expect(posMonday.type).toBe("pos-deposit");
    expect(new Date(posMonday.date).getDate()).toBe(3);

    // Tuesday 2026-04-07 -> shifted back 1 day to Monday 2026-04-06
    const tuesdayMs = new Date(2026, 3, 7).getTime();
    const posTuesday = classifyBbvaEntry({
      date: tuesdayMs,
      description: "LIQUIDACION REMESA DE COMERCIOS 5678",
      amount: 400,
    });
    expect(posTuesday.type).toBe("pos-deposit");
    expect(new Date(posTuesday.date).getDate()).toBe(6);

    // Early-month salary (2026-04-03) -> shifted to end of March 2026
    const salaryEarly = classifyBbvaEntry({
      date: new Date(2026, 3, 3).getTime(),
      description: "PAGO NÓMINA EMPLEADA",
      amount: -1400,
    });
    expect(salaryEarly.type).toBe("salary-payment");
    expect(new Date(salaryEarly.date).getMonth()).toBe(2); // March

    // Late-month salary (2026-04-28) -> stays in April 2026
    const salaryLate = classifyBbvaEntry({
      date: new Date(2026, 3, 28).getTime(),
      description: "PAGO NOMINA ABRIL",
      amount: -1400,
    });
    expect(salaryLate.type).toBe("salary-payment");
    expect(new Date(salaryLate.date).getMonth()).toBe(3); // April

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "ORDEN PA RECIBIDA EN EUROS STRIPE",
        amount: 210,
      }),
    ).toMatchObject({ type: "stripe-deposit", user: "online" });

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "INGRESO EN EFECTIVO CAJERO",
        amount: 500,
      }).type,
    ).toBe("cash-deposit");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "ADEUDO SEGURIDAD SOCIAL",
        amount: -900,
      }).type,
    ).toBe("social-security-payment");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "PAGO DE IMPUESTOS AEAT",
        amount: -1200,
      }).type,
    ).toBe("tax-payment");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "TRIBUTOS MUNICIPALES",
        amount: -80,
      }).type,
    ).toBe("tax-payment");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "TRANSFERENCIAS PROVEEDOR",
        amount: -320,
      }).type,
    ).toBe("wire-payment");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "PA CON TARJETA AMAZON",
        amount: -45.9,
      }).type,
    ).toBe("credit-card-payment");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "ADEUDO POR DOMICILIAC NOMINA ENDESA",
        amount: -180,
      }).type,
    ).toBe("direct-bank-payment");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "DEVOLUCION PROVEEDOR",
        amount: 50,
      }).type,
    ).toBe("generic-deposit");

    expect(
      classifyBbvaEntry({
        date: mondayMs,
        description: "COMISION MANTENIMIENTO",
        amount: -12,
      }).type,
    ).toBe("generic-payment");
  });

  it("detects employee salary transfers by worker fullName without matching suppliers or landlords", () => {
    const context = {
      workerFullNames: [
        "Elena Amador",
        "Vela Sanchez Carmen Maria",
        "Maria Luque",
        "Fernandez Fernandez Virginia",
        "Bermudez Lopez Michel Alexandra",
        "Lazareva Yulia",
      ],
    };

    // Early April transfer to employee (spelling variant Michel/Michele) -> salary-payment shifted to March
    const michele = classifyBbvaEntry(
      {
        date: new Date(2026, 3, 6).getTime(),
        description: "TRANSFERENCIAS,Michele Bermudez",
        amount: -1204.69,
      },
      context,
    );
    expect(michele.type).toBe("salary-payment");
    expect(new Date(michele.date).getMonth()).toBe(2); // March

    // Single-name transfer matching distinctive worker name ("Yulia") -> salary-payment
    const yulia = classifyBbvaEntry(
      {
        date: new Date(2026, 3, 24).getTime(),
        description: "TRANSFERENCIAS,Yulia",
        amount: -1309.58,
      },
      context,
    );
    expect(yulia.type).toBe("salary-payment");

    // Late April transfer to employee -> salary-payment stays in April
    const luque = classifyBbvaEntry(
      {
        date: new Date(2026, 3, 24).getTime(),
        description: "TRANSFERENCIAS,María Luque",
        amount: -1341.11,
      },
      context,
    );
    expect(luque.type).toBe("salary-payment");
    expect(new Date(luque.date).getMonth()).toBe(3); // April

    // Supplier transfer must stay wire-payment
    const siberian = classifyBbvaEntry(
      {
        date: new Date(2026, 3, 13).getTime(),
        description: "TRANSFERENCIAS,Siberian",
        amount: -204.77,
      },
      context,
    );
    expect(siberian.type).toBe("wire-payment");

    // Landlords (Nieves Padilla, Piedad del Rio Mapelli) must stay wire-payment (rent), never salary-payment
    const nieves = classifyBbvaEntry(
      {
        date: new Date(2026, 3, 8).getTime(),
        description: "TRANSFERENCIAS,Nieves Padilla",
        amount: -1173,
      },
      context,
    );
    expect(nieves.type).toBe("wire-payment");

    const piedad = classifyBbvaEntry(
      {
        date: new Date(2026, 3, 6).getTime(),
        description: "TRANSFERENCIAS,PIEDAD DEL RIO MAPELLI",
        amount: -1042.4,
      },
      context,
    );
    expect(piedad.type).toBe("wire-payment");

    // TGSS NIF Q2827003A -> social-security-payment
    expect(
      classifyBbvaEntry({
        date: new Date(2026, 3, 6).getTime(),
        description: "PAGOS/COBROS POR SU CUENTA,0141010414100100 Q2827003A  3368-ING VOL PROV296",
        amount: -521.81,
      }).type,
    ).toBe("social-security-payment");
  });

  it("parses multi-line BBVA CSV buffers including commas in descriptions and skips invalid rows", () => {
    const csv = [
      "F.Valor,Fecha,Concepto,Movimiento,Extra,Importe,Divisa,Saldo",
      "07/04/2026,07/04/2026,CONCEPTO,PA CON TARJETA, PROVEEDOR S.L.,INFO,-125.50,EUR,5000.00",
      "08/04/2026,08/04/2026,CONCEPTO,INGRESO EN EFECTIVO SALITRE,INFO,600.00,EUR,5600.00",
      "",
      "linha-invalida-sin-fecha",
    ].join("\r\n");

    const parsed = parseBbvaCsvBuffer(Buffer.from(`\uFEFF${csv}`, "utf-8"));
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      type: "credit-card-payment",
      description: "PA CON TARJETA, PROVEEDOR S.L.",
      amount: -125.5,
      user: null,
    });
    expect(parsed[1]).toMatchObject({
      type: "cash-deposit",
      description: "INGRESO EN EFECTIVO SALITRE",
      amount: 600,
      user: null,
    });
  });

  it("matches single-name workers (Laura -> Laura lopez, Maria -> María Luque) without false positives and upgrades legacy wire-payment rows on read", () => {
    const workerFullNames = [
      "Laura",
      "Maria",
      "Lista de espera",
      "Practicas",
      "Fernandez Fernandez Virginia",
      "Godoy Garrido Ana",
      "Vela Sanchez Carmen Maria",
    ];

    expect(
      resolveEffectiveBbvaType({
        rawType: "wire-payment",
        amount: -1341.84,
        description: "TRANSFERENCIAS,Laura lopez",
        workerFullNames,
      }),
    ).toBe("salary-payment");

    expect(
      resolveEffectiveBbvaType({
        rawType: "wire-payment",
        amount: -1341.11,
        description: "TRANSFERENCIAS,María Luque",
        workerFullNames,
      }),
    ).toBe("salary-payment");

    expect(
      resolveEffectiveBbvaType({
        rawType: "wire-payment",
        amount: -1309.58,
        description: "TRANSFERENCIAS,VIRGINIA FERNANDEZ",
        workerFullNames,
      }),
    ).toBe("salary-payment");

    // Manual override must be respected
    expect(
      resolveEffectiveBbvaType({
        rawType: "wire-payment",
        amount: -1309.58,
        description: "TRANSFERENCIAS,VIRGINIA FERNANDEZ",
        manualType: true,
        workerFullNames,
      }),
    ).toBe("wire-payment");

    // 3-word aesthetics supplier containing "MARIA" must NOT match single-word worker "Maria"
    expect(
      resolveEffectiveBbvaType({
        rawType: "wire-payment",
        amount: -420,
        description: "TRANSFERENCIAS,MARIA DEL CARMEN NEBRO",
        workerFullNames,
      }),
    ).toBe("wire-payment");

    // Company/rent transfers must stay wire-payment
    expect(
      resolveEffectiveBbvaType({
        rawType: "wire-payment",
        amount: -500,
        description: "TRANSFERENCIAS,HIDIME BELLEZA SL.",
        workerFullNames,
      }),
    ).toBe("wire-payment");
  });
});
