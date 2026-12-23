import {
  apiError,
  requestCustomerOrderInvoiceResponseSchema,
  type ApiError,
  type AuthSessionUser,
  type RequestCustomerOrderInvoiceInput,
  type RequestCustomerOrderInvoiceResponse,
} from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { AuthMailer } from "../../auth/mailer.js";
import type { BillTokenService } from "../../pdf/billToken.js";
import { saveDesktopClientBill, sendDesktopClientBillEmail } from "../desktopBills.js";
import {
  buildMongoIdFilter,
  buildOrderClientMatch,
  formatMadridDateStr,
} from "./customerIdentifiers.js";

interface CustomerOrderInvoiceOptions {
  billTokens: BillTokenService;
  mailer?: AuthMailer;
  apiOrigin?: string;
  webOrigin?: string;
}

function customerInvoiceError(
  code: ApiError["code"],
  message: string,
  originalError?: unknown,
): ApiError {
  return apiError({
    code,
    message,
    service: "customer-invoice",
    ...(originalError !== undefined ? { originalError } : {}),
  });
}

function resolveInvoiceableOrderDate(orderDoc: Document | null): ResultAsync<string, ApiError> {
  if (!orderDoc) {
    return errAsync(customerInvoiceError("NOT_FOUND", "Pedido no encontrado."));
  }
  if (!orderDoc.payed) {
    return errAsync(
      customerInvoiceError("BAD_REQUEST", "Solo se puede emitir factura para pedidos pagados."),
    );
  }

  const timestamp = typeof orderDoc.timestamp === "number" ? orderDoc.timestamp : 0;
  const dateStr = formatMadridDateStr(timestamp);
  if (!dateStr) {
    return errAsync(
      customerInvoiceError("BAD_REQUEST", "No se pudo determinar la fecha del pedido."),
    );
  }

  return okAsync(dateStr);
}

function saveAndEmailOrderInvoice(
  db: Db,
  params: {
    clientId: string;
    dateStr: string;
    billInfo: RequestCustomerOrderInvoiceInput["billInfo"];
    options: CustomerOrderInvoiceOptions;
  },
): ResultAsync<RequestCustomerOrderInvoiceResponse, ApiError> {
  return saveDesktopClientBill(
    db,
    {
      clientId: params.clientId,
      dateStr: params.dateStr,
      billInfo: params.billInfo,
    },
    { billTokens: params.options.billTokens },
  ).andThen((saved) =>
    sendDesktopClientBillEmail(
      db,
      { clientId: params.clientId, dateStr: params.dateStr },
      {
        billTokens: params.options.billTokens,
        mailer: params.options.mailer,
        apiOrigin: params.options.apiOrigin,
        webOrigin: params.options.webOrigin,
      },
    ).map((sent) =>
      requestCustomerOrderInvoiceResponseSchema.parse({
        billNumber: sent.billNumber,
        dateStr: params.dateStr,
        email: sent.email,
        pdfUrl: sent.pdfUrl,
        downloadPath: saved.downloadPath,
        sent: true,
      }),
    ),
  );
}

/**
 * Generates (or updates) the official day invoice for an authenticated customer's paid order
 * and sends the signed PDF download link to the customer's email.
 */
export function requestCustomerOrderInvoice(
  db: Db,
  customer: AuthSessionUser,
  input: RequestCustomerOrderInvoiceInput,
  options: CustomerOrderInvoiceOptions,
): ResultAsync<RequestCustomerOrderInvoiceResponse, ApiError> {
  if (!customer.emailVerified || !customer.legacyUserId) {
    return errAsync(
      customerInvoiceError(
        "FORBIDDEN",
        "Tu cuenta debe estar verificada y vinculada para solicitar una factura.",
      ),
    );
  }

  const clientId = customer.legacyUserId;
  const orderFilter = buildOrderClientMatch(customer);
  if (!orderFilter) {
    return errAsync(
      customerInvoiceError("FORBIDDEN", "No se pudo verificar la titularidad del pedido."),
    );
  }

  return ResultAsync.fromPromise(
    db.collection("orders").findOne({
      $and: [buildMongoIdFilter(input.orderId), orderFilter],
    }),
    (error) =>
      customerInvoiceError(
        "INTERNAL_SERVER_ERROR",
        "Failed to load order for invoice request",
        error,
      ),
  )
    .andThen(resolveInvoiceableOrderDate)
    .andThen((dateStr) =>
      saveAndEmailOrderInvoice(db, {
        clientId,
        dateStr,
        billInfo: input.billInfo,
        options,
      }),
    );
}
