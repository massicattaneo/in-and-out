import type { Db } from "mongodb";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { requestDesktopOtp, verifyDesktopOtp } from "../repositories/desktopAuth.js";

function createInMemoryDocsDb() {
  const collections = new Map<string, Record<string, unknown>[]>();
  collections.set("workers", [
    {
      _id: "worker-1",
      id: "1",
      index: 1,
      label: "Elena",
      fullName: "Ruiz García Elena",
      email: "elena@inandoutbelleza.es",
      photo: "",
      breakTimeDuration: 0.5,
      isWaitingList: false,
      treatments: [],
      deleted: false,
    },
    {
      _id: "worker-2",
      id: "2",
      index: 2,
      label: "Laura",
      fullName: "Gómez López Laura",
      email: "",
      photo: "",
      breakTimeDuration: 0.5,
      isWaitingList: false,
      treatments: [],
      deleted: false,
    },
  ]);

  const getDocs = (name: string) => {
    const existing = collections.get(name);
    if (existing) return existing;
    const created: Record<string, unknown>[] = [];
    collections.set(name, created);
    return created;
  };

  const db = {
    collection(name: string) {
      return {
        find() {
          const docs = getDocs(name);
          return {
            sort() {
              return this;
            },
            toArray: async () => docs,
          };
        },
        async findOne(filter: Record<string, unknown> = {}) {
          return (
            getDocs(name).find((doc) =>
              Object.entries(filter).every(([k, v]) => {
                if (v && typeof v === "object" && "$gt" in v) {
                  return Number(doc[k]) > Number((v as { $gt: unknown }).$gt);
                }
                return String(doc[k]) === String(v);
              }),
            ) ?? null
          );
        },
        async insertOne(doc: Record<string, unknown>) {
          getDocs(name).push({ ...doc });
          return { acknowledged: true, insertedId: doc._id ?? "mock-id" };
        },
        async updateOne(
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown> },
          options?: { upsert?: boolean },
        ) {
          let doc = getDocs(name).find((item) =>
            Object.entries(filter).every(([k, v]) => String(item[k]) === String(v)),
          );
          if (!doc) {
            if (!options?.upsert) return { matchedCount: 0, modifiedCount: 0 };
            doc = { ...filter };
            getDocs(name).push(doc);
          }
          if (update.$set) Object.assign(doc, update.$set);
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async deleteOne(filter: Record<string, unknown> = {}) {
          const docs = getDocs(name);
          const idx = docs.findIndex((doc) =>
            Object.entries(filter).every(([k, v]) => String(doc[k]) === String(v)),
          );
          if (idx === -1) return { deletedCount: 0 };
          docs.splice(idx, 1);
          return { deletedCount: 1 };
        },
      };
    },
  } as unknown as Db;

  return { db };
}

async function createSamplePdf(pagesText: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of pagesText) {
    const page = doc.addPage([595, 842]);
    page.drawText(text, { x: 50, y: 750, size: 14, font });
  }
  return doc.save();
}

