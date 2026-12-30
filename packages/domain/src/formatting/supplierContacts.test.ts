import { describe, expect, it } from "vitest";
import {
  buildMissingInvoiceRequestCopy,
  buildWhatsappSendUrl,
  COMPANY_FISCAL_INFO,
  isOwnCompanyEmail,
  normalizeHttpUrl,
  normalizeSupplierEmail,
  normalizeSupplierPhone,
  normalizeWhatsappNumber,
} from "./supplierContacts.js";
import {
  findDuplicateSupplierClusters,
  normalizePhoneMatchKey,
  normalizeSupplierLegalNameKey,
  stripCardTransactionReference,
} from "./supplierMatching.js";

describe("supplierContacts formatting helpers", () => {
  it("normalizes supplier emails and rejects no-reply and own-domain addresses", () => {
    expect(normalizeSupplierEmail("  Facturacion@NaturaBisse.ES ")).toBe(
      "facturacion@naturabisse.es",
    );
    expect(normalizeSupplierEmail("mailto:admin@dimaco.es")).toBe("admin@dimaco.es");
    expect(normalizeSupplierEmail("no-reply@amazon.es")).toBeNull();
    expect(normalizeSupplierEmail("noreply@vodafone.es")).toBeNull();
    expect(normalizeSupplierEmail("facturas@inandoutbelleza.es")).toBeNull();
    expect(normalizeSupplierEmail("info@inandoutbelleza.com")).toBeNull();
    expect(normalizeSupplierEmail("admin@hidime.com")).toBeNull();
    expect(normalizeSupplierEmail("not-an-email")).toBeNull();
    expect(isOwnCompanyEmail("info@inandoutbelleza.com")).toBe(true);
    expect(isOwnCompanyEmail("facturas@inandoutbelleza.es")).toBe(true);
    expect(isOwnCompanyEmail("admin@hidime.com")).toBe(true);
    expect(isOwnCompanyEmail("edlccantero@gmail.com")).toBe(false);
    expect(isOwnCompanyEmail(null)).toBe(false);
  });

  it("normalizes phone and Spanish WhatsApp numbers and builds wa.me URLs", () => {
    expect(normalizeSupplierPhone("+34 952 12 34 56")).toBe("+34 952 12 34 56");
    expect(normalizeSupplierPhone("123")).toBeNull();
    expect(normalizeWhatsappNumber("612 345 678")).toBe("+34612345678");
    expect(normalizeWhatsappNumber("0034 612345678")).toBe("+34612345678");
    expect(normalizeWhatsappNumber("+39 340 1234567")).toBe("+393401234567");

    const url = buildWhatsappSendUrl("612 345 678", "Hola, necesitamos la factura");
    expect(url).toBe("https://wa.me/34612345678?text=Hola%2C%20necesitamos%20la%20factura");
  });

  it("normalizes http/https URLs and rejects invalid or own-domain URLs", () => {
    expect(normalizeHttpUrl("business.amazon.es/billing")).toBe(
      "https://business.amazon.es/billing",
    );
    expect(normalizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeHttpUrl("https://www.inandoutbelleza.es")).toBeNull();
    expect(normalizeHttpUrl("https://inandoutbelleza.com/contacto")).toBeNull();
  });

  it("builds missing invoice request copy with fiscal info, reply-to, and reminder phrasing", () => {
    const items = [
      {
        date: Date.UTC(2026, 2, 10, 12, 0, 0),
        description: "TRANSFERENCIA NATURA BISSE",
        missingEur: 121,
      },
      {
        date: Date.UTC(2026, 2, 20, 12, 0, 0),
        description: "CARGO NATURA BISSE",
        missingEur: 50.5,
        isPartial: true,
      },
    ];

    const first = buildMissingInvoiceRequestCopy({
      supplierName: "Natura Bissé",
      items,
      replyToEmail: COMPANY_FISCAL_INFO.defaultReplyTo,
    });
    expect(COMPANY_FISCAL_INFO.defaultReplyTo).toBe("info@inandoutbelleza.com");
    expect(first.subject).toContain("Solicitud de 2 facturas pendientes");
    expect(first.bodyText).toContain(COMPANY_FISCAL_INFO.legalName);
    expect(first.bodyText).toContain(COMPANY_FISCAL_INFO.nif);
    expect(first.bodyText).toContain("info@inandoutbelleza.com");
    expect(first.bodyText).toContain("121,00 €");
    expect(first.bodyText).toContain("50,50 € (importe pendiente)");

    const reminder = buildMissingInvoiceRequestCopy({
      supplierName: "Natura Bissé",
      items: [items[0]!],
      replyToEmail: COMPANY_FISCAL_INFO.defaultReplyTo,
      isReminder: true,
    });
    expect(reminder.subject).toContain("Recordatorio: solicitud de factura pendiente");
    expect(reminder.bodyText).toContain("recordatorio");
  });

  it("normalizes legal entity suffixes and phone numbers and detects duplicate supplier clusters safely", () => {
    expect(normalizeSupplierLegalNameKey("BIOLOGIQUE ESPANA, S.L.")).toBe("biologique espana");
    expect(normalizeSupplierLegalNameKey("Biologique Espana SLU")).toBe("biologique espana");
    expect(normalizeSupplierLegalNameKey("BIOLOGIQUE ESPAÑA, S.L.U.")).toBe("biologique espana");
    expect(normalizePhoneMatchKey("+34 612 345 678")).toBe("612345678");
    expect(normalizePhoneMatchKey("0034 911 222 333")).toBe("911222333");
    expect(normalizePhoneMatchKey("12345")).toBeNull();

    const clusters = findDuplicateSupplierClusters([
      {
        id: "1",
        name: "BIOLOGIQUE ESPANA, S.L.",
        nif: "B81234567",
        billingEmail: "administracion@biologiquerecherche.es",
        contactSource: "manual",
      },
      {
        id: "2",
        name: "Biologique Espana SLU",
        nif: null,
        billingEmail: null,
        contactSource: "email_header",
      },
      {
        id: "3",
        name: "Dimaco Estética",
        nif: null,
        phone: "952 000 111",
        contactSource: "invoice_ai",
      },
      {
        id: "4",
        name: "Dimaco Comercial",
        nif: null,
        whatsapp: "+34 952 000 111",
        contactSource: "email_header",
      },
      {
        id: "5",
        name: "Grupo Distinto A",
        nif: "B11111111",
        billingEmail: "shared@holding.es",
      },
      {
        id: "6",
        name: "Grupo Distinto B",
        nif: "B22222222",
        billingEmail: "shared@holding.es",
      },
    ]);

    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.primary.id).toBe("1");
    expect(clusters[0]?.duplicates.map((d) => d.id)).toEqual(["2"]);
    expect(clusters[0]?.reasons).toContain("name");
    expect(clusters[1]?.primary.id).toBe("3");
    expect(clusters[1]?.duplicates.map((d) => d.id)).toEqual(["4"]);
    expect(clusters[1]?.reasons).toContain("phone");
  });

  it("strips card transaction codes and collapses Amazon/brand card variants while preserving PayPal merchants", () => {
    expect(stripCardTransactionReference("AMAZON* 404-2621950-42")).toBe("AMAZON");
    expect(stripCardTransactionReference("AMAZON* 4M3IG7MO5")).toBe("AMAZON");
    expect(stripCardTransactionReference("Amazon Prime*KL86L34I5")).toBe("Amazon Prime");
    expect(stripCardTransactionReference("PAYPAL *ZARA123")).toBe("PAYPAL *ZARA123");

    expect(normalizeSupplierLegalNameKey("AMAZON* 404-2621950-42")).toBe("amazon");
    expect(normalizeSupplierLegalNameKey("AMAZON* 4M3IG7MO5")).toBe("amazon");
    expect(normalizeSupplierLegalNameKey("Amazon Prime*KL86L34I5")).toBe("amazon");
    expect(normalizeSupplierLegalNameKey("AMZN Mktp ES*9G75F9SL5")).toBe("amazon");
    expect(normalizeSupplierLegalNameKey("Amazon EU S.a.r.l.")).toBe("amazon");

    const clusters = findDuplicateSupplierClusters([
      { id: "a1", name: "AMAZON* 404-2621950-42", contactSource: "email_header" },
      { id: "a2", name: "AMAZON* 4M3IG7MO5", contactSource: "email_header" },
      { id: "a3", name: "Amazon Prime*KL86L34I5", contactSource: "email_header" },
      { id: "a4", name: "Amazon EU S.a.r.l.", contactSource: "invoice_ai" },
    ]);

    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.primary.id).toBe("a4");
    expect(clusters[0]?.duplicates.map((d) => d.id).sort()).toEqual(["a1", "a2", "a3"]);
  });
});
