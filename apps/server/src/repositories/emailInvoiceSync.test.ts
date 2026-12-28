import { describe, expect, it } from "vitest";
import {
  buildInvoiceDedupeKeys,
  classifyEmailAttachment,
  computeQuarterKeyFromMs,
  computeSuggestedBbvaMatches,
  convertImageBufferToA4Pdf,
  isSignatureOrNoiseImage,
  scoreEmailForInvoice,
  type NormalizedEmailAttachment,
  type ParsedSyncEmail,
} from "./emailInvoiceSync.js";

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
});
