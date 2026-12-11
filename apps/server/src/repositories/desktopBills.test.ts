import { describe, expect, it } from "vitest";
import { createBillTokenService } from "../pdf/billToken.js";
import { madridLocalToUtcMs } from "./booking.js";
import {
  computeNextSequentialBillNumber,
  groupClientCashRowsByDay,
} from "./desktopBills.js";

describe("computeNextSequentialBillNumber", () => {
  it("starts at <billRef>000001 when no previous bills exist for that center", () => {
    expect(computeNextSequentialBillNumber("14", [])).toBe("14000001");
    expect(computeNextSequentialBillNumber("15", ["14000123", "17000099"])).toBe("15000001");
  });

  it("increments the highest existing counter for the matching billRef", () => {
    expect(
      computeNextSequentialBillNumber("14", ["14000001", "14000123", "14000050", "15000999"]),
    ).toBe("14000124");
  });
});

describe("groupClientCashRowsByDay", () => {
  it("groups cash entries by Europe/Madrid calendar day, ignores deposits, and sorts newest first", () => {
    const tokens = createBillTokenService("test-secret");
    const day1Morning = madridLocalToUtcMs("2026-12-08", 10.5);
    const day1Evening = madridLocalToUtcMs("2026-12-08", 19.25);
    const day2Noon = madridLocalToUtcMs("2026-12-10", 12);

    const { days, lastBillInfo } = groupClientCashRowsByDay(
      "cli-1",
      [
        {
          date: day1Morning,
          amount: 45,
          description: "Manicura",
          user: "salitre",
          billNumber: "14000123",
          billInfo: {
            name: "Lucía Gómez",
            nif: "12345678A",
            address: "C/ Salitre 1",
            city: "Málaga",
            cap: "29002",
          },
        },
        {
          date: day1Evening,
          amount: 30.5,
          description: "Crema facial",
          user: "salitre",
        },
        {
          date: day1Evening,
          amount: -50,
          description: "Ingreso banco",
          user: "salitre",
          isDeposit: true,
        },
        {
          date: day2Noon,
          amount: 120,
          description: "Bono LPG",
          user: "buenaventura",
        },
      ],
      tokens,
    );

    expect(days).toHaveLength(2);
    expect(days[0]).toMatchObject({
      dateStr: "2026-12-10",
      totalAmountEur: 120,
      entriesCount: 1,
      billNumber: null,
      billInfo: null,
      centerId: "buenaventura",
      previewPath: null,
    });
    expect(days[1]).toMatchObject({
      dateStr: "2026-12-08",
      totalAmountEur: 75.5,
      entriesCount: 2,
      billNumber: "14000123",
      centerId: "salitre",
    });
    expect(days[1]?.previewPath).toContain("/api/pdf/bill/cli-1/2026-12-08?token=");
    expect(lastBillInfo).toEqual({
      name: "Lucía Gómez",
      nif: "12345678A",
      address: "C/ Salitre 1",
      city: "Málaga",
      cap: "29002",
    });
  });
});

describe("createBillTokenService", () => {
  it("signs and verifies (clientId, dateStr) pairs deterministically and rejects mismatched inputs", () => {
    const svc = createBillTokenService("secret-xyz");
    const token = svc.signToken("cli-1", "2026-12-10");
    expect(token).toHaveLength(32);
    expect(svc.verifyToken("cli-1", "2026-12-10", token)).toBe(true);
    expect(svc.verifyToken("cli-1", "2026-12-11", token)).toBe(false);
    expect(svc.verifyToken("cli-2", "2026-12-10", token)).toBe(false);
    expect(svc.verifyToken("cli-1", "2026-12-10", "0".repeat(32))).toBe(false);
  });
});
