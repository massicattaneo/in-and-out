import ExcelJS from "exceljs";
import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";

function createInMemoryFinanceDb(activeSid: string) {
  const bbvaDocs: Array<Record<string, unknown>> = [];
  const sessionDocs: Array<Record<string, unknown>> = [
    {
      sid: activeSid,
      userId: "maxi",
      subject: "admin:maxi",
      kind: "admin",
      adminLevel: 2,
      revokedAtMs: null,
      expiresAtMs: Date.now() + 60_000,
    },
  ];

  const db = {
    collection(name: string) {
      if (name === "desktop_sessions") {
        return {
          findOne: async (filter: Record<string, unknown>) =>
            sessionDocs.find((s) => s.sid === filter.sid) ?? null,
          updateOne: async () => ({ modifiedCount: 1 }),
        };
      }
      if (
        name === "centers" ||
        name === "workers" ||
        name === "vat_rules" ||
        name === "quarter_tax_settings"
      ) {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => [],
            }),
            toArray: async () => [],
          }),
          findOne: async () => null,
        };
      }
      if (name === "bbva") {
        return {
          find: (filter: Record<string, unknown> = {}) => {
            const dateFilter = filter.date as { $gte?: number; $lte?: number } | undefined;
            const matched = bbvaDocs.filter((doc) => {
              const d = doc.date as number;
              if (dateFilter?.$gte !== undefined && d < dateFilter.$gte) return false;
              if (dateFilter?.$lte !== undefined && d > dateFilter.$lte) return false;
              return true;
            });
            return {
              sort: () => ({
                toArray: async () =>
                  [...matched].sort((a, b) => (a.date as number) - (b.date as number)),
              }),
              toArray: async () => matched,
            };
          },
          insertMany: async (docs: Array<Record<string, unknown>>) => {
            bbvaDocs.push(...docs);
            return { insertedCount: docs.length };
          },
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;

  return { db, bbvaDocs };
}

describe("adminFinanceRoutes", () => {
  const desktopSessionTokens = createDesktopSessionTokenService("test-secret-key-1234567890");
  const activeSid = "test-admin-session-1";
  const adminToken = desktopSessionTokens.signToken({
    userId: "maxi",
    adminLevel: 2,
    sid: activeSid,
  });

  it("rejects unauthenticated requests to upload and export", async () => {
    const { db } = createInMemoryFinanceDb(activeSid);
    const app = createApp({
      db,
      desktopSessionTokens,
      webmasterEmail: "admin@inandoutbelleza.es",
    });

    const uploadRes = await app.request("/api/admin/finance/bbva-upload", { method: "POST" });
    expect(uploadRes.status).toBe(401);

    const exportRes = await app.request("/api/admin/finance/bbva-export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fromMs: 0, toMs: 1000 }),
    });
    expect(exportRes.status).toBe(401);
  });

  it("imports BBVA CSV files with deduplication and exports a valid XLSX workbook", async () => {
    const { db, bbvaDocs } = createInMemoryFinanceDb(activeSid);
    const app = createApp({
      db,
      desktopSessionTokens,
      webmasterEmail: "admin@inandoutbelleza.es",
    });

    const csvContent = [
      "F.Valor,Fecha,Concepto,Movimiento,Extra,Importe,Divisa,Saldo",
      "07/04/2026,07/04/2026,CONCEPTO,PA CON TARJETA AMAZON,INFO,-89.90,EUR,5000.00",
      "08/04/2026,08/04/2026,CONCEPTO,INGRESO EN EFECTIVO SALITRE,INFO,500.00,EUR,5500.00",
    ].join("\n");

    const form1 = new FormData();
    form1.append("files", new File([csvContent], "abril.csv", { type: "text/csv" }));

    const res1 = await app.request("/api/admin/finance/bbva-upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form1,
    });
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({ total: 2, inserted: 2, skipped: 0 });
    expect(bbvaDocs).toHaveLength(2);

    // Re-uploading the same CSV skips all duplicates
    const form2 = new FormData();
    form2.append("files", new File([csvContent], "abril-dup.csv", { type: "text/csv" }));
    const res2 = await app.request("/api/admin/finance/bbva-upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form2,
    });
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({ total: 2, inserted: 0, skipped: 2 });

    // Export XLSX marking the first entry
    const firstId = String(bbvaDocs[0]!._id);
    const fromMs = new Date(2026, 3, 1).getTime();
    const toMs = new Date(2026, 3, 30, 23, 59, 59).getTime();

    const exportRes = await app.request("/api/admin/finance/bbva-export", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fromMs,
        toMs,
        checkedIds: [firstId],
        periodLabel: "Q2 2026",
      }),
    });

    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-type")).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(exportRes.headers.get("content-disposition")).toContain(
      "Gastos BBVA In&Out Q2 2026.xlsx",
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await exportRes.arrayBuffer());
    const sheet = wb.getWorksheet("Gastos BBVA");
    expect(sheet).toBeDefined();
    expect(sheet?.rowCount).toBe(3); // header + 2 rows
    expect(sheet?.getRow(2).getCell(5).value).toBe("standard_21");
    expect(sheet?.getRow(2).getCell(10).value).toBe("X");
    expect(sheet?.getRow(3).getCell(10).value).toBe("");
  });
});
