import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { createNewsletterCampaignState } from "./newsletters/createNewsletterCampaignState";
import { NewsletterCampaignQueue } from "./newsletters/NewsletterCampaignQueue";
import { NewsletterComposerForm } from "./newsletters/NewsletterComposerForm";
import { NewsletterEmailPreview } from "./newsletters/NewsletterEmailPreview";
import type { NewsletterCenterOption } from "./newsletters/newsletterFormatting";

export interface NewslettersTabProps {
  adminClient: AdminApiClient;
  centers: ReadonlyArray<NewsletterCenterOption>;
  defaultTestEmail?: string;
}

export function NewslettersTab(props: NewslettersTabProps) {
  const { draft, status, loadCampaigns, sendTest, schedule, cancel, dispatchBatch } =
    createNewsletterCampaignState(
      () => props.adminClient,
      () => props.defaultTestEmail,
    );

  return (
    <div class="space-y-6">
      <Show when={status.error()}>
        <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {status.error()}
        </div>
      </Show>
      <Show when={status.feedback()}>
        <div class="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {status.feedback()}
        </div>
      </Show>

      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <NewsletterComposerForm
          subject={draft.subject()}
          onSubjectInput={draft.setSubject}
          sendFromDate={draft.sendFromDate()}
          onSendFromDateInput={draft.setSendFromDate}
          headline={draft.headline()}
          onHeadlineInput={draft.setHeadline}
          body={draft.body()}
          onBodyInput={draft.setBody}
          imageUrl={draft.imageUrl()}
          onImageUrlInput={draft.setImageUrl}
          ctaLabel={draft.ctaLabel()}
          onCtaLabelInput={draft.setCtaLabel}
          ctaUrl={draft.ctaUrl()}
          onCtaUrlInput={draft.setCtaUrl}
          segment={draft.segment()}
          onSelectSegment={draft.setSegment}
          centerIndex={draft.centerIndex()}
          onSelectCenterIndex={draft.setCenterIndex}
          centers={props.centers}
          estimate={status.estimate()}
          loadingEstimate={status.loadingEstimate()}
          testEmail={draft.testEmail()}
          onTestEmailInput={draft.setTestEmail}
          canSubmit={draft.canSubmit()}
          sendingTest={status.sendingTest()}
          scheduling={status.scheduling()}
          onSendTest={() => void sendTest()}
          onSubmit={(e) => void schedule(e)}
        />

        <NewsletterEmailPreview
          subject={draft.subject()}
          headline={draft.headline()}
          imageUrl={draft.imageUrl()}
          bodyParagraphs={draft.bodyParagraphs()}
          ctaLabel={draft.ctaLabel()}
          ctaUrl={draft.ctaUrl()}
        />
      </div>

      <NewsletterCampaignQueue
        campaignsFeed={status.campaignsFeed()}
        loadingCampaigns={status.loadingCampaigns()}
        hasPendingCampaigns={status.hasPendingCampaigns()}
        dispatchingBatch={status.dispatchingBatch()}
        cancellingId={status.cancellingId()}
        onRefresh={() => void loadCampaigns()}
        onDispatchBatch={() => void dispatchBatch()}
        onCancel={(campaign) => void cancel(campaign)}
      />
    </div>
  );
}
