import type { AdminApiClient } from "@in-and-out/api-client";
import {
  CANONICAL_PUBLIC_WEB_ORIGIN,
  type AdminWorktimeWorkerContribution,
} from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { formatIsoToEs } from "./worktimeReport";

const WORKER_APP_URL = `${CANONICAL_PUBLIC_WEB_ORIGIN}/worker/`;

export interface WorktimeReminderModalProps {
  worker: AdminWorktimeWorkerContribution | null;
  fromDate: string;
  toDate: string;
  adminClient: AdminApiClient;
  onClose: () => void;
  onSent: (workerLabel: string, sentTo: string) => void;
}

function buildPendingDatesBlock(pendingDates: readonly string[]): string {
  if (pendingDates.length === 0) return "";
  const formatted = pendingDates.slice(0, 10).map((d) => `• ${formatIsoToEs(d)}`);
  if (pendingDates.length > 10) {
    formatted.push(`• ... y ${pendingDates.length - 10} días más`);
  }
  return `\nDías pendientes:\n${formatted.join("\n")}\n`;
}

function buildDefaultWorktimeReminder(
  worker: AdminWorktimeWorkerContribution,
  fromDate: string,
  toDate: string,
): { subject: string; bodyText: string } {
  const daysLabel =
    worker.pendingDays === 1 ? "1 día pendiente" : `${worker.pendingDays} días pendientes`;
  const rangeLabel = `${formatIsoToEs(fromDate)} – ${formatIsoToEs(toDate)}`;
  const datesBlock = buildPendingDatesBlock(worker.pendingDateList ?? []);

  const subject = `Recordatorio: marcar horas trabajadas pendientes (${daysLabel}) · In&Out Belleza`;
  const bodyText = [
    `Hola ${worker.workerLabel},`,
    "",
    `Te recordamos que todavía tienes ${daysLabel} de marcar/confirmar tus horas trabajadas en el periodo ${rangeLabel}.`,
    datesBlock.trimEnd(),
    "Por favor, entra en la app de empleadas y confirma o registra tus horas lo antes posible para poder cerrar correctamente el registro de jornada:",
    WORKER_APP_URL,
    "",
    "Un saludo,",
    "In&Out Belleza",
  ]
    .filter((part, idx, arr) => !(part === "" && arr[idx - 1] === ""))
    .join("\n");

  return { subject, bodyText };
}

function ReminderModalFields(props: {
  workerHasEmail: boolean;
  error: string | null;
  recipientEmail: string;
  subject: string;
  bodyText: string;
  onEmailChange: (value: string) => void;
  onSubjectChange: (value: string) => void;
  onBodyChange: (value: string) => void;
}) {
  return (
    <div class="space-y-3 overflow-y-auto p-5 text-xs">
      <Show when={props.error}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <div>
        <label for="worktime-reminder-email" class="block text-[11px] font-semibold text-stone-600">
          Email de la empleada
        </label>
        <input
          id="worktime-reminder-email"
          type="email"
          required
          placeholder="empleada@email.com"
          value={props.recipientEmail}
          onInput={(e) => props.onEmailChange(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
        <Show when={!props.workerHasEmail}>
          <p class="mt-1 text-[11px] text-amber-700">
            Esta empleada no tiene email guardado en su ficha; escríbelo arriba para enviar.
          </p>
        </Show>
      </div>

      <div>
        <label
          for="worktime-reminder-subject"
          class="block text-[11px] font-semibold text-stone-600"
        >
          Asunto
        </label>
        <input
          id="worktime-reminder-subject"
          type="text"
          required
          value={props.subject}
          onInput={(e) => props.onSubjectChange(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="worktime-reminder-body" class="block text-[11px] font-semibold text-stone-600">
          Mensaje
        </label>
        <textarea
          id="worktime-reminder-body"
          rows={10}
          required
          value={props.bodyText}
          onInput={(e) => props.onBodyChange(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs leading-relaxed text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>
    </div>
  );
}

export function WorktimeReminderModal(props: WorktimeReminderModalProps) {
  const [recipientEmail, setRecipientEmail] = createSignal("");
  const [subject, setSubject] = createSignal("");
  const [bodyText, setBodyText] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(() => {
    const worker = props.worker;
    if (!worker) return;
    const draft = buildDefaultWorktimeReminder(worker, props.fromDate, props.toDate);
    setRecipientEmail(worker.workerEmail ?? "");
    setSubject(draft.subject);
    setBodyText(draft.bodyText);
    setError(null);
  });

  const handleSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    const worker = props.worker;
    if (!worker || sending()) return;
    const email = recipientEmail().trim();
    if (!email) {
      setError("Introduce el email de la empleada.");
      return;
    }

    setSending(true);
    setError(null);
    try {
      const res = await props.adminClient.hr.sendWorktimeReminder.mutate({
        workerId: worker.workerId,
        recipientEmail: email,
        subject: subject().trim(),
        bodyText: bodyText().trim(),
      });
      props.onSent(worker.workerLabel, res.sentTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el correo recordatorio.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Show when={props.worker}>
      {(worker) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recordatorio de horas pendientes"
          class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !sending()) props.onClose();
          }}
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            class="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div class="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-3.5">
              <div>
                <h3 class="text-sm font-bold text-stone-950">
                  Recordar fichaje a {worker().workerLabel}
                </h3>
                <p class="mt-0.5 text-[11px] text-stone-500">
                  {worker().pendingDays}{" "}
                  {worker().pendingDays === 1 ? "día pendiente" : "días pendientes"} ·{" "}
                  {formatIsoToEs(props.fromDate)} – {formatIsoToEs(props.toDate)}
                </p>
              </div>
              <button
                type="button"
                disabled={sending()}
                onClick={() => props.onClose()}
                class="cursor-pointer rounded-xl border border-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-600 hover:bg-stone-100 disabled:opacity-50"
              >
                Cerrar
              </button>
            </div>

            <ReminderModalFields
              workerHasEmail={Boolean(worker().workerEmail)}
              error={error()}
              recipientEmail={recipientEmail()}
              subject={subject()}
              bodyText={bodyText()}
              onEmailChange={setRecipientEmail}
              onSubjectChange={setSubject}
              onBodyChange={setBodyText}
            />

            <div class="flex items-center justify-end gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3">
              <button
                type="button"
                disabled={sending()}
                onClick={() => props.onClose()}
                class="cursor-pointer rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={sending() || !recipientEmail().trim()}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending() ? "Enviando..." : "Enviar recordatorio"}
              </button>
            </div>
          </form>
        </div>
      )}
    </Show>
  );
}
