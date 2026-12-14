import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminNewsletterCampaignItem,
  ListAdminNewsletterCampaignsOutput,
  NewsletterAudienceEstimateOutput,
  NewsletterAudienceSegment,
  NewsletterCampaignStatus,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";

export interface NewslettersTabProps {
  adminClient: AdminApiClient;
  centers: ReadonlyArray<{ id: string; index: number; label: string }>;
}

const SEGMENT_OPTIONS: ReadonlyArray<{
  id: NewsletterAudienceSegment;
  label: string;
  desc: string;
}> = [
  { id: "all", label: "Todas las suscritas", desc: "Clientas y suscriptoras web activas" },
  { id: "center", label: "Por centro", desc: "Clientas habituales de un centro concreto" },
  { id: "vip", label: "Clientas VIP", desc: "5+ visitas o ≥400 € en el último año" },
  { id: "at_risk", label: "En riesgo de fuga", desc: "Habituales sin venir 60–180 días" },
];

const STATUS_META: Record<NewsletterCampaignStatus, { label: string; cls: string }> = {
  scheduled: { label: "Programada", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  sending: { label: "Enviando", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  sent: { label: "Enviada", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  cancelled: { label: "Cancelada", cls: "bg-stone-100 text-stone-600 border-stone-200" },
  failed: { label: "Con errores", cls: "bg-red-50 text-red-700 border-red-200" },
};

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateTime(ts: number | null): string {
  if (!ts) return "—";
  try {
    return new Intl.DateTimeFormat("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString();
  }
}

export function NewslettersTab(props: NewslettersTabProps) {
  const [subject, setSubject] = createSignal("");
  const [headline, setHeadline] = createSignal("");
  const [body, setBody] = createSignal("");
  const [imageUrl, setImageUrl] = createSignal("");
  const [ctaLabel, setCtaLabel] = createSignal("");
  const [ctaUrl, setCtaUrl] = createSignal("");
  const [sendFromDate, setSendFromDate] = createSignal(todayIsoDate());
  const [segment, setSegment] = createSignal<NewsletterAudienceSegment>("all");
  const [centerIndex, setCenterIndex] = createSignal<number>(0);

  const [testEmail, setTestEmail] = createSignal("");
  const [sendingTest, setSendingTest] = createSignal(false);
  const [scheduling, setScheduling] = createSignal(false);
  const [processingNow, setProcessingNow] = createSignal(false);
  const [cancellingId, setCancellingId] = createSignal<string | null>(null);

  const [estimate, setEstimate] = createSignal<NewsletterAudienceEstimateOutput | null>(null);
  const [loadingEstimate, setLoadingEstimate] = createSignal(false);

  const [campaignsData, setCampaignsData] = createSignal<ListAdminNewsletterCampaignsOutput | null>(
    null,
  );
  const [loadingCampaigns, setLoadingCampaigns] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [feedback, setFeedback] = createSignal<string | null>(null);

  const loadCampaigns = async () => {
    setLoadingCampaigns(true);
    try {
      const res = await props.adminClient.newsletters.list.query();
      setCampaignsData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las campañas.");
    } finally {
      setLoadingCampaigns(false);
    }
  };

  const loadEstimate = async (seg: NewsletterAudienceSegment, cIdx: number) => {
    setLoadingEstimate(true);
    try {
      const res = await props.adminClient.newsletters.estimateAudience.query({
        segment: seg,
        ...(seg === "center" ? { centerIndex: cIdx } : {}),
      });
      setEstimate(res);
    } catch {
      setEstimate(null);
    } finally {
      setLoadingEstimate(false);
    }
  };

  onMount(() => {
    void loadCampaigns();
  });

  createEffect(() => {
    const seg = segment();
    const cIdx = centerIndex();
    void loadEstimate(seg, cIdx);
  });

  const bodyParagraphs = createMemo(() =>
    body()
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean),
  );

  const canSubmit = createMemo(
    () =>
      subject().trim().length >= 2 &&
      headline().trim().length >= 2 &&
      body().trim().length >= 5 &&
      /^\d{4}-\d{2}-\d{2}$/.test(sendFromDate()),
  );

  const handleSendTest = async () => {
    if (!canSubmit() || !testEmail().trim()) return;
    setSendingTest(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await props.adminClient.newsletters.sendTest.mutate({
        toEmail: testEmail().trim(),
        subject: subject().trim(),
        headline: headline().trim(),
        body: body().trim(),
        imageUrl: imageUrl().trim(),
        ctaLabel: ctaLabel().trim(),
        ctaUrl: ctaUrl().trim(),
      });
      setFeedback(
        `Email de prueba enviado a ${testEmail().trim()} vía ${res.provider.toUpperCase()}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el email de prueba.");
    } finally {
      setSendingTest(false);
    }
  };

  const handleSchedule = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!canSubmit()) return;
    setScheduling(true);
    setError(null);
    setFeedback(null);
    try {
      const seg = segment();
      const created = await props.adminClient.newsletters.create.mutate({
        subject: subject().trim(),
        headline: headline().trim(),
        body: body().trim(),
        imageUrl: imageUrl().trim(),
        ctaLabel: ctaLabel().trim(),
        ctaUrl: ctaUrl().trim(),
        sendFromDate: sendFromDate(),
        audience: {
          segment: seg,
          ...(seg === "center" ? { centerIndex: centerIndex() } : {}),
        },
      });
      setSubject("");
      setHeadline("");
      setBody("");
      setImageUrl("");
      setCtaLabel("");
      setCtaUrl("");
      setFeedback(
        `Campaña "${created.subject}" programada para ${created.totalRecipients} destinatarias (inicio ${created.sendFromDate} a las 08:00).`,
      );
      await loadCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo programar la campaña.");
    } finally {
      setScheduling(false);
    }
  };

  const handleCancel = async (campaign: AdminNewsletterCampaignItem) => {
    setCancellingId(campaign.id);
    setError(null);
    setFeedback(null);
    try {
      await props.adminClient.newsletters.cancel.mutate({ id: campaign.id });
      setFeedback(`Campaña "${campaign.subject}" cancelada.`);
      await loadCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cancelar la campaña.");
    } finally {
      setCancellingId(null);
    }
  };

  const handleProcessNow = async () => {
    setProcessingNow(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await props.adminClient.newsletters.processNow.mutate();
      setFeedback(
        res.emailsSent === 0 && res.emailsFailed === 0
          ? "No había campañas pendientes para hoy."
          : `Lote procesado vía ${res.provider.toUpperCase()}: ${res.emailsSent} enviadas, ${res.emailsFailed} fallidas.`,
      );
      await loadCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al procesar la cola de envío.");
    } finally {
      setProcessingNow(false);
    }
  };

  const hasPendingCampaigns = createMemo(() =>
    (campaignsData()?.campaigns ?? []).some(
      (c) => c.status === "scheduled" || c.status === "sending",
    ),
  );

  return (
    <div class="space-y-6">
      <Show when={error()}>
        <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error()}
        </div>
      </Show>
      <Show when={feedback()}>
        <div class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback()}
        </div>
      </Show>

      {/* Editor + Live Preview */}
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSchedule(e)}
          class="space-y-4 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-7"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <div>
              <h2 class="text-sm font-semibold text-stone-950">Nueva Campaña de Newsletter</h2>
              <p class="mt-0.5 text-xs text-stone-500">
                La cola se envía automáticamente cada día a las 08:00 en bloques seguros.
              </p>
            </div>
            <Show when={estimate()}>
              {(est) => (
                <span class="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-700">
                  Canal: <strong>{est().provider.toUpperCase()}</strong> · máx. {est().dailyLimit}
                  /día
                </span>
              )}
            </Show>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label for="nl-subject" class="block text-xs font-semibold text-stone-700">
                Asunto del email *
              </label>
              <input
                id="nl-subject"
                type="text"
                required
                value={subject()}
                onInput={(e) => setSubject(e.currentTarget.value)}
                placeholder="Ej. Promoción de Primavera en In&Out Belleza"
                class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
            </div>

            <div>
              <label for="nl-date" class="block text-xs font-semibold text-stone-700">
                Fecha inicio de envío *
              </label>
              <input
                id="nl-date"
                type="date"
                required
                value={sendFromDate()}
                onInput={(e) => setSendFromDate(e.currentTarget.value)}
                class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label for="nl-headline" class="block text-xs font-semibold text-stone-700">
              Titular principal *
            </label>
            <input
              id="nl-headline"
              type="text"
              required
              value={headline()}
              onInput={(e) => setHeadline(e.currentTarget.value)}
              placeholder="Ej. ¡Tu momento de cuidado te espera!"
              class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
            />
          </div>

          <div>
            <label for="nl-body" class="block text-xs font-semibold text-stone-700">
              Contenido del mensaje *
            </label>
            <textarea
              id="nl-body"
              rows={6}
              required
              value={body()}
              onInput={(e) => setBody(e.currentTarget.value)}
              placeholder="Escribe el texto de la newsletter. Usa líneas en blanco para separar párrafos..."
              class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs leading-relaxed text-stone-900 focus:border-[#56ab29] focus:outline-none"
            />
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label for="nl-img" class="block text-xs font-semibold text-stone-700">
                URL de imagen (opcional)
              </label>
              <input
                id="nl-img"
                type="url"
                value={imageUrl()}
                onInput={(e) => setImageUrl(e.currentTarget.value)}
                placeholder="https://..."
                class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
            </div>
            <div>
              <label for="nl-cta-label" class="block text-xs font-semibold text-stone-700">
                Texto botón (opcional)
              </label>
              <input
                id="nl-cta-label"
                type="text"
                value={ctaLabel()}
                onInput={(e) => setCtaLabel(e.currentTarget.value)}
                placeholder="Ej. Reservar cita"
                class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
            </div>
            <div>
              <label for="nl-cta-url" class="block text-xs font-semibold text-stone-700">
                Enlace botón (opcional)
              </label>
              <input
                id="nl-cta-url"
                type="url"
                value={ctaUrl()}
                onInput={(e) => setCtaUrl(e.currentTarget.value)}
                placeholder="https://inandoutbelleza.es/..."
                class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
            </div>
          </div>

          {/* Audience */}
          <div class="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-semibold text-stone-800">Audiencia objetivo</span>
              <span class="text-xs font-medium text-stone-700">
                <Show when={!loadingEstimate()} fallback="Calculando...">
                  <Show when={estimate()}>
                    {(est) => (
                      <>
                        <strong>{est().totalRecipients}</strong> destinatarias
                        <Show when={est().estimatedDays > 0}>
                          {" "}
                          · ~{est().estimatedDays} día{est().estimatedDays === 1 ? "" : "s"} de
                          envío
                        </Show>
                      </>
                    )}
                  </Show>
                </Show>
              </span>
            </div>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <For each={SEGMENT_OPTIONS}>
                {(opt) => (
                  <button
                    type="button"
                    onClick={() => setSegment(opt.id)}
                    class={`cursor-pointer rounded-xl border px-3 py-2 text-left transition ${
                      segment() === opt.id
                        ? "border-[#56ab29] bg-[#f5faf2] text-stone-950"
                        : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    <div class="text-xs font-semibold">{opt.label}</div>
                    <div class="text-[11px] text-stone-500">{opt.desc}</div>
                  </button>
                )}
              </For>
            </div>

            <Show when={segment() === "center" && props.centers.length > 0}>
              <div class="pt-1">
                <select
                  aria-label="Centro de audiencia"
                  value={String(centerIndex())}
                  onChange={(e) => setCenterIndex(Number(e.currentTarget.value))}
                  class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none sm:w-64"
                >
                  <For each={props.centers}>
                    {(c) => <option value={String(c.index)}>{c.label}</option>}
                  </For>
                </select>
              </div>
            </Show>
          </div>

          {/* Test email + Submit */}
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
            <div class="flex flex-wrap items-center gap-2">
              <input
                type="email"
                value={testEmail()}
                onInput={(e) => setTestEmail(e.currentTarget.value)}
                placeholder="tu-email@ejemplo.com"
                class="w-48 rounded-xl border border-stone-300 px-3 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
              <button
                type="button"
                disabled={!canSubmit() || !testEmail().trim() || sendingTest()}
                onClick={() => void handleSendTest()}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sendingTest() ? "Enviando..." : "Enviar prueba"}
              </button>
            </div>

            <button
              type="submit"
              disabled={!canSubmit() || scheduling() || (estimate()?.totalRecipients ?? 0) === 0}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {scheduling() ? "Programando..." : "Programar campaña"}
            </button>
          </div>
        </form>

        {/* Live Preview */}
        <div class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-5">
          <div class="mb-3 flex items-center justify-between border-b border-stone-100 pb-2">
            <h3 class="text-xs font-semibold tracking-wide text-stone-500 uppercase">
              Vista previa del email
            </h3>
            <span class="truncate text-xs text-stone-400">{subject().trim() || "Sin asunto"}</span>
          </div>

          <div class="overflow-hidden rounded-xl border border-stone-200 bg-[#f4f4f2] p-3">
            <div class="overflow-hidden rounded-xl border border-stone-200 bg-white">
              <div class="bg-[#141414] px-5 py-3.5 text-white">
                <div class="text-xs font-bold tracking-wider">IN&amp;OUT BELLEZA</div>
                <div class="text-[10px] text-stone-400">Málaga</div>
              </div>
              <Show when={imageUrl().trim()}>
                <img
                  src={imageUrl().trim()}
                  alt="Vista previa"
                  class="max-h-44 w-full object-cover"
                />
              </Show>
              <div class="space-y-2.5 p-5">
                <h4 class="text-base font-bold text-stone-950">
                  {headline().trim() || "Titular de tu newsletter"}
                </h4>
                <p class="text-xs text-stone-600">Hola María,</p>
                <Show
                  when={bodyParagraphs().length > 0}
                  fallback={
                    <p class="text-xs text-stone-400 italic">
                      El contenido del mensaje aparecerá aquí mientras escribes...
                    </p>
                  }
                >
                  <For each={bodyParagraphs()}>
                    {(p) => (
                      <p class="text-xs leading-relaxed whitespace-pre-line text-stone-700">{p}</p>
                    )}
                  </For>
                </Show>
                <Show when={ctaLabel().trim() && ctaUrl().trim()}>
                  <div class="pt-2">
                    <span class="inline-block rounded-lg bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white">
                      {ctaLabel().trim()}
                    </span>
                  </div>
                </Show>
              </div>
              <div class="border-t border-stone-100 bg-stone-50 px-5 py-3 text-[10px] text-stone-500">
                Recibes este correo porque estás suscrita a In&amp;Out Belleza.{" "}
                <span class="underline">Darse de baja</span>.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Campaign Queue & History */}
      <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h2 class="text-sm font-semibold text-stone-950">Cola e Historial de Campañas</h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Las campañas activas se envían progresivamente cada día a las 08:00 (límite:{" "}
              {campaignsData()?.dailyLimit ?? 285}/día).
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadCampaigns()}
              disabled={loadingCampaigns()}
              class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              Actualizar
            </button>
            <Show when={hasPendingCampaigns()}>
              <button
                type="button"
                disabled={processingNow()}
                onClick={() => void handleProcessNow()}
                class="cursor-pointer rounded-xl border border-[#56ab29]/40 bg-[#f2f9ee] px-3 py-1.5 text-xs font-semibold text-[#2d5717] hover:bg-[#e7f4e0] disabled:opacity-50"
              >
                {processingNow() ? "Enviando lote..." : "Procesar lote de hoy ahora"}
              </button>
            </Show>
          </div>
        </div>

        <Show
          when={!loadingCampaigns() || campaignsData() !== null}
          fallback={<p class="py-6 text-center text-xs text-stone-500">Cargando campañas...</p>}
        >
          <Show
            when={(campaignsData()?.campaigns.length ?? 0) > 0}
            fallback={
              <p class="py-6 text-center text-xs text-stone-500">
                Aún no se ha programado ninguna campaña de newsletter.
              </p>
            }
          >
            <div class="overflow-x-auto">
              <table class="min-w-full divide-y divide-stone-200 text-xs">
                <thead class="bg-stone-50 text-left text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                  <tr>
                    <th class="px-3 py-2.5">Campaña</th>
                    <th class="px-3 py-2.5">Estado</th>
                    <th class="px-3 py-2.5">Progreso</th>
                    <th class="px-3 py-2.5">Inicio / Último lote</th>
                    <th class="px-3 py-2.5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-stone-100">
                  <For each={campaignsData()?.campaigns ?? []}>
                    {(c) => {
                      const pct = () =>
                        c.totalRecipients > 0
                          ? Math.min(100, Math.round((c.sentCount / c.totalRecipients) * 100))
                          : 0;
                      const meta = () => STATUS_META[c.status];
                      return (
                        <tr class="hover:bg-stone-50/60">
                          <td class="px-3 py-3">
                            <div class="font-semibold text-stone-900">{c.subject}</div>
                            <div class="text-[11px] text-stone-500">
                              {c.headline} · por {c.createdBy}
                            </div>
                          </td>
                          <td class="px-3 py-3">
                            <span
                              class={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta().cls}`}
                            >
                              {meta().label}
                            </span>
                            <Show when={c.provider}>
                              <div class="mt-0.5 text-[10px] text-stone-400 uppercase">
                                {c.provider}
                              </div>
                            </Show>
                          </td>
                          <td class="px-3 py-3">
                            <div class="flex items-center gap-2">
                              <div class="h-1.5 w-24 overflow-hidden rounded-full bg-stone-200">
                                <div
                                  class="h-full rounded-full bg-[#56ab29]"
                                  style={{ width: `${pct()}%` }}
                                />
                              </div>
                              <span class="font-medium text-stone-700">
                                {c.sentCount}/{c.totalRecipients}
                              </span>
                            </div>
                            <Show when={c.failedCount > 0}>
                              <div class="mt-0.5 text-[10px] text-red-600">
                                {c.failedCount} fallidas
                              </div>
                            </Show>
                          </td>
                          <td class="px-3 py-3 text-[11px] text-stone-600">
                            <div>Desde: {c.sendFromDate}</div>
                            <div class="text-stone-400">
                              Último lote: {formatDateTime(c.lastBatchAtMs)}
                            </div>
                          </td>
                          <td class="px-3 py-3 text-right">
                            <Show
                              when={c.status === "scheduled" || c.status === "sending"}
                              fallback={<span class="text-stone-400">—</span>}
                            >
                              <button
                                type="button"
                                disabled={cancellingId() === c.id}
                                onClick={() => void handleCancel(c)}
                                class="cursor-pointer rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                {cancellingId() === c.id ? "Cancelando..." : "Cancelar"}
                              </button>
                            </Show>
                          </td>
                        </tr>
                      );
                    }}
                  </For>
                </tbody>
              </table>
            </div>
          </Show>
        </Show>
      </section>
    </div>
  );
}