describe("adminWorkerDocuments routes (/api/admin/worker-documents/*)", () => {
  it("extracts text, matches workers (accent/order insensitive), reports unmatched pages, and sends split PDFs", async () => {
    const { db } = createInMemoryDocsDb();
    const secret = "test-admin-docs-secret-32-chars!!";
    const tokenService = createDesktopSessionTokenService(secret);
    let sentCode = "";
    const otpMailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        const match = payload.text.match(/\b(\d{6})\b/);
        if (match?.[1]) sentCode = match[1];
      }),
    };
    const reqOtp = await requestDesktopOtp(db, "maxi", {
      mailer: otpMailer,
      isProduction: false,
      otpSecret: secret,
    });
    expect(reqOtp.isOk()).toBe(true);
    const verified = await verifyDesktopOtp(
      db,
      { userId: "maxi", code: sentCode },
      { tokenService, otpSecret: secret },
    );
    expect(verified.isOk()).toBe(true);
    const token = verified.isOk() ? verified.value.token : "";

    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        sentEmails.push(payload);
      }),
    };

    const app = createApp({ db, mailer, authSecret: secret, desktopSessionTokens: tokenService });

    const pdfBytes = await createSamplePdf([
      "NOMINA DICIEMBRE 2026 - Trabajadora: Elena Ruiz Garcia",
      "NOMINA DICIEMBRE 2026 - Trabajadora: Laura Gomez Lopez",
      "RESUMEN GENERAL DE EMPRESA - SIN EMPLEADA",
    ]);

    // 1. Unauthorized preview -> 401
    const unauth = await app.request("http://localhost:4000/api/admin/worker-documents/preview", {
      method: "POST",
    });
    expect(unauth.status).toBe(401);

    // 2. Preview multi-page PDF
    const previewForm = new FormData();
    previewForm.append(
      "files",
      new File([new Uint8Array(pdfBytes)], "nominas-dic.pdf", { type: "application/pdf" }),
    );
    const previewRes = await app.request(
      "http://localhost:4000/api/admin/worker-documents/preview",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: previewForm,
      },
    );
    expect(previewRes.status).toBe(200);
    const previewBody = (await previewRes.json()) as {
      totalFiles: number;
      totalPages: number;
      matches: Array<{
        workerIndex: number;
        workerLabel: string;
        email: string | null;
        selected: boolean;
        pages: Array<{ fileIndex: number; pageNumber: number }>;
      }>;
      unmatchedPages: Array<{ pageNumber: number }>;
    };

    expect(previewBody.totalFiles).toBe(1);
    expect(previewBody.totalPages).toBe(3);
    expect(previewBody.matches).toHaveLength(2);

    const elenaMatch = previewBody.matches.find((m) => m.workerIndex === 1)!;
    expect(elenaMatch.email).toBe("elena@inandoutbelleza.es");
    expect(elenaMatch.selected).toBe(true);
    expect(elenaMatch.pages[0]?.pageNumber).toBe(1);

    const lauraMatch = previewBody.matches.find((m) => m.workerIndex === 2)!;
    expect(lauraMatch.email).toBeNull();
    expect(lauraMatch.selected).toBe(false);
    expect(lauraMatch.pages[0]?.pageNumber).toBe(2);

    expect(previewBody.unmatchedPages).toHaveLength(1);
    expect(previewBody.unmatchedPages[0]?.pageNumber).toBe(3);

    // 3. Send split PDF to Elena (and attempt Laura with missing email to verify failed report)
    const sendForm = new FormData();
    sendForm.append("subject", "Nómina Diciembre 2026");
    sendForm.append(
      "assignments",
      JSON.stringify([
        { workerIndex: 1, pages: [{ fileIndex: 0, pageNumber: 1 }] },
        { workerIndex: 2, pages: [{ fileIndex: 0, pageNumber: 2 }] },
      ]),
    );
    sendForm.append(
      "files",
      new File([new Uint8Array(pdfBytes)], "nominas-dic.pdf", { type: "application/pdf" }),
    );

    const sendRes = await app.request("http://localhost:4000/api/admin/worker-documents/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: sendForm,
    });
    expect(sendRes.status).toBe(200);
    const sendBody = (await sendRes.json()) as {
      sent: Array<{ workerIndex: number; email: string; pageCount: number }>;
      failed: Array<{ workerIndex: number; reason: string }>;
    };

    expect(sendBody.sent).toHaveLength(1);
    expect(sendBody.sent[0]).toMatchObject({
      workerIndex: 1,
      email: "elena@inandoutbelleza.es",
      pageCount: 1,
    });
    expect(sendBody.failed).toHaveLength(1);
    expect(sendBody.failed[0]?.workerIndex).toBe(2);

    expect(sentEmails).toHaveLength(1);
    const attachment = sentEmails[0]?.attachments?.[0];
    expect(attachment?.contentType).toBe("application/pdf");
    const attachedPdf = await PDFDocument.load(attachment!.content as Buffer);
    expect(attachedPdf.getPageCount()).toBe(1);
  });
});
