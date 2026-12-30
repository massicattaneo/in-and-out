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
});
