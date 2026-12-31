import type { AdminApiClient } from "@in-and-out/api-client";
import {
  CANONICAL_PUBLIC_WEB_ORIGIN,
  type AdminSendWorkerAppGuideOutput,
  type AdminWorkerDetail,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";

export interface WorkerAppGuideModalProps {
  open: boolean;
  workers: readonly AdminWorkerDetail[];
  initialWorkerIds: readonly string[];
  adminClient: AdminApiClient;
  onClose: () => void;
  onSent: (summary: string) => void;
}

const DEFAULT_WORKER_APP_URL = `${CANONICAL_PUBLIC_WEB_ORIGIN}/worker/`;
const DEFAULT_GUIDE_SUBJECT = "Guía de uso · App de Empleadas In&Out Belleza";
const DEFAULT_GUIDE_BODY = [
  "Hola {nombre},",
  "",
  "Te compartimos el enlace y las instrucciones rápidas para usar la App de Empleadas de In&Out Belleza desde tu móvil u ordenador:",
  "",
  "1. Cómo entrar",
  "Abre el enlace de la app (puedes añadirlo a la pantalla de inicio de tu móvil), selecciona tu nombre en la lista y pulsa para recibir un código de 6 dígitos en tu correo electrónico. Introduce ese código y entrarás directamente, sin contraseñas.",
  "",
  "2. Cómo marcar tus horas trabajadas",
  "En la pestaña «Inicio» (barra inferior) verás el bloque «Confirmación horaria» con tus turnos pendientes. En cada turno pulsa «Confirmar» si lo trabajaste (o «No he trabajado» si no acudiste) y confirma el aviso.",
  "",
  "3. Cómo pedir vacaciones",
  "Entra en la pestaña «Vacaciones» en la barra inferior. Verás tu saldo de días disponibles del año y el botón «+ Pedir vacaciones»: elige las fechas de inicio y fin y envía tu solicitud. Recibirás un correo en cuanto sea aprobada o revisada.",
  "",
  "4. Cómo consultar tu agenda",
  "Entra en la pestaña «Agenda» en la barra inferior. Puedes moverte por los días de la semana en la barra superior para consultar tus turnos, el centro asignado y todas tus citas del día.",
  "",
  "Si tienes cualquier duda, puedes responder a este correo.",
  "",
  "Un saludo,",
  "In&Out Belleza",
].join("\n");

function GuideRecipientPicker(props: {
  workers: readonly AdminWorkerDetail[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}) {
  return (
    <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] font-semibold text-stone-700">
          Destinatarias ({props.selectedIds.length} seleccionadas)
        </span>
        <div class="flex items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => props.onSelectAll()}
            class="cursor-pointer font-semibold text-[#36671b] hover:underline"
          >
            Todas con email
          </button>
          <span class="text-stone-300">·</span>
          <button
            type="button"
            onClick={() => props.onClearAll()}
            class="cursor-pointer font-medium text-stone-500 hover:underline"
          >
            Ninguna
          </button>
        </div>
      </div>

      <div class="mt-2 grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        <For each={props.workers}>
          {(worker) => {
            const hasEmail = () => Boolean(worker.email.trim());
            const checked = () => props.selectedIds.includes(worker.id);
            return (
              <label
                class={`flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] ring-1 ring-stone-200/70 ${
                  hasEmail() ? "cursor-pointer hover:bg-stone-50" : "cursor-not-allowed opacity-55"
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!hasEmail()}
                  checked={checked()}
                  onChange={() => props.onToggle(worker.id)}
                  class="h-3.5 w-3.5 rounded border-stone-300 accent-[#56ab29]"
                />
                <div class="min-w-0 flex-1">
                  <div class="truncate font-semibold text-stone-800">{worker.label}</div>
                  <div class="truncate text-[10px] text-stone-500">
                    {worker.email.trim() || "Sin email"}
                  </div>
                </div>
              </label>
            );
          }}
        </For>
      </div>
    </div>
  );
}

function GuideFormInputs(props: {
  appUrl: string;
  subject: string;
  bodyText: string;
  onAppUrlChange: (v: string) => void;
  onSubjectChange: (v: string) => void;
  onBodyChange: (v: string) => void;
}) {
  return (
    <div class="space-y-3">
      <div>
        <label for="worker-guide-url" class="block text-[11px] font-semibold text-stone-600">
          Enlace de la App de Empleadas
        </label>
        <input
          id="worker-guide-url"
          type="url"
          required
          value={props.appUrl}
          onInput={(e) => props.onAppUrlChange(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="worker-guide-subject" class="block text-[11px] font-semibold text-stone-600">
          Asunto
        </label>
        <input
          id="worker-guide-subject"
          type="text"
          required
          value={props.subject}
          onInput={(e) => props.onSubjectChange(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label for="worker-guide-body" class="block text-[11px] font-semibold text-stone-600">
          Instrucciones (usa {"{nombre}"} para personalizar el saludo)
        </label>
        <textarea
          id="worker-guide-body"
          rows={11}
          required
          value={props.bodyText}
          onInput={(e) => props.onBodyChange(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs leading-relaxed text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>
    </div>
  );
}

function GuideModalFeedback(props: {
  error: string | null;
  result: AdminSendWorkerAppGuideOutput | null;
}) {
  return (
    <>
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
      <Show when={props.result}>
        {(res) => (
          <div class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <p class="font-bold">
              Resultado: {res().sentCount} enviadas · {res().failedCount} con error
            </p>
            <ul class="mt-1.5 space-y-1 text-[11px]">
              <For each={res().results.filter((r) => !r.ok)}>
                {(row) => (
                  <li>
                    {row.workerLabel}: {row.error || "Error al enviar"}
                  </li>
                )}
              </For>
            </ul>
          </div>
        )}
      </Show>
    </>
  );
}

export function WorkerAppGuideModal(props: WorkerAppGuideModalProps) {
  const [selectedIds, setSelectedIds] = createSignal<string[]>([]);
  const [appUrl, setAppUrl] = createSignal(DEFAULT_WORKER_APP_URL);
  const [subject, setSubject] = createSignal(DEFAULT_GUIDE_SUBJECT);
  const [bodyText, setBodyText] = createSignal(DEFAULT_GUIDE_BODY);
  const [sending, setSending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [result, setResult] = createSignal<AdminSendWorkerAppGuideOutput | null>(null);

  const activeWorkers = createMemo(() =>
    props.workers.filter((w) => !w.deleted && !w.isWaitingList),
  );
  const eligibleIds = createMemo(() =>
    activeWorkers()
      .filter((w) => Boolean(w.email.trim()))
      .map((w) => w.id),
  );

  createEffect(() => {
    if (!props.open) return;
    const validInitial = props.initialWorkerIds.filter((id) => eligibleIds().includes(id));
    setSelectedIds(validInitial.length > 0 ? validInitial : eligibleIds());
    setAppUrl(DEFAULT_WORKER_APP_URL);
    setSubject(DEFAULT_GUIDE_SUBJECT);
    setBodyText(DEFAULT_GUIDE_BODY);
    setError(null);
    setResult(null);
  });

  const toggleWorker = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

  const handleSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (sending() || selectedIds().length === 0) return;
    setSending(true);
    setError(null);
    setResult(null);
    try {
      const res = await props.adminClient.workers.sendAppGuide.mutate({
        workerIds: selectedIds(),
        appUrl: appUrl().trim(),
        subject: subject().trim(),
        bodyText: bodyText().trim(),
      });
      if (res.failedCount === 0) {
        const label = res.sentCount === 1 ? "1 empleada" : `${res.sentCount} empleadas`;
        props.onSent(`Guía de la App enviada correctamente a ${label}.`);
      } else {
        setResult(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la guía de la app.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Show when={props.open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Enviar guía de la App de Empleadas"
        class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/45 p-4 backdrop-blur-[1px]"
        onClick={(e) => {
          if (e.target === e.currentTarget && !sending()) props.onClose();
        }}
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          class="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
          <div class="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-3.5">
            <div>
              <h3 class="text-sm font-bold text-stone-950">Enviar guía de la App de Empleadas</h3>
              <p class="mt-0.5 text-[11px] text-stone-500">
                Envía el enlace directo y las instrucciones de acceso, fichaje, vacaciones y agenda.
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

          <div class="space-y-3 overflow-y-auto p-5 text-xs">
            <GuideModalFeedback error={error()} result={result()} />

            <GuideRecipientPicker
              workers={activeWorkers()}
              selectedIds={selectedIds()}
              onToggle={toggleWorker}
              onSelectAll={() => setSelectedIds(eligibleIds())}
              onClearAll={() => setSelectedIds([])}
            />

            <GuideFormInputs
              appUrl={appUrl()}
              subject={subject()}
              bodyText={bodyText()}
              onAppUrlChange={setAppUrl}
              onSubjectChange={setSubject}
              onBodyChange={setBodyText}
            />
          </div>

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
              disabled={sending() || selectedIds().length === 0}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending()
                ? "Enviando..."
                : `Enviar guía (${selectedIds().length})`}
            </button>
          </div>
        </form>
      </div>
    </Show>
  );
}
