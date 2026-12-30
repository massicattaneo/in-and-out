import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminNewsletterCampaignItem,
  ListAdminNewsletterCampaignsOutput,
  NewsletterAudienceEstimateOutput,
  NewsletterAudienceSegment,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, onMount } from "solid-js";
import {
  extractBodyParagraphs,
  isValidNewsletterDraft,
  todayIsoDate,
  toNewsletterErrorMessage,
} from "./newsletterFormatting";

function createNewsletterContentSignals() {
  const [subject, setSubject] = createSignal("");
  const [headline, setHeadline] = createSignal("");
  const [body, setBody] = createSignal("");
  const [imageUrl, setImageUrl] = createSignal("");
  const [ctaLabel, setCtaLabel] = createSignal("");
  const [ctaUrl, setCtaUrl] = createSignal("");

  const readTrimmedContent = () => ({
    subject: subject().trim(),
    headline: headline().trim(),
    body: body().trim(),
    imageUrl: imageUrl().trim(),
    ctaLabel: ctaLabel().trim(),
    ctaUrl: ctaUrl().trim(),
  });

  const clearContentFields = () => {
    setSubject("");
    setHeadline("");
    setBody("");
    setImageUrl("");
    setCtaLabel("");
    setCtaUrl("");
  };

  return {
    subject,
    setSubject,
    headline,
    setHeadline,
    body,
    setBody,
    imageUrl,
    setImageUrl,
    ctaLabel,
    setCtaLabel,
    ctaUrl,
    setCtaUrl,
    readTrimmedContent,
    clearContentFields,
  };
}

function createNewsletterDraftState(initialTestEmail = "") {
  const content = createNewsletterContentSignals();
  const [sendFromDate, setSendFromDate] = createSignal(todayIsoDate());
  const [segment, setSegment] = createSignal<NewsletterAudienceSegment>("all");
  const [centerIndex, setCenterIndex] = createSignal<number>(0);
  const [testEmail, setTestEmail] = createSignal(initialTestEmail);

  const bodyParagraphs = createMemo(() => extractBodyParagraphs(content.body()));
  const canSubmit = createMemo(() =>
    isValidNewsletterDraft({
      subject: content.subject(),
      headline: content.headline(),
      body: content.body(),
      sendFromDate: sendFromDate(),
    }),
  );

  return {
    ...content,
    sendFromDate,
    setSendFromDate,
    segment,
    setSegment,
    centerIndex,
    setCenterIndex,
    testEmail,
    setTestEmail,
    bodyParagraphs,
    canSubmit,
  };
}

function createNewsletterStatusState() {
  const [sendingTest, setSendingTest] = createSignal(false);
  const [scheduling, setScheduling] = createSignal(false);
  const [dispatchingBatch, setDispatchingBatch] = createSignal(false);
  const [cancellingId, setCancellingId] = createSignal<string | null>(null);
  const [estimate, setEstimate] = createSignal<NewsletterAudienceEstimateOutput | null>(null);
  const [loadingEstimate, setLoadingEstimate] = createSignal(false);
  const [campaignsFeed, setCampaignsFeed] = createSignal<ListAdminNewsletterCampaignsOutput | null>(
    null,
  );
  const [loadingCampaigns, setLoadingCampaigns] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [feedback, setFeedback] = createSignal<string | null>(null);

  const hasPendingCampaigns = createMemo(() =>
    (campaignsFeed()?.campaigns ?? []).some(
      (c) => c.status === "scheduled" || c.status === "sending",
    ),
  );

  const clearNotices = () => {
    setError(null);
    setFeedback(null);
  };

  return {
    sendingTest,
    setSendingTest,
    scheduling,
    setScheduling,
    dispatchingBatch,
    setDispatchingBatch,
    cancellingId,
    setCancellingId,
    estimate,
    setEstimate,
    loadingEstimate,
    setLoadingEstimate,
    campaignsFeed,
    setCampaignsFeed,
    loadingCampaigns,
    setLoadingCampaigns,
    error,
    setError,
    feedback,
    setFeedback,
    hasPendingCampaigns,
    clearNotices,
  };
}

interface NewsletterActionContext {
  getAdminClient: () => AdminApiClient;
  draft: ReturnType<typeof createNewsletterDraftState>;
  status: ReturnType<typeof createNewsletterStatusState>;
}

function buildAudienceInput(segment: NewsletterAudienceSegment, centerIndex: number) {
  return {
    segment,
    ...(segment === "center" ? { centerIndex } : {}),
  };
}

async function fetchCampaigns(ctx: NewsletterActionContext): Promise<void> {
  ctx.status.setLoadingCampaigns(true);
  try {
    const res = await ctx.getAdminClient().newsletters.list.query();
    ctx.status.setCampaignsFeed(res);
  } catch (err) {
    ctx.status.setError(toNewsletterErrorMessage(err, "No se pudieron cargar las campañas."));
  } finally {
    ctx.status.setLoadingCampaigns(false);
  }
}

