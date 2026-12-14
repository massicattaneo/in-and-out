import { describe, expect, it } from "vitest";
import { createGiftPdfBuffer } from "./createGiftPdf.js";

describe("createGiftPdfBuffer", () => {
  it("generates a multi-page PDF buffer with cover, credit, and treatment pages", async () => {
    const buffer = await createGiftPdfBuffer({
      giftId: "preview",
      name: "Lucía Fernández",
      credit: 80,
      locale: "es",
      siteOrigin: "http://localhost:3000",
      message: "Disfruta de tu momento de belleza en Málaga.",
      items: [
        {
          id: "TRT-101",
          quantity: 2,
          title: "Ritual Facial Indiba",
          type: "Radiofrecuencia Indiba",
          description: "Tratamiento reafirmante y regenerativo con radiofrecuencia proiónica.",
          averageDuration: 60,
          bookingUrl:
            "http://localhost:3000/es/tratamientos/radiofrecuencia-indiba/ritual-facial-indiba?booking=true",
        },
      ],
    });

    expect(buffer.byteLength).toBeGreaterThan(2000);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const pageMatches = buffer.toString("latin1").match(/\/Type \/Page\b/g);
    expect(pageMatches?.length).toBe(3);
  });

  it("generates a single-page cover PDF in English when only cover data is present", async () => {
    const buffer = await createGiftPdfBuffer({
      giftId: "order-42-0",
      name: "Sarah Connor",
      credit: 0,
      locale: "en",
      siteOrigin: "http://localhost:3000",
      items: [],
    });

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const pageMatches = buffer.toString("latin1").match(/\/Type \/Page\b/g);
    expect(pageMatches?.length).toBe(1);
  });
});
