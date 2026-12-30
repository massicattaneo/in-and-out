import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { parseAiStructuredJson } from "./supplierInvoiceParser.js";
import {
  buildInvoiceRequestEmailHtml,
  enrichSupplierFromInvoices,
  INVOICE_REQUESTS_COLLECTION,
  mergeGroupsBySupplierKey,
  sendAdminInvoiceRequest,
  sendAdminInvoiceRequestsBatch,
  SUPPLIERS_COLLECTION,
  upsertAdminSupplier,
  upsertSupplierContactFromSource,
} from "./suppliers.js";

function matchesFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  for (const [key, expected] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(expected)) {
      if (!expected.some((sub) => matchesFilter(doc, sub as Record<string, unknown>))) return false;
      continue;
    }
    const actual = doc[key];
    if (expected && typeof expected === "object" && "$ne" in (expected as Record<string, unknown>)) {
      if (actual === (expected as { $ne: unknown }).$ne) return false;
      continue;
    }
    if (expected && typeof expected === "object" && "$in" in (expected as Record<string, unknown>)) {
      const list = (expected as { $in: unknown[] }).$in;
      const actualStr = actual instanceof ObjectId ? actual.toHexString() : String(actual ?? "");
      const ok = list.some((candidate) => {
        const candStr =
          candidate instanceof ObjectId ? candidate.toHexString() : String(candidate ?? "");
        return candStr === actualStr;
      });
      if (!ok) return false;
      continue;
    }
    const actualStr = actual instanceof ObjectId ? actual.toHexString() : actual;
    const expectedStr = expected instanceof ObjectId ? expected.toHexString() : expected;
    if (actualStr !== expectedStr) return false;
  }
  return true;
}

