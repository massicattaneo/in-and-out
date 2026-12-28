import type { NewsletterAudienceSegment, NewsletterCampaignStatus } from "@in-and-out/domain";

export interface NewsletterCenterOption {
  id: string;
  index: number;
  label: string;
}

export interface NewsletterSegmentOption {
  id: NewsletterAudienceSegment;
  label: string;
  desc: string;
}

export interface NewsletterDraftFields {
  subject: string;
  headline: string;
  body: string;
  sendFromDate: string;
}

export const NEWSLETTER_SEGMENT_OPTIONS: ReadonlyArray<NewsletterSegmentOption> = [
  { id: "all", label: "Todas las suscritas", desc: "Clientas y suscriptoras web activas" },
  { id: "center", label: "Por centro", desc: "Clientas habituales de un centro concreto" },
  { id: "vip", label: "Clientas VIP", desc: "≥1.000 € o 12+ visitas con ≥600 € en el último año" },
  { id: "at_risk", label: "En riesgo de fuga", desc: "Habituales sin venir 60–180 días" },
];

export const NEWSLETTER_STATUS_META: Record<
  NewsletterCampaignStatus,
  { label: string; cls: string }
> = {
  scheduled: { label: "Programada", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  sending: { label: "Enviando", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  sent: { label: "Enviada", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  cancelled: { label: "Cancelada", cls: "bg-stone-100 text-stone-600 border-stone-200" },
  failed: { label: "Con errores", cls: "bg-red-50 text-red-700 border-red-200" },
};

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatNewsletterDateTime(ts: number | null): string {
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

export function extractBodyParagraphs(body: string): string[] {
  return body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function isValidNewsletterDraft(draft: NewsletterDraftFields): boolean {
  return (
    draft.subject.trim().length >= 2 &&
    draft.headline.trim().length >= 2 &&
    draft.body.trim().length >= 5 &&
    /^\d{4}-\d{2}-\d{2}$/.test(draft.sendFromDate)
  );
}

export function computeCampaignProgressPct(sentCount: number, totalRecipients: number): number {
  if (totalRecipients <= 0) return 0;
  return Math.min(100, Math.round((sentCount / totalRecipients) * 100));
}

export function toNewsletterErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}
