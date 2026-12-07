import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";

function createTestServer(
  options: { insertOne?: ReturnType<typeof vi.fn>; sentEmails?: SendEmailPayload[] } = {},
) {
  const sentEmails = options.sentEmails ?? [];
  const insertOne = options.insertOne ?? vi.fn(async () => ({ acknowledged: true }));

  const fakeDb = {
    collection(name: string) {
      if (name === "careerApplications") {
        return { insertOne };
      }
      return {
        find: () => ({ toArray: async () => [] }),
      };
    },
  } as unknown as Db;

  const mailer: AuthMailer = {
    isConfigured: true,
    async sendEmail(payload) {
      sentEmails.push(payload);
    },
  };

  return {
    app: createApp({
      db: fakeDb,
      mailer,
      careersEmail: "rrhh@inandoutbelleza.es",
    }),
    insertOne,
    sentEmails,
  };
}

describe("POST /api/careers/apply", () => {
  it("accepts a valid CV upload above 256 KB, stores record, and emails HR + candidate", async () => {
    const { app, insertOne, sentEmails } = createTestServer();
    // 320 KB valid PDF payload (> 256 KB standard WAF JSON body limit, < 5 MB CV limit)
    const pdfContent = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(320 * 1024, 0x20)]);
    const formData = new FormData();
    formData.append("name", "Laura Gómez");
    formData.append("email", "laura@example.com");
    formData.append("phone", "600 123 456");
    formData.append("role", "Esteticista facial");
    formData.append("centerLabel", "Salitre");
    formData.append("message", "5 años de experiencia con Indiba.");
    formData.append("locale", "es");
    formData.append(
      "cv",
      new File([pdfContent], "CV Laura Gomez.pdf", { type: "application/pdf" }),
    );

    const res = await app.request("http://localhost/api/careers/apply", {
      method: "POST",
      body: formData,
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      submitted: true,
      name: "Laura Gómez",
      fileName: "CV Laura Gomez.pdf",
      fileSize: pdfContent.byteLength,
    });

    expect(insertOne).toHaveBeenCalledTimes(1);
    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[0]?.to).toBe("rrhh@inandoutbelleza.es");
    expect(sentEmails[0]?.attachments?.[0]?.filename).toBe("CV Laura Gomez.pdf");
    expect(sentEmails[1]?.to).toBe("laura@example.com");
    expect(sentEmails[1]?.subject).toMatch(/Hemos recibido tu candidatura/i);
  });

  it("rejects spoofed PDF magic bytes and unsupported file extensions", async () => {
    const { app, sentEmails } = createTestServer();

    const spoofed = new FormData();
    spoofed.append("name", "Laura Gómez");
    spoofed.append("email", "laura@example.com");
    spoofed.append("phone", "600 123 456");
    spoofed.append(
      "cv",
      new File(["<script>alert(1)</script>"], "cv.pdf", { type: "application/pdf" }),
    );

    const resSpoofed = await app.request("http://localhost/api/careers/apply", {
      method: "POST",
      body: spoofed,
    });
    expect(resSpoofed.status).toBe(400);

    const exeForm = new FormData();
    exeForm.append("name", "Laura Gómez");
    exeForm.append("email", "laura@example.com");
    exeForm.append("phone", "600 123 456");
    exeForm.append("cv", new File(["MZ"], "malware.exe", { type: "application/octet-stream" }));

    const resExe = await app.request("http://localhost/api/careers/apply", {
      method: "POST",
      body: exeForm,
    });
    expect(resExe.status).toBe(400);
    expect(sentEmails).toHaveLength(0);
  });
});
