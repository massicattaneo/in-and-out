import { ObjectId, type Db } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  buildInvoiceDedupeKeys,
  classifyEmailAttachment,
  computeQuarterKeyFromMs,
  computeSuggestedBbvaMatches,
  convertImageBufferToA4Pdf,
  isSignatureOrNoiseImage,
  scoreEmailForInvoice,
  syncEmailInvoices,
  uploadSupplierInvoiceManual,
  type NormalizedEmailAttachment,
  type ParsedSyncEmail,
} from "./emailInvoiceSync.js";
import { bodyStructureHasCandidateAttachment } from "./emailInvoiceSync/imapClient.js";
import {
  computeUnsyncedDateRanges,
  isUidInRanges,
  mergeUidIntoRanges,
} from "./emailInvoiceSync/syncWatermark.js";

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

function makeEmail(overrides: Partial<ParsedSyncEmail> = {}): ParsedSyncEmail {
  return {
    uid: 1,
    messageId: "<msg-1@example.com>",
    dateMs: Date.UTC(2026, 0, 15, 10, 0, 0),
    fromName: "Proveedor Estetica S.L.",
    fromEmail: "facturacion@proveedorestetica.es",
    subject: "Factura 2026/001",
    textBody: "Adjuntamos factura con NIF B12345678. Base Imponible 100 EUR, IVA 21%.",
    htmlBody: "",
    attachments: [],
    ...overrides,
  };
}