function createFakeMongoDb(seed: Record<string, Record<string, unknown>[]> = {}) {
  const store = new Map<string, Record<string, unknown>[]>();
  for (const [name, docs] of Object.entries(seed)) {
    store.set(
      name,
      docs.map((d) => ({ ...d })),
    );
  }

  const getList = (name: string) => {
    let list = store.get(name);
    if (!list) {
      list = [];
      store.set(name, list);
    }
    return list;
  };

  const db = {
    collection(name: string) {
      return {
        find(filter: Record<string, unknown> = {}) {
          const matched = getList(name).filter((d) => matchesFilter(d, filter));
          return {
            sort() {
              return this;
            },
            limit() {
              return this;
            },
            async toArray() {
              return matched.map((d) => ({ ...d }));
            },
          };
        },
        async findOne(filter: Record<string, unknown> = {}) {
          const found = getList(name).find((d) => matchesFilter(d, filter));
          return found ? { ...found } : null;
        },
        async insertOne(doc: Record<string, unknown>) {
          const insertedId = (doc._id as ObjectId | undefined) ?? new ObjectId();
          getList(name).push({ ...doc, _id: insertedId });
          return { insertedId };
        },
        async updateOne(filter: Record<string, unknown>, update: Record<string, unknown>) {
          const found = getList(name).find((d) => matchesFilter(d, filter));
          if (!found) return { matchedCount: 0, modifiedCount: 0 };
          if (update.$set && typeof update.$set === "object") {
            Object.assign(found, update.$set);
          }
          if (update.$inc && typeof update.$inc === "object") {
            for (const [k, delta] of Object.entries(update.$inc as Record<string, number>)) {
              found[k] = (typeof found[k] === "number" ? (found[k] as number) : 0) + delta;
            }
          }
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async updateMany(filter: Record<string, unknown>, update: Record<string, unknown>) {
          let modifiedCount = 0;
          for (const found of getList(name)) {
            if (!matchesFilter(found, filter)) continue;
            if (update.$set && typeof update.$set === "object") Object.assign(found, update.$set);
            if (update.$inc && typeof update.$inc === "object") {
              for (const [k, delta] of Object.entries(update.$inc as Record<string, number>)) {
                found[k] = (typeof found[k] === "number" ? (found[k] as number) : 0) + delta;
              }
            }
            modifiedCount += 1;
          }
          return { matchedCount: modifiedCount, modifiedCount };
        },
        async countDocuments() {
          return getList(name).length;
        },
      };
    },
  } as unknown as Db;

  return { db, getList };
}

describe("suppliers directory, AI web enrichment, and missing invoice requests", () => {
  it("extracts supplier contact info from Gemini invoice JSON while rejecting own/no-reply emails", () => {
    const parsed = parseAiStructuredJson(
      JSON.stringify({
        supplierName: "NATURA BISSE S.A.",
        supplierNif: "A08556677",
        supplierEmail: "Facturacion@NaturaBisse.com",
        supplierPhone: "+34 935 910 230",
        supplierWhatsapp: "612345678",
        supplierWebsite: "www.naturabisse.com",
        baseEur: 100,
        vatRate: 21,
        vatEur: 21,
        totalEur: 121,
      }),
    );

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.supplierEmail).toBe("facturacion@naturabisse.com");
      expect(parsed.data.supplierPhone).toBe("+34 935 910 230");
      expect(parsed.data.supplierWhatsapp).toBe("+34612345678");
      expect(parsed.data.supplierWebsite).toBe("https://www.naturabisse.com/");
    }

    const ownEmailParsed = parseAiStructuredJson(
      JSON.stringify({
        supplierName: "Test",
        supplierEmail: "facturas@inandoutbelleza.es",
      }),
    );
    expect(ownEmailParsed.ok).toBe(true);
    if (ownEmailParsed.ok) {
      expect(ownEmailParsed.data.supplierEmail).toBeNull();
    }
  });

  it("never overwrites manually locked fields when automated AI sources update a supplier", async () => {
    const { db } = createFakeMongoDb();
    const manualRes = await upsertAdminSupplier(db, {
      name: "Dimaco Estética S.L.",
      nif: "B29001122",
      billingEmail: "contabilidad@dimaco.es",
      whatsapp: "600111222",
    });
    expect(manualRes.isOk()).toBe(true);
    if (manualRes.isErr()) return;

    const autoRes = await upsertSupplierContactFromSource(db, {
      name: "Dimaco Estética S.L.",
      nif: "B29001122",
      billingEmail: "otro@dimaco.es",
      phone: "+34 952 000 111",
      website: "https://dimaco.es",
      source: "invoice_ai",
    });

    expect(autoRes.created).toBe(false);
    expect(autoRes.supplier.billingEmail).toBe("contabilidad@dimaco.es");
    expect(autoRes.supplier.whatsapp).toBe("+34600111222");
    expect(autoRes.supplier.phone).toBe("+34 952 000 111");
    expect(autoRes.supplier.website).toBe("https://dimaco.es/");

    const renamedRes = await upsertAdminSupplier(db, {
      id: manualRes.value.id,
      supplierKey: manualRes.value.supplierKey,
      name: "Dimaco Trading S.L.",
      nif: "B29001122",
    });
    expect(renamedRes.isOk()).toBe(true);
    if (renamedRes.isOk()) {
      expect(renamedRes.value.name).toBe("Dimaco Trading S.L.");
      expect(renamedRes.value.manualLockedFields).toContain("name");
      expect(renamedRes.value.aliases).toContain("Dimaco Estética S.L.");
      expect(renamedRes.value.aliases).toContain("Dimaco Trading S.L.");
    }
  });

  it("extracts contacts exclusively from the supplier's own invoices and PDFs", async () => {
    const invId = new ObjectId();
    const { db } = createFakeMongoDb({
      supplier_invoices: [
        {
          _id: invId,
          mailbox: "facturas",
          emailDateMs: Date.UTC(2026, 2, 1),
          fromName: "Proveedora S.L.",
          fromEmail: "no-reply@proveedora.es",
          subject: "Factura 1",
          fileId: "pdf-1",
          status: "confirmed",
          extractionStatus: "parsed",
          supplierName: "Proveedora S.L.",
          supplierNif: "B12345678",
          createdAt: 1_700_000_000_000,
          updatedAt: 1_700_000_000_000,
        },
        {
          _id: new ObjectId(),
          mailbox: "facturas",
          emailDateMs: Date.UTC(2026, 2, 2),
          fromName: "Otro Proveedor",
          fromEmail: "otro@otro.es",
          subject: "Factura ajena",
          fileId: "pdf-2",
          status: "confirmed",
          extractionStatus: "parsed",
          supplierName: "Otro Proveedor",
          supplierNif: "B99999999",
          supplierEmail: "otro@otro.es",
          createdAt: 1_700_000_000_000,
          updatedAt: 1_700_000_000_000,
        },
      ],
    });

    const extractPdf = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        supplierEmail: "facturacion@proveedora.es",
        supplierPhone: "+34 911 222 333",
        supplierWhatsapp: "611222333",
        supplierWebsite: "proveedora.es",
      },
    });

    const res = await enrichSupplierFromInvoices(
      db,
      { supplierName: "Proveedora S.L.", supplierNif: "B12345678" },
      { geminiApiKey: "test-key", geminiModel: "gemini-3.5-flash-lite" },
      {
        readPdf: async () => Buffer.from("%PDF-1.4"),
        extractPdf,
        nowMs: 1_700_000_000_000,
      },
    );

    expect(res.isOk()).toBe(true);
    expect(extractPdf).toHaveBeenCalledTimes(1);
    if (res.isOk()) {
      expect(res.value.scannedInvoicesCount).toBe(1);
      expect(res.value.scannedPdfsCount).toBe(1);
      expect(res.value.supplier.billingEmail).toBe("facturacion@proveedora.es");
      expect(res.value.supplier.whatsapp).toBe("+34611222333");
      expect(res.value.supplier.phone).toBe("+34 911 222 333");
      expect(res.value.supplier.website).toBe("https://proveedora.es/");
    }
  });

  it("sends missing invoice email from and with Reply-To info@, stamps BBVA entries, and supports batch send", async () => {
    const bbvaId1 = new ObjectId();
    const bbvaId2 = new ObjectId();
    const { db, getList } = createFakeMongoDb({
      bbva: [
        { _id: bbvaId1, date: Date.UTC(2026, 2, 10), description: "NATURA BISSE", amount: -121 },
        { _id: bbvaId2, date: Date.UTC(2026, 2, 15), description: "DIMACO", amount: -242 },
      ],
    });

    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      async sendEmail(payload) {
        if (payload.to === "fail@dimaco.es") throw new Error("SMTP rejected");
        sentEmails.push(payload);
      },
    };

    const singleRes = await sendAdminInvoiceRequest(
      db,
      {
        supplierKey: "name:naturabisse",
        supplierName: "Natura Bissé",
        channel: "email",
        recipient: "facturas@naturabisse.com",
        subject: "Solicitud de factura pendiente",
        bodyText: "Hola, necesitamos la factura del 10/03/2026 por 121,00 €.",
        bbvaEntryIds: [bbvaId1.toHexString()],
        saveContactToSupplier: true,
      },
      {
        mailer,
        emailInvoices: {
          facturas: {
            host: "imap.dondominio.com",
            port: 993,
            secure: true,
            user: "facturas@inandoutbelleza.com",
            pass: "secret",
          },
          info: {
            host: "imap.dondominio.com",
            port: 993,
            secure: true,
            user: "info@inandoutbelleza.com",
            pass: "secret",
          },
          geminiModel: "gemini-3.5-flash-lite",
        },
        sentByEmail: "admin@inandoutbelleza.es",
        nowMs: 1_750_000_000_000,
      },
    );

    expect(singleRes.isOk()).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.from).toContain("info@inandoutbelleza.com");
    expect(sentEmails[0]?.replyTo).toBe("info@inandoutbelleza.com");
    expect(sentEmails[0]?.html).toContain("info@inandoutbelleza.com");
    expect(sentEmails[0]?.html).toContain("B93140986");
    expect(getList(INVOICE_REQUESTS_COLLECTION)).toHaveLength(1);
    expect(getList(SUPPLIERS_COLLECTION)).toHaveLength(1);
    expect(getList("bbva")[0]?.invoiceRequestCount).toBe(1);
    expect(getList("bbva")[0]?.lastInvoiceRequestedTo).toBe("facturas@naturabisse.com");

    const batchRes = await sendAdminInvoiceRequestsBatch(
      db,
      {
        items: [
          {
            supplierKey: "name:naturabisse",
            supplierName: "Natura Bissé",
            recipientEmail: "facturas@naturabisse.com",
            bbvaEntryIds: [bbvaId1.toHexString()],
            isReminder: true,
          },
          {
            supplierKey: "name:dimaco",
            supplierName: "Dimaco",
            recipientEmail: "fail@dimaco.es",
            bbvaEntryIds: [bbvaId2.toHexString()],
            isReminder: false,
          },
        ],
      },
      { mailer },
    );

    expect(batchRes.isOk()).toBe(true);
    if (batchRes.isOk()) {
      expect(batchRes.value.sentCount).toBe(1);
      expect(batchRes.value.failedCount).toBe(1);
      expect(batchRes.value.results[0]?.ok).toBe(true);
      expect(batchRes.value.results[1]?.ok).toBe(false);
    }
    expect(sentEmails[1]?.from).toContain("info@inandoutbelleza.com");
    expect(sentEmails[1]?.replyTo).toBe("info@inandoutbelleza.com");
    expect(sentEmails[1]?.text).toContain("info@inandoutbelleza.com");

    const html = buildInvoiceRequestEmailHtml("Linea 1\nLinea 2", "info@inandoutbelleza.com");
    expect(html).toContain("HIDIME BELLEZA S.L.");
    expect(html).toContain("info@inandoutbelleza.com");
  });

  it("merges duplicate supplier groups that resolve to the same canonical supplierKey", () => {
    const merged = mergeGroupsBySupplierKey([
      {
        supplierKey: "nif:B81234567",
        supplierId: "sup-bio",
        supplierName: "BIOLOGIQUE ESPANA, S.L.",
        supplierNif: "B81234567",
        billingEmail: "administracion@biologiquerecherche.es",
        phone: null,
        whatsapp: null,
        website: null,
        preferredChannel: "email",
        notes: null,
        contactSource: "invoice_ai",
        bbvaItems: [
          {
            id: "bbva-a",
            date: Date.UTC(2026, 9, 19),
            description: "TRANSFERENCIA BIOLOGIQUE",
            amountEur: 1283.07,
            missingEur: 1283.07,
            isPartial: false,
            invoiceRequestCount: 0,
            lastInvoiceRequestedAt: null,
            lastInvoiceRequestedTo: null,
            lastInvoiceRequestChannel: null,
          },
        ],
        totalMissingEur: 1283.07,
        requestCount: 0,
        lastRequestedAt: null,
        lastRequestedTo: null,
        lastRequestChannel: null,
      },
      {
        supplierKey: "nif:B81234567",
        supplierId: "sup-bio",
        supplierName: "BIOLOGIQUE ESPANA, S.L.",
        supplierNif: "B81234567",
        billingEmail: "administracion@biologiquerecherche.es",
        phone: null,
        whatsapp: null,
        website: null,
        preferredChannel: "email",
        notes: null,
        contactSource: "invoice_ai",
        bbvaItems: [
          {
            id: "bbva-b",
            date: Date.UTC(2026, 9, 25),
            description: "ADEUDO BIOLOGIQUE",
            amountEur: 1283.07,
            missingEur: 1283.07,
            isPartial: false,
            invoiceRequestCount: 0,
            lastInvoiceRequestedAt: null,
            lastInvoiceRequestedTo: null,
            lastInvoiceRequestChannel: null,
          },
        ],
        totalMissingEur: 1283.07,
        requestCount: 0,
        lastRequestedAt: null,
        lastRequestedTo: null,
        lastRequestChannel: null,
      },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.bbvaItems).toHaveLength(2);
    expect(merged[0]?.totalMissingEur).toBe(2566.14);
  });
});
