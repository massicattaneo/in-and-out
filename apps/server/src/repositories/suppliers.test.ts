import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { parseAiStructuredJson } from "./supplierInvoiceParser.js";
import {
  buildInvoiceRequestEmailHtml,
  deduplicateAdminSuppliers,
  enrichSupplierFromInvoices,
  INVOICE_REQUESTS_COLLECTION,
  mergeAdminSuppliers,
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
    if (expected && typeof expected === "object" && "$nin" in (expected as Record<string, unknown>)) {
      const list = (expected as { $nin: unknown[] }).$nin;
      const actualStr = actual instanceof ObjectId ? actual.toHexString() : String(actual ?? "");
      const blocked = list.some((candidate) => {
        const candStr =
          candidate instanceof ObjectId ? candidate.toHexString() : String(candidate ?? "");
        return candStr === actualStr;
      });
      if (blocked) return false;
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
        async deleteMany(filter: Record<string, unknown>) {
          const list = getList(name);
          const remaining = list.filter((d) => !matchesFilter(d, filter));
          const deletedCount = list.length - remaining.length;
          store.set(name, remaining);
          return { deletedCount };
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

  it("auto-matches legal-suffix variants and shared email/phone, and supports manual & automatic merging", async () => {
    const bioId1 = new ObjectId();
    const bioId2 = new ObjectId();
    const emailDup1 = new ObjectId();
    const emailDup2 = new ObjectId();
    const { db, getList } = createFakeMongoDb({
      suppliers: [
        {
          _id: bioId1,
          supplierKey: "name:biologique espana s l",
          name: "BIOLOGIQUE ESPANA, S.L.",
          nif: "B81234567",
          aliases: ["BIOLOGIQUE ESPANA, S.L."],
          billingEmail: "administracion@biologiquerecherche.es",
          phone: null,
          whatsapp: null,
          website: null,
          preferredChannel: "email",
          notes: "Cuenta principal",
          contactSource: "manual",
          manualLockedFields: ["name"],
          createdAt: 1_700_000_000_000,
          updatedAt: 1_700_000_000_000,
        },
        {
          _id: bioId2,
          supplierKey: "name:biologique espana slu",
          name: "Biologique Espana SLU",
          nif: null,
          aliases: ["Biologique Espana SLU", "TRANSFERENCIA BIOLOGIQUE"],
          billingEmail: null,
          phone: "+34 911 222 333",
          whatsapp: null,
          website: "https://biologiquerecherche.es",
          preferredChannel: "manual",
          notes: "Nota secundaria",
          contactSource: "email_header",
          manualLockedFields: [],
          createdAt: 1_700_000_001_000,
          updatedAt: 1_700_000_001_000,
        },
        {
          _id: emailDup1,
          supplierKey: "name:proveedor a",
          name: "Proveedor A",
          nif: null,
          aliases: ["Proveedor A"],
          billingEmail: "facturas@compartido.es",
          phone: null,
          whatsapp: null,
          website: null,
          preferredChannel: "email",
          notes: null,
          contactSource: "invoice_ai",
          manualLockedFields: [],
          createdAt: 1_700_000_000_000,
          updatedAt: 1_700_000_000_000,
        },
        {
          _id: emailDup2,
          supplierKey: "name:proveedor b",
          name: "Proveedor B",
          nif: null,
          aliases: ["Proveedor B"],
          billingEmail: "facturas@compartido.es",
          phone: "612345678",
          whatsapp: null,
          website: null,
          preferredChannel: "email",
          notes: null,
          contactSource: "email_header",
          manualLockedFields: [],
          createdAt: 1_700_000_002_000,
          updatedAt: 1_700_000_002_000,
        },
      ],
      invoice_requests: [
        {
          _id: new ObjectId(),
          supplierKey: "name:biologique espana slu",
          supplierId: bioId2.toHexString(),
          supplierName: "Biologique Espana SLU",
          channel: "email",
          recipient: "administracion@biologiquerecherche.es",
          subject: "Solicitud",
          bodyText: "Hola",
          bbvaEntryIds: ["bbva-1"],
          totalMissingEur: 100,
          reminderNumber: 1,
          sentAt: 1_700_000_005_000,
        },
      ],
    });

    const dedupRes = await deduplicateAdminSuppliers(db, 1_750_000_000_000);
    expect(dedupRes.isOk()).toBe(true);
    if (dedupRes.isOk()) {
      expect(dedupRes.value.mergedGroupsCount).toBe(2);
      expect(dedupRes.value.removedSuppliersCount).toBe(2);
      expect(dedupRes.value.reassignedRequestsCount).toBe(1);
      expect(dedupRes.value.totalSuppliers).toBe(2);
    }

    const bioDoc = getList(SUPPLIERS_COLLECTION).find((d) => String(d._id) === bioId1.toHexString());
    expect(bioDoc?.supplierKey).toBe("nif:B81234567");
    expect(bioDoc?.phone).toBe("+34 911 222 333");
    expect(bioDoc?.aliases).toContain("Biologique Espana SLU");
    expect(bioDoc?.notes).toContain("Nota secundaria");
    expect(getList(INVOICE_REQUESTS_COLLECTION)[0]?.supplierId).toBe(bioId1.toHexString());
    expect(getList(INVOICE_REQUESTS_COLLECTION)[0]?.supplierKey).toBe("nif:B81234567");

    // Incoming automated sync with matching phone reuses existing supplier instead of duplicating
    const phoneMatchRes = await upsertSupplierContactFromSource(db, {
      name: "Proveedor B Renovado",
      phone: "+34 612 345 678",
      source: "invoice_ai",
    });
    expect(phoneMatchRes.created).toBe(false);
    expect(phoneMatchRes.supplier.id).toBe(emailDup1.toHexString());

    // Manual merge can combine any two remaining suppliers
    const manualMerge = await mergeAdminSuppliers(db, {
      targetId: bioId1.toHexString(),
      sourceIds: [emailDup1.toHexString()],
    });
    expect(manualMerge.isOk()).toBe(true);
    if (manualMerge.isOk()) {
      expect(manualMerge.value.mergedCount).toBe(1);
      expect(manualMerge.value.supplier.aliases).toContain("Proveedor A");
    }
    expect(getList(SUPPLIERS_COLLECTION)).toHaveLength(1);
  });
});
