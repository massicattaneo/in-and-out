import {
  adminSendInvoiceRequestResponseSchema,
  adminSendInvoiceRequestsBatchResponseSchema,
  apiError,
  buildMissingInvoiceRequestCopy,
  CANONICAL_PUBLIC_WEB_ORIGIN,
  COMPANY_FISCAL_INFO,
  normalizeSupplierEmail,
  normalizeWhatsappNumber,
  roundCurrency,
  type AdminSendInvoiceRequestInput,
  type AdminSendInvoiceRequestResponse,
  type AdminSendInvoiceRequestsBatchInput,
  type AdminSendInvoiceRequestsBatchResponse,
  type AdminSupplier,
  type ApiError,
  type InvoiceRequestChannel,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, type ResultAsync } from "neverthrow";
import { escapeClientEmailHtml } from "../../mailer/clientTemplates.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  resolveInvoiceReplyToEmail,
  type InvoiceRequestServices,
} from "./missingInvoiceGroups.js";
import { upsertAdminSupplier } from "./supplierCrud.js";
import { INVOICE_REQUESTS_COLLECTION, normalizeInvoiceRequestDoc } from "./supplierStorage.js";

export function buildInvoiceRequestEmailHtml(bodyText: string, replyToEmail: string): string {
  const paragraphs = bodyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 14px;font-size:14px;color:#222222;line-height:1.6;">${escapeClientEmailHtml(block).replace(/\n/g, "<br />")}</p>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
  <body style="margin:0;padding:24px;background-color:#f4f4f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e5e5;">
      <tr>
        <td style="background:#111111;padding:20px 26px;color:#ffffff;border-bottom:4px solid #56ab29;">
          <div style="font-size:16px;font-weight:700;letter-spacing:0.05em;">IN<span style="color:#56ab29;">&amp;</span>OUT BELLEZA</div>
          <div style="font-size:12px;color:#d3edc4;margin-top:4px;">Administración y Facturación</div>
        </td>
      </tr>
      <tr>
        <td style="padding:26px;">
          ${paragraphs}
          <div style="margin-top:18px;padding:12px 14px;border-radius:10px;background:#f7faf5;border:1px solid #dcecd2;font-size:12px;color:#2d4a1e;">
            Por favor, responde a este correo o envía el PDF a <strong>${escapeClientEmailHtml(replyToEmail)}</strong>.
          </div>
        </td>
      </tr>
      <tr>
        <td style="background:#fafaf9;padding:14px 26px;border-top:1px solid #ecece8;font-size:11px;color:#7d7d7d;line-height:1.5;">
          <strong style="color:#333333;">${COMPANY_FISCAL_INFO.legalName}</strong> · NIF ${COMPANY_FISCAL_INFO.nif} · ${COMPANY_FISCAL_INFO.address}<br />
          <a href="${CANONICAL_PUBLIC_WEB_ORIGIN}" target="_blank" rel="noopener noreferrer" style="color:#36671b;text-decoration:none;">www.inandoutbelleza.es</a>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function validateChannelRecipient(
  channel: InvoiceRequestChannel,
  rawRecipient: string,
): { ok: true; recipient: string } | { ok: false; error: string } {
  if (channel === "email") {
    const email = normalizeSupplierEmail(rawRecipient);
    return email
      ? { ok: true, recipient: email }
      : { ok: false, error: "Introduce un email de proveedor válido (no puede ser no-reply)." };
  }
  if (channel === "whatsapp") {
    const whatsapp = normalizeWhatsappNumber(rawRecipient);
    return whatsapp
      ? { ok: true, recipient: whatsapp }
      : { ok: false, error: "Introduce un número de WhatsApp válido." };
  }
  return { ok: true, recipient: rawRecipient.trim() || "Portapapeles" };
}

function buildBbvaIdsFilter(bbvaEntryIds: readonly string[]): Record<string, unknown> {
  const validObjectIds = bbvaEntryIds.filter(ObjectId.isValid).map((id) => new ObjectId(id));
  return validObjectIds.length > 0
    ? { $or: [{ _id: { $in: validObjectIds } }, { _id: { $in: bbvaEntryIds } }] }
    : { _id: { $in: bbvaEntryIds } };
}

async function computeMissingTotalAndReminderNumber(
  db: Db,
  bbvaEntryIds: readonly string[],
): Promise<{ totalMissingEur: number; reminderNumber: number }> {
  const docs = await db
    .collection<Record<string, unknown>>("bbva")
    .find(buildBbvaIdsFilter(bbvaEntryIds))
    .toArray();
  let totalMissingEur = 0;
  let maxRequestCount = 0;
  for (const doc of docs) {
    if (typeof doc.amount === "number") totalMissingEur += Math.abs(doc.amount);
    const count = typeof doc.invoiceRequestCount === "number" ? doc.invoiceRequestCount : 0;
    if (count > maxRequestCount) maxRequestCount = count;
  }
  return { totalMissingEur: roundCurrency(totalMissingEur), reminderNumber: maxRequestCount + 1 };
}

async function persistSupplierForRequest(
  db: Db,
  input: AdminSendInvoiceRequestInput,
  recipient: string,
  now: number,
): Promise<AdminSupplier> {
  const contactUpdates = input.saveContactToSupplier
    ? {
        ...(input.channel === "email" ? { billingEmail: recipient } : {}),
        ...(input.channel === "whatsapp" ? { whatsapp: recipient } : {}),
      }
    : {};

  const savedRes = await upsertAdminSupplier(
    db,
    {
      id: input.supplierId ?? undefined,
      supplierKey: input.supplierKey,
      name: input.supplierName,
      nif: input.supplierNif ?? undefined,
      ...contactUpdates,
    },
    now,
  );
  if (savedRes.isErr()) throw savedRes.error;
  return savedRes.value;
}

async function executeSingleInvoiceRequest(params: {
  db: Db;
  input: AdminSendInvoiceRequestInput;
  recipient: string;
  services: InvoiceRequestServices;
}): Promise<AdminSendInvoiceRequestResponse> {
  const { db, input, recipient, services } = params;
  const now = services.nowMs ?? Date.now();
  const replyTo = resolveInvoiceReplyToEmail(services.emailInvoices);
  const subject =
    input.subject?.trim() || `Solicitud de factura pendiente — ${COMPANY_FISCAL_INFO.legalName}`;

  if (input.channel === "email" && services.mailer) {
    await services.mailer.sendEmail({
      from: `In&Out Belleza - Facturación <${replyTo}>`,
      to: recipient,
      replyTo,
      subject,
      text: input.bodyText,
      html: buildInvoiceRequestEmailHtml(input.bodyText, replyTo),
    });
  }

  const { totalMissingEur, reminderNumber } = await computeMissingTotalAndReminderNumber(
    db,
    input.bbvaEntryIds,
  );
  const supplier = await persistSupplierForRequest(db, input, recipient, now);

  const requestDoc = {
    _id: new ObjectId(),
    supplierKey: supplier.supplierKey,
    supplierId: supplier.id,
    supplierName: supplier.name,
    channel: input.channel,
    recipient,
    subject: input.channel === "email" ? subject : null,
    bodyText: input.bodyText,
    bbvaEntryIds: input.bbvaEntryIds,
    totalMissingEur,
    reminderNumber,
    sentAt: now,
    sentByEmail: services.sentByEmail ?? null,
  };
  await db.collection(INVOICE_REQUESTS_COLLECTION).insertOne(requestDoc);
  await db.collection("bbva").updateMany(buildBbvaIdsFilter(input.bbvaEntryIds), {
    $inc: { invoiceRequestCount: 1 },
    $set: {
      lastInvoiceRequestedAt: now,
      lastInvoiceRequestedTo: recipient,
      lastInvoiceRequestChannel: input.channel,
    },
  });

  const normalizedReq = normalizeInvoiceRequestDoc(requestDoc as unknown as Record<string, unknown>);
  if (!normalizedReq) throw new Error("Failed to normalize invoice request");
  return adminSendInvoiceRequestResponseSchema.parse({ request: normalizedReq, supplier });
}

export function sendAdminInvoiceRequest(
  db: Db,
  input: AdminSendInvoiceRequestInput,
  services: InvoiceRequestServices = {},
): ResultAsync<AdminSendInvoiceRequestResponse, ApiError> {
  const validated = validateChannelRecipient(input.channel, input.recipient);
  if (!validated.ok) {
    return errAsync(
      apiError({ code: "BAD_REQUEST", service: "adminFinance", message: validated.error }),
    );
  }
  if (input.channel === "email" && !services.mailer) {
    return errAsync(
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        service: "adminFinance",
        message: "El servicio de correo no está disponible.",
      }),
    );
  }

  return fromMongoPromise(
    executeSingleInvoiceRequest({ db, input, recipient: validated.recipient, services }),
    "Failed to send invoice request",
  );
}