async function fetchAudienceEstimate(
  ctx: NewsletterActionContext,
  seg: NewsletterAudienceSegment,
  cIdx: number,
): Promise<void> {
  ctx.status.setLoadingEstimate(true);
  try {
    const res = await ctx
      .getAdminClient()
      .newsletters.estimateAudience.query(buildAudienceInput(seg, cIdx));
    ctx.status.setEstimate(res);
  } catch {
    ctx.status.setEstimate(null);
  } finally {
    ctx.status.setLoadingEstimate(false);
  }
}

async function sendTestNewsletter(ctx: NewsletterActionContext): Promise<void> {
  const recipient = ctx.draft.testEmail().trim();
  if (!ctx.draft.canSubmit() || !recipient) return;
  ctx.status.setSendingTest(true);
  ctx.status.clearNotices();
  try {
    const res = await ctx.getAdminClient().newsletters.sendTest.mutate({
      toEmail: recipient,
      ...ctx.draft.readTrimmedContent(),
    });
    ctx.status.setFeedback(
      `Email de prueba enviado a ${recipient} vía ${res.provider.toUpperCase()}.`,
    );
  } catch (err) {
    ctx.status.setError(toNewsletterErrorMessage(err, "No se pudo enviar el email de prueba."));
  } finally {
    ctx.status.setSendingTest(false);
  }
}

async function scheduleNewsletter(ctx: NewsletterActionContext, e: SubmitEvent): Promise<void> {
  e.preventDefault();
  if (!ctx.draft.canSubmit()) return;
  ctx.status.setScheduling(true);
  ctx.status.clearNotices();
  try {
    const created = await ctx.getAdminClient().newsletters.create.mutate({
      ...ctx.draft.readTrimmedContent(),
      sendFromDate: ctx.draft.sendFromDate(),
      audience: buildAudienceInput(ctx.draft.segment(), ctx.draft.centerIndex()),
    });
    ctx.draft.clearContentFields();
    ctx.status.setFeedback(
      `Campaña "${created.subject}" programada para ${created.totalRecipients} destinatarias (inicio ${created.sendFromDate} a las 08:00).`,
    );
    await fetchCampaigns(ctx);
  } catch (err) {
    ctx.status.setError(toNewsletterErrorMessage(err, "No se pudo programar la campaña."));
  } finally {
    ctx.status.setScheduling(false);
  }
}

async function cancelNewsletter(
  ctx: NewsletterActionContext,
  campaign: AdminNewsletterCampaignItem,
): Promise<void> {
  ctx.status.setCancellingId(campaign.id);
  ctx.status.clearNotices();
  try {
    await ctx.getAdminClient().newsletters.cancel.mutate({ id: campaign.id });
    ctx.status.setFeedback(`Campaña "${campaign.subject}" cancelada.`);
    await fetchCampaigns(ctx);
  } catch (err) {
    ctx.status.setError(toNewsletterErrorMessage(err, "No se pudo cancelar la campaña."));
  } finally {
    ctx.status.setCancellingId(null);
  }
}

async function dispatchBatchNow(ctx: NewsletterActionContext): Promise<void> {
  ctx.status.setDispatchingBatch(true);
  ctx.status.clearNotices();
  try {
    const res = await ctx.getAdminClient().newsletters.processNow.mutate();
    ctx.status.setFeedback(
      res.emailsSent === 0 && res.emailsFailed === 0
        ? "No había campañas pendientes para hoy."
        : `Lote procesado vía ${res.provider.toUpperCase()}: ${res.emailsSent} enviadas, ${res.emailsFailed} fallidas.`,
    );
    await fetchCampaigns(ctx);
  } catch (err) {
    ctx.status.setError(toNewsletterErrorMessage(err, "Error al procesar la cola de envío."));
  } finally {
    ctx.status.setDispatchingBatch(false);
  }
}

export function createNewsletterCampaignState(
  getAdminClient: () => AdminApiClient,
  getDefaultTestEmail?: () => string | undefined,
) {
  const initialEmail = getDefaultTestEmail?.()?.trim() ?? "";
  const draft = createNewsletterDraftState(initialEmail);
  const status = createNewsletterStatusState();
  const ctx: NewsletterActionContext = { getAdminClient, draft, status };
  let testEmailPrefilled = Boolean(initialEmail);

  onMount(() => {
    void fetchCampaigns(ctx);
  });

  createEffect(() => {
    if (testEmailPrefilled) return;
    const candidate = getDefaultTestEmail?.()?.trim();
    if (!candidate) return;
    testEmailPrefilled = true;
    if (!draft.testEmail().trim()) {
      draft.setTestEmail(candidate);
    }
  });

  createEffect(() => {
    const seg = draft.segment();
    const cIdx = draft.centerIndex();
    void fetchAudienceEstimate(ctx, seg, cIdx);
  });

  return {
    draft,
    status,
    loadCampaigns: () => fetchCampaigns(ctx),
    sendTest: () => sendTestNewsletter(ctx),
    schedule: (e: SubmitEvent) => scheduleNewsletter(ctx, e),
    cancel: (campaign: AdminNewsletterCampaignItem) => cancelNewsletter(ctx, campaign),
    dispatchBatch: () => dispatchBatchNow(ctx),
  };
}
