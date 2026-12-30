import { describe, expect, it } from "vitest";
import { renderClientCommunicationTemplate, sanitizeCustomEmailHtml } from "./clientTemplates.js";

describe("sanitizeCustomEmailHtml", () => {
  it("strips dangerous tags, event handlers, and javascript: links while keeping safe formatting", () => {
    const dirty = [
      `<p onclick="alert(1)">Hola <strong>Lucía</strong></p>`,
      `<script>alert("xss")</script>`,
      `<iframe src="https://evil.test"></iframe>`,
      `<a href="javascript:alert(1)">Bad link</a>`,
      `<a href="https://www.inandoutbelleza.es/es">Good link</a>`,
    ].join("");

    const clean = sanitizeCustomEmailHtml(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("alert(");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<p>Hola <strong>Lucía</strong></p>");
    expect(clean).toContain('href="https://www.inandoutbelleza.es/es"');
  });

  it("escapes HTML entities and preserves line breaks for plain text messages", () => {
    const clean = sanitizeCustomEmailHtml("Hola Lucía & Ana,\nNos vemos mañana <3");
    expect(clean).toContain("Hola Lucía &amp; Ana,<br />Nos vemos mañana &lt;3");
  });
});

describe("renderClientCommunicationTemplate", () => {
  it("renders googleReview template with center Google placeId review URL", () => {
    const res = renderClientCommunicationTemplate({
      action: "googleReview",
      clientName: "Lucía",
      centerLabel: "Salitre",
      centerPlaceId: "ChIJ12345",
    });

    expect(res.subject).toContain("Salitre");
    expect(res.html).toContain("https://search.google.com/local/writereview?placeid=ChIJ12345");
    expect(res.html).toContain("Hola Lucía,");
    expect(res.text).toContain("ChIJ12345");
  });

  it("renders privacyEmail template with GDPR info and company details", () => {
    const res = renderClientCommunicationTemplate({
      action: "privacyEmail",
      clientName: "Lucía",
      clientEmail: "lucia@example.com",
    });

    expect(res.subject).toContain("privacidad");
    expect(res.html).toContain("HIDIME BELLEZA S.L.");
    expect(res.html).toContain("https://www.inandoutbelleza.es/es/privacidad");
    expect(res.html).toContain("lucia@example.com");
    expect(res.text).toContain("RGPD");
    expect(res.text).toContain("https://www.inandoutbelleza.es/es/privacidad");
  });

  it("renders atRiskEmail re-engagement template with greeting and booking CTA", () => {
    const res = renderClientCommunicationTemplate({
      action: "atRiskEmail",
      clientName: "Lucía",
    });

    expect(res.subject).toContain("echamos de menos");
    expect(res.html).toContain("Hola Lucía,");
    expect(res.html).toContain("https://www.inandoutbelleza.es/es/reservar");
    expect(res.text).toContain("https://www.inandoutbelleza.es/es/reservar");
  });

  it("renders customEmail template with sanitized body inside branded layout", () => {
    const res = renderClientCommunicationTemplate({
      action: "customEmail",
      clientName: "Lucía",
      subject: "Recordatorio especial",
      html: `<p>Te esperamos</p><script>bad()</script>`,
    });

    expect(res.subject).toBe("Recordatorio especial");
    expect(res.html).toContain("Te esperamos");
    expect(res.html).not.toContain("<script");
    expect(res.html).toContain("HIDIME BELLEZA S.L.");
    expect(res.text).toBe("Te esperamos");
  });

  it("renders dayBill template with bill number and PDF download button", () => {
    const res = renderClientCommunicationTemplate({
      action: "dayBill",
      clientName: "Lucía",
      billNumber: "14000123",
      dateStr: "2026-12-10",
      totalAmountEur: 121,
      url: "https://api.inandoutbelleza.es/api/pdf/bill/cli-1/2026-12-10?token=abc&download=1",
    });

    expect(res.subject).toContain("14000123");
    expect(res.html).toContain("10/12/2026");
    expect(res.html).toContain("121,00 €");
    expect(res.html).toContain("Descargar factura (PDF)");
  });
});