async function buildBatchBbvaItems(db: Db, bbvaEntryIds: readonly string[]) {
  const docs = await db
    .collection<Record<string, unknown>>("bbva")
    .find(buildBbvaIdsFilter(bbvaEntryIds))
    .toArray();
  return docs.map((doc) => ({
    date: typeof doc.date === "number" ? doc.date : Date.now(),
    description:
      typeof doc.supplierName === "string" && doc.supplierName.trim()
        ? doc.supplierName.trim()
        : typeof doc.description === "string"
          ? doc.description
          : "Movimiento BBVA",
    missingEur: typeof doc.amount === "number" ? roundCurrency(Math.abs(doc.amount)) : 0,
    isPartial: false,
  }));
}

export function sendAdminInvoiceRequestsBatch(
  db: Db,
  input: AdminSendInvoiceRequestsBatchInput,
  services: InvoiceRequestServices = {},
): ResultAsync<AdminSendInvoiceRequestsBatchResponse, ApiError> {
  const replyToEmail = resolveInvoiceReplyToEmail(services.emailInvoices);

  return fromMongoPromise(
    (async () => {
      const results: AdminSendInvoiceRequestsBatchResponse["results"] = [];
      let sentCount = 0;
      let failedCount = 0;

      for (const item of input.items) {
        const bbvaItems = await buildBatchBbvaItems(db, item.bbvaEntryIds);
        const copy = buildMissingInvoiceRequestCopy({
          supplierName: item.supplierName,
          items: bbvaItems,
          replyToEmail,
          isReminder: item.isReminder,
        });
        const res = await sendAdminInvoiceRequest(
          db,
          {
            supplierKey: item.supplierKey,
            supplierId: item.supplierId,
            supplierName: item.supplierName,
            supplierNif: item.supplierNif,
            channel: "email",
            recipient: item.recipientEmail,
            subject: copy.subject,
            bodyText: copy.bodyText,
            bbvaEntryIds: item.bbvaEntryIds,
            saveContactToSupplier: true,
          },
          services,
        );

        const ok = res.isOk();
        if (ok) sentCount += 1;
        else failedCount += 1;
        results.push({
          supplierKey: item.supplierKey,
          supplierName: item.supplierName,
          recipientEmail: item.recipientEmail,
          ok,
          error: res.isErr() ? res.error.message : null,
        });
      }

      return adminSendInvoiceRequestsBatchResponseSchema.parse({ sentCount, failedCount, results });
    })(),
    "Failed to execute batch invoice requests",
  );
}