describe("emailInvoiceSync", () => {
  it("computes quarter keys correctly from UTC timestamps", () => {
    expect(computeQuarterKeyFromMs(Date.UTC(2026, 0, 10))).toBe("2026-Q1");
    expect(computeQuarterKeyFromMs(Date.UTC(2026, 4, 20))).toBe("2026-Q2");
    expect(computeQuarterKeyFromMs(Date.UTC(2026, 8, 30))).toBe("2026-Q3");
    expect(computeQuarterKeyFromMs(Date.UTC(2026, 11, 1))).toBe("2026-Q4");
  });

  it("filters out inline email signature logos and tiny images while accepting real invoice photos", () => {
    const inlineLogo: NormalizedEmailAttachment = {
      filename: "image001.jpg",
      contentType: "image/jpeg",
      contentDisposition: "inline",
      cid: "logo@mail",
      size: 60_000,
      content: Buffer.alloc(60_000),
    };
    const smallIcon: NormalizedEmailAttachment = {
      filename: "factura_scan.png",
      contentType: "image/png",
      contentDisposition: "attachment",
      size: 8_000,
      content: Buffer.alloc(8_000),
    };
    const realPhoto: NormalizedEmailAttachment = {
      filename: "ticket_leroy_merlin.jpg",
      contentType: "image/jpeg",
      contentDisposition: "attachment",
      size: 120_000,
      content: Buffer.alloc(120_000),
    };
    const pdfAtt: NormalizedEmailAttachment = {
      filename: "FV-2026-01.pdf",
      contentType: "application/pdf",
      contentDisposition: "attachment",
      size: 42_000,
      content: Buffer.from("%PDF-1.4"),
    };

    expect(isSignatureOrNoiseImage(inlineLogo, '<img src="cid:logo@mail" />')).toBe(true);
    expect(classifyEmailAttachment(inlineLogo, '<img src="cid:logo@mail" />')).toBe("ignore");
    expect(classifyEmailAttachment(smallIcon)).toBe("ignore");
    expect(classifyEmailAttachment(realPhoto)).toBe("image");
    expect(classifyEmailAttachment(pdfAtt)).toBe("pdf");
  });

  it("rejects booking notifications and newsletters on info@... while accepting real invoices", () => {
    const knownSuppliers = new Set<string>(["billing@natura-bisse.es"]);

    const bookingNoise = makeEmail({
      fromEmail: "reservas@inandoutbelleza.es",
      subject: "Nueva reserva confirmada - Maria Lopez",
      textBody: "Cita confirmada para el martes a las 11:00.",
      attachments: [],
    });
    expect(scoreEmailForInvoice(bookingNoise, "info", knownSuppliers).accept).toBe(false);

    const invoiceOnInfo = makeEmail({
      fromEmail: "billing@natura-bisse.es",
      subject: "Su factura mensual",
      attachments: [
        {
          filename: "factura-enero.pdf",
          contentType: "application/pdf",
          contentDisposition: "attachment",
          size: 50_000,
          content: Buffer.from("%PDF-1.4"),
        },
      ],
    });
    const res = scoreEmailForInvoice(invoiceOnInfo, "info", knownSuppliers);
    expect(res.accept).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(70);

    // Emails without a usable PDF/image attachment are skipped on both mailboxes
    const missingOnFacturas = makeEmail({
      subject: "Reenvío factura febrero",
      attachments: [],
    });
    expect(scoreEmailForInvoice(missingOnFacturas, "facturas", knownSuppliers).accept).toBe(false);
    expect(scoreEmailForInvoice(missingOnFacturas, "info", knownSuppliers).accept).toBe(false);
  });

  it("converts a PNG image buffer into a valid A4 PDF", async () => {
    const pdfBuffer = await convertImageBufferToA4Pdf(TINY_PNG, "image/png");
    expect(pdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdfBuffer.byteLength).toBeGreaterThan(200);
  });

  it("normalizes NIF punctuation and invoice numbers when generating deduplication keys", () => {
    const keysEmail = buildInvoiceDedupeKeys({
      supplierNif: "A82009812",
      invoiceNumber: "E10011492017-1026",
      totalEur: 416.22,
    });
    const keysManual = buildInvoiceDedupeKeys({
      supplierNif: "A-82009812",
      invoiceNumber: " E10011492017-1026 ",
      totalEur: 416.22,
    });
    expect(keysEmail).toEqual(keysManual);
    expect(keysEmail).toContain("nif_num:A82009812|E10011492017-1026");
    expect(keysEmail).toContain("num_amt:E10011492017-1026|416.22");
  });

  it("suggests matching BBVA entries by exact amount, supplier name, and date proximity", () => {
    const invoiceDate = Date.UTC(2026, 0, 12, 12, 0, 0);
    const matches = computeSuggestedBbvaMatches(
      {
        totalEur: 1031.16,
        invoiceDateMs: invoiceDate,
        emailDateMs: invoiceDate,
        supplierName: "NATURA BISSE INTERNATIONAL S.A.",
        fromName: "Natura Bisse",
      },
      [
        {
          id: "bbva-exact",
          date: Date.UTC(2026, 0, 14, 12, 0, 0),
          description: "ADEUDO A SU CARGO, NATURA BISSE INTERNATIONAL, S.A.",
          amount: -1031.16,
          linkedInvoiceId: null,
        },
        {
          id: "bbva-wrong-amount",
          date: Date.UTC(2026, 0, 14, 12, 0, 0),
          description: "NATURA BISSE",
          amount: -450.0,
          linkedInvoiceId: null,
        },
        {
          id: "bbva-already-linked",
          date: Date.UTC(2026, 0, 13, 12, 0, 0),
          description: "NATURA BISSE",
          amount: -1031.16,
          linkedInvoiceId: "other-inv",
        },
      ],
    );

    expect(matches).toHaveLength(1);
    expect(matches[0]?.bbvaId).toBe("bbva-exact");
    expect(matches[0]?.score).toBeGreaterThanOrEqual(95);
  });

  it("saves manual uploads to GridFS and inserts raw MongoDB docs without AI data (Phase 1)", async () => {
    const invoiceDocs: Array<Record<string, unknown>> = [];
    const storedPdfs = new Map<string, Buffer>();
    const fakeDb = {
      collection(name: string) {
        if (name !== "supplier_invoices") throw new Error(`Unexpected collection: ${name}`);
        return {
          findOne: async (filter: Record<string, unknown>) => {
            if (filter._id instanceof ObjectId) {
              return invoiceDocs.find((d) => String(d._id) === filter._id!.toString()) ?? null;
            }
            return null;
          },
          find: (filter: Record<string, unknown>) => ({
            toArray: async () => {
              const or = (filter.$or as Array<Record<string, unknown>> | undefined) ?? [];
              const shaClause = or.find((c) => typeof c.sha256 === "string");
              if (!shaClause) return [];
              return invoiceDocs.filter(
                (d) => d.status !== "discarded" && d.sha256 === shaClause.sha256,
              );
            },
          }),
          insertOne: async (doc: Record<string, unknown>) => {
            const _id = new ObjectId();
            invoiceDocs.push({ _id, ...doc });
            return { insertedId: _id };
          },
        };
      },
    } as unknown as Db;

    const storePdf = async (_db: Db, buf: Buffer) => {
      const id = new ObjectId();
      storedPdfs.set(id.toHexString(), buf);
      return id;
    };

    const pdfBytes = Buffer.from("%PDF-1.4\nfake-invoice-content");
    const first = await uploadSupplierInvoiceManual(fakeDb, {
      fileBuffer: pdfBytes,
      fileName: "Orange 1226.pdf",
      mimeType: "application/pdf",
      defaultDateMs: Date.UTC(2026, 11, 5),
      storePdf,
    });
    expect(first.isOk()).toBe(true);
    if (!first.isOk()) return;

    expect(first.value.fileId).toBeTruthy();
    expect(first.value.extractionStatus).toBe("needs_manual_data");
    expect(first.value.totalEur).toBeNull();
    expect(first.value.supplierName).toBeNull();
    expect(storedPdfs.size).toBe(1);

    // Re-uploading the exact same file skips storage and returns existing doc
    const dup = await uploadSupplierInvoiceManual(fakeDb, {
      fileBuffer: pdfBytes,
      fileName: "Orange 1226.pdf",
      mimeType: "application/pdf",
      defaultDateMs: Date.UTC(2026, 11, 5),
      storePdf,
    });
    expect(dup.isOk()).toBe(true);
    expect(storedPdfs.size).toBe(1);
    expect(invoiceDocs).toHaveLength(1);
  });

  it("syncs email attachments to GridFS + raw MongoDB first and returns importedInvoiceIds for Phase 2 AI", async () => {
    const invoiceDocs: Array<Record<string, unknown>> = [];
    const runDocs: Array<Record<string, unknown>> = [];
    const storedPdfs = new Map<string, Buffer>();

    const fakeDb = {
      collection(name: string) {
        if (name === "email_sync_runs") {
          return {
            insertOne: async (doc: Record<string, unknown>) => {
              const _id = new ObjectId();
              runDocs.push({ _id, ...doc });
              return { insertedId: _id };
            },
          };
        }
        if (name === "supplier_invoices") {
          return {
            find: () => ({ toArray: async () => [] }),
            findOne: async (filter: Record<string, unknown>) => {
              if (typeof filter.sha256 === "string") {
                return invoiceDocs.find((d) => d.sha256 === filter.sha256) ?? null;
              }
              return null;
            },
            insertOne: async (doc: Record<string, unknown>) => {
              const _id = new ObjectId();
              invoiceDocs.push({ _id, ...doc });
              return { insertedId: _id };
            },
          };
        }
        throw new Error(`Unexpected collection: ${name}`);
      },
    } as unknown as Db;

    const result = await syncEmailInvoices(
      fakeDb,
      { fromMs: Date.UTC(2026, 9, 1), toMs: Date.UTC(2026, 11, 31), mailboxes: ["facturas"] },
      {
        facturas: { host: "imap.test", port: 993, secure: true, user: "f@test.es", pass: "x" },
        geminiModel: "gemini-3.5-flash-lite",
      },
      {
        imapFetcher: async () => [
          makeEmail({
            uid: 101,
            dateMs: Date.UTC(2026, 10, 10),
            attachments: [
              {
                filename: "factura-nov.pdf",
                contentType: "application/pdf",
                contentDisposition: "attachment",
                size: 1200,
                content: Buffer.from("%PDF-1.4\nnov"),
              },
              {
                filename: "factura-extra.pdf",
                contentType: "application/pdf",
                contentDisposition: "attachment",
                size: 1200,
                content: Buffer.from("%PDF-1.4\nextra"),
              },
            ],
          }),
        ],
        storePdf: async (_db, buf) => {
          const id = new ObjectId();
          storedPdfs.set(id.toHexString(), buf);
          return id;
        },
      },
    );

    expect(result.isOk()).toBe(true);
    if (!result.isOk()) return;

    expect(result.value.totalImported).toBe(2);
    expect(result.value.importedInvoiceIds).toHaveLength(2);
    expect(storedPdfs.size).toBe(2);
    expect(invoiceDocs).toHaveLength(2);
    for (const doc of invoiceDocs) {
      expect(doc.fileId).toBeInstanceOf(ObjectId);
      expect(doc.extractionStatus).toBe("needs_manual_data");
      expect(doc.totalEur).toBeNull();
      expect(doc.supplierName).toBeNull();
    }
  });

  it("persists synced date-range watermarks, skips already-synced quarters on multi-quarter sync, and pre-filters bodyStructure", async () => {
    const uidRanges = mergeUidIntoRanges([[10, 12]], [13, 14, 20, 15, 21]);
    expect(uidRanges).toEqual([
      [10, 15],
      [20, 21],
    ]);
    expect(isUidInRanges(14, uidRanges)).toBe(true);
    expect(isUidInRanges(17, uidRanges)).toBe(false);

    const q4From = Date.UTC(2026, 9, 1);
    const q4To = Date.UTC(2026, 11, 15);
    const yearUnsynced = computeUnsyncedDateRanges(
      [{ fromMs: Date.UTC(2026, 0, 1), toMs: Date.UTC(2026, 11, 15) }],
      [{ fromMs: q4From, toMs: q4To }],
    );
    expect(yearUnsynced).toHaveLength(1);
    expect(yearUnsynced[0]!.fromMs).toBe(Date.UTC(2026, 0, 1));
    expect(yearUnsynced[0]!.toMs).toBe(q4From + 24 * 60 * 60 * 1000);

    expect(
      bodyStructureHasCandidateAttachment({
        type: "multipart/alternative",
        childNodes: [{ type: "text/plain" }, { type: "text/html" }],
      }),
    ).toBe(false);
    expect(
      bodyStructureHasCandidateAttachment({
        type: "multipart/mixed",
        childNodes: [
          { type: "text/plain" },
          { type: "application/pdf", disposition: "attachment" },
        ],
      }),
    ).toBe(true);
    expect(bodyStructureHasCandidateAttachment(undefined)).toBe(true);

    const watermarks = new Map<string, Record<string, unknown>>();
    const fetchedWindows: Array<{ sinceMs: number; beforeMs: number }> = [];

    const fakeDb = {
      collection(name: string) {
        if (name === "email_sync_watermarks") {
          return {
            findOne: async (filter: { mailbox: string }) => watermarks.get(filter.mailbox) ?? null,
            updateOne: async (
              filter: { mailbox: string },
              update: { $set: Record<string, unknown> },
            ) => {
              watermarks.set(filter.mailbox, { ...update.$set });
              return { modifiedCount: 1 };
            },
          };
        }
        if (name === "email_sync_runs") {
          return {
            insertOne: async () => ({ insertedId: new ObjectId() }),
          };
        }
        if (name === "supplier_invoices") {
          return {
            find: () => ({ toArray: async () => [] }),
            findOne: async () => null,
            insertOne: async () => ({ insertedId: new ObjectId() }),
          };
        }
        throw new Error(`Unexpected collection: ${name}`);
      },
    } as unknown as Db;

    const envCfg = {
      facturas: { host: "imap.test", port: 993, secure: true, user: "f@test.es", pass: "x" },
      geminiModel: "gemini-3.5-flash-lite",
    };
    const nowMs = Date.UTC(2026, 11, 20, 12, 0, 0);

    const q4Res = await syncEmailInvoices(
      fakeDb,
      { fromMs: Date.UTC(2026, 9, 1), toMs: Date.UTC(2026, 11, 31), mailboxes: ["facturas"] },
      envCfg,
      {
        nowMs,
        imapFetcher: async (_cfg, w) => {
          fetchedWindows.push({ sinceMs: w.sinceDate.getTime(), beforeMs: w.beforeDate.getTime() });
          return [];
        },
      },
    );
    expect(q4Res.isOk()).toBe(true);
    expect(watermarks.get("facturas")?.syncedRanges).toBeTruthy();

    fetchedWindows.length = 0;
    const yearRes = await syncEmailInvoices(
      fakeDb,
      { fromMs: Date.UTC(2026, 0, 1), toMs: Date.UTC(2026, 11, 31), mailboxes: ["facturas"] },
      envCfg,
      {
        nowMs,
        imapFetcher: async (_cfg, w) => {
          fetchedWindows.push({ sinceMs: w.sinceDate.getTime(), beforeMs: w.beforeDate.getTime() });
          return [];
        },
      },
    );
    expect(yearRes.isOk()).toBe(true);
    expect(fetchedWindows[0]?.sinceMs).toBeLessThan(Date.UTC(2026, 0, 1));
    expect(fetchedWindows[0]?.beforeMs).toBeLessThan(Date.UTC(2026, 9, 1));
  });
});
