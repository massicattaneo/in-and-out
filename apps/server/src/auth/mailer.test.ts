import { describe, expect, it, vi } from "vitest";
import {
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
});
