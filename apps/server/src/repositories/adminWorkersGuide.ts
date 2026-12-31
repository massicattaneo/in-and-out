import {
  adminSendWorkerAppGuideOutputSchema,
  apiError,
  CANONICAL_PUBLIC_WEB_ORIGIN,
  COMPANY_FISCAL_INFO,
  workerDocSchema,
  type AdminSendWorkerAppGuideInput,
  type AdminSendWorkerAppGuideOutput,
  type ApiError,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { buildWorkerAppGuideEmailMessage, type AuthMailer } from "../auth/mailer.js";

async function sendGuideToSingleWorker(params: {
  workerDoc: Record<string, unknown> | undefined;
  workerId: string;
  input: AdminSendWorkerAppGuideInput;
  appUrl: string;
  replyTo: string;
  mailer: AuthMailer;
}): Promise<AdminSendWorkerAppGuideOutput["results"][number]> {
  const parsed = params.workerDoc ? workerDocSchema.safeParse(params.workerDoc) : null;
  if (!parsed?.success) {
    return {
      workerId: params.workerId,
      workerLabel: params.workerId,
      email: null,
      ok: false,
      error: "Empleado no encontrado.",
    };
  }
  const email = parsed.data.email?.trim() || null;
  if (!email) {
    return {
      workerId: parsed.data.id,
      workerLabel: parsed.data.label,
      email: null,
      ok: false,
      error: "Sin email configurado.",
    };
  }
  try {
    await params.mailer.sendEmail(
      buildWorkerAppGuideEmailMessage({
        email,
        workerName: parsed.data.label,
        subject: params.input.subject,
        bodyText: params.input.bodyText,
        appUrl: params.appUrl,
        replyTo: params.replyTo,
      }),
    );
    return {
      workerId: parsed.data.id,
      workerLabel: parsed.data.label,
      email,
      ok: true,
      error: null,
    };
  } catch (err) {
    return {
      workerId: parsed.data.id,
      workerLabel: parsed.data.label,
      email,
      ok: false,
      error: err instanceof Error ? err.message : "Error al enviar correo.",
    };
  }
}

export function sendWorkerAppGuideEmails(
  db: Db,
  input: AdminSendWorkerAppGuideInput,
  services: { mailer?: AuthMailer; replyTo?: string },
): ResultAsync<AdminSendWorkerAppGuideOutput, ApiError> {
  if (!services.mailer) {
    return errAsync(
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        service: "admin-workers",
        message: "El servicio de correo no está disponible.",
      }),
    );
  }
  const mailer = services.mailer;
  const appUrl = input.appUrl?.trim() || `${CANONICAL_PUBLIC_WEB_ORIGIN}/worker/`;
  const replyTo = services.replyTo?.trim() || COMPANY_FISCAL_INFO.defaultReplyTo;
  const uniqueIds = Array.from(new Set(input.workerIds));

  return ResultAsync.fromPromise(
    (async () => {
      const rawWorkers = await db
        .collection<Record<string, unknown>>("workers")
        .find({ id: { $in: uniqueIds } })
        .toArray();
      const byId = new Map(rawWorkers.map((doc) => [String(doc.id ?? ""), doc]));
      const results: AdminSendWorkerAppGuideOutput["results"] = [];
      let sentCount = 0;
      let failedCount = 0;
      for (const workerId of uniqueIds) {
        const res = await sendGuideToSingleWorker({
          workerDoc: byId.get(workerId),
          workerId,
          input,
          appUrl,
          replyTo,
          mailer,
        });
        if (res.ok) sentCount += 1;
        else failedCount += 1;
        results.push(res);
      }
      return adminSendWorkerAppGuideOutputSchema.parse({ sentCount, failedCount, results });
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        service: "admin-workers",
        message: "No se pudieron enviar las instrucciones de la app.",
        originalError: error,
      }),
  );
}
