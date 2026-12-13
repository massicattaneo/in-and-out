import { describe, expect, it, vi } from "vitest";
import {
  buildBookingReminderEmailMessage,
  buildOtpEmailMessage,
  buildResetPasswordEmailMessage,
  createAuthMailer,
} from "./mailer.js";

describe("auth mailer", () => {
  it("falls back to dev logger when SMTP host is unconfigured", async () => {
    const onDevLog = vi.fn();
    const mailer = createAuthMailer({ onDevLog });

    expect(mailer.isConfigured).toBe(false);
    const message = buildOtpEmailMessage({
      email: "clienta@example.com",
      otp: "123456",
      type: "sign-in",
    });

    await mailer.sendEmail(message);
    expect(onDevLog).toHaveBeenCalledTimes(1);
    expect(onDevLog.mock.calls[0]?.[0].to).toBe("clienta@example.com");
    expect(onDevLog.mock.calls[0]?.[0].text).toContain("123456");
    expect(onDevLog.mock.calls[0]?.[0].html).toContain("123456");
  });

  it("escapes HTML in reset password emails", () => {
    const payload = buildResetPasswordEmailMessage({
      email: "clienta@example.com",
      name: "<Lucia>",
      url: "https://inandoutbelleza.es/reset?token=abc&lang=es",
    });

    expect(payload.html).toContain("&lt;Lucia&gt;");
    expect(payload.html).toContain("https://inandoutbelleza.es/reset?token=abc&amp;lang=es");
  });

  it("builds a booking reminder email with escaped HTML, plain text, manage link, and ICS", () => {
    const startMs = Date.UTC(2026, 4, 15, 8, 30); // 10:30 Europe/Madrid (CEST)
    const endMs = Date.UTC(2026, 4, 15, 9, 30); // 11:30 Europe/Madrid (CEST)
    const payload = buildBookingReminderEmailMessage({
      bookingId: "bk-42",
      email: "ana@example.com",
      clientName: "<Ana>",
      summary: "Higiene Facial & Masaje",
      centerLabel: "Centro Málaga",
      centerAddress: "Calle Larios 10",
      centerPhone: "952 000 111",
      startMs,
      endMs,
      timeLabel: "10:30",
      endTimeLabel: "11:30",
      webOrigin: "https://inandoutbelleza.es/",
    });

    expect(payload.to).toBe("ana@example.com");
    expect(payload.subject).toContain("10:30");
    expect(payload.html).toContain("&lt;Ana&gt;");
    expect(payload.html).toContain("Higiene Facial &amp; Masaje");
    expect(payload.html).toContain("952 000 111");
    expect(payload.html).toContain("https://inandoutbelleza.es/es/mi-cuenta");
    expect(payload.text).toContain("10:30 - 11:30");
    expect(payload.text).toContain("https://inandoutbelleza.es/es/mi-cuenta");
    expect(payload.attachments).toHaveLength(1);
    expect(payload.attachments?.[0]?.filename).toBe("Cita.ics");
    expect(String(payload.attachments?.[0]?.content)).toContain("UID:bk-42");
  });
});
