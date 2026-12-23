import {
  apiError,
  desktopSendClientBillEmailResponseSchema,
  stripTrailingSlashes,
  type ApiError,
  type DesktopSendClientBillEmailInput,
  type DesktopSendClientBillEmailResponse,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Document, type WithId } from "mongodb";
import { err, ok, type Result, type ResultAsync } from "neverthrow";
import { buildDayBillEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import type { BillTokenService } from "../../pdf/billToken.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asIdString,
  buildMongoIdFilter,
  buildSignedBillPdfDownloadPath,
} from "./billNormalization.js";
import { fetchDesktopClientBillPdfData, type ClientBillPdfData } from "./billPersistence.js";

export interface SendDesktopClientBillEmailOptions {
  billTokens: BillTokenService;
  mailer?: AuthMailer;
  apiOrigin?: string;
  webOrigin?: string;
  nowMs?: number;
}

interface ValidatedBillEmailTarget {
  clientDoc: WithId<Document>;
  clientEmail: string;
  clientName: string;
  billDocument: ClientBillPdfData;
}

interface RecordBillEmailCommunicationParams {
  db: Db;
  clientDoc: WithId<Document>;
  cleanClientId: string;
  clientEmail: string;
  clientName: string;
  subject: string;
  pdfUrl: string;
  billNumber: string;
  dateStr: string;
  nowMs?: number;
}

function validateBillEmailTarget(
  clientDoc: WithId<Document> | null,
  billDocument: ClientBillPdfData | null,
): Result<ValidatedBillEmailTarget, ApiError> {
  if (!clientDoc) {
    return err(
      apiError({ code: "NOT_FOUND", message: "Cliente no encontrado", service: "desktop-bills" }),
    );
  }

  const clientEmail =
    typeof clientDoc.email === "string" ? clientDoc.email.trim().toLowerCase() : "";
  if (!clientEmail || !clientEmail.includes("@")) {
    return err(
      apiError({
        code: "BAD_REQUEST",
        message: "El cliente no tiene un correo electrónico válido",
        service: "desktop-bills",
      }),
    );
  }

  if (!billDocument) {
    return err(
      apiError({
        code: "BAD_REQUEST",
        message: "Guarda primero los datos de facturación antes de enviar la factura",
        service: "desktop-bills",
      }),
    );
  }

  const clientName =
    typeof clientDoc.name === "string" && clientDoc.name.trim()
      ? clientDoc.name.trim()
      : billDocument.billInfo.name;

  return ok({ clientDoc, clientEmail, clientName, billDocument });
}

function recordDayBillCommunication(
  params: RecordBillEmailCommunicationParams,
): ResultAsync<DesktopSendClientBillEmailResponse, ApiError> {
  const communicationId = new ObjectId();
  const doc = {
    _id: communicationId,
    type: "email" as const,
    action: "dayBill" as const,
    data: {
      email: params.clientEmail,
      name: params.clientName,
      subject: params.subject,
      url: params.pdfUrl,
      billNumber: params.billNumber,
      dateStr: params.dateStr,
    },
    clientId: asIdString(params.clientDoc._id) || params.cleanClientId,
    date: params.nowMs ?? Date.now(),
    sent: true,
  };

  return fromMongoPromise(
    params.db.collection("communications").insertOne(doc),
    "Failed to record invoice email communication",
  ).map(() =>
    desktopSendClientBillEmailResponseSchema.parse({
      sent: true,
      email: params.clientEmail,
      billNumber: params.billNumber,
      pdfUrl: params.pdfUrl,
      communicationId: communicationId.toHexString(),
    }),
  );
}

function dispatchDayBillEmail(params: {
  db: Db;
  cleanClientId: string;
  dateStr: string;
  target: ValidatedBillEmailTarget;
  options: SendDesktopClientBillEmailOptions;
}): ResultAsync<DesktopSendClientBillEmailResponse, ApiError> {
  const { db, cleanClientId, dateStr, target, options } = params;
  const token = options.billTokens.signToken(cleanClientId, dateStr);
  const origin = stripTrailingSlashes(
    options.apiOrigin ?? options.webOrigin ?? "http://localhost:4000",
  );
  const pdfUrl = `${origin}${buildSignedBillPdfDownloadPath(cleanClientId, dateStr, token)}`;

  const emailPayload = buildDayBillEmailMessage({
    email: target.clientEmail,
    name: target.clientName,
    billNumber: target.billDocument.billNumber,
    dateStr,
    totalAmountEur: target.billDocument.totalAmountEur,
    pdfUrl,
  });

  const sendPromise = options.mailer ? options.mailer.sendEmail(emailPayload) : Promise.resolve();

  return fromMongoPromise(sendPromise, "Failed to send invoice email").andThen(() =>
    recordDayBillCommunication({
      db,
      clientDoc: target.clientDoc,
      cleanClientId,
      clientEmail: target.clientEmail,
      clientName: target.clientName,
      subject: emailPayload.subject,
      pdfUrl,
      billNumber: target.billDocument.billNumber,
      dateStr,
      nowMs: options.nowMs,
    }),
  );
}

/** Sends the `dayBill` invoice download link to the client's email and logs a `communications` entry. */
export function sendDesktopClientBillEmail(
  db: Db,
  input: DesktopSendClientBillEmailInput,
  options: SendDesktopClientBillEmailOptions,
): ResultAsync<DesktopSendClientBillEmailResponse, ApiError> {
  const cleanClientId = input.clientId.trim();

  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(cleanClientId), {
        projection: { _id: 1, name: 1, surname: 1, email: 1 },
      }),
      fetchDesktopClientBillPdfData(db, cleanClientId, input.dateStr),
    ]),
    "Failed to prepare client invoice email",
  )
    .andThen(([clientDoc, billDocument]) => validateBillEmailTarget(clientDoc, billDocument))
    .andThen((target) =>
      dispatchDayBillEmail({
        db,
        cleanClientId,
        dateStr: input.dateStr,
        target,
        options,
      }),
    );
}
