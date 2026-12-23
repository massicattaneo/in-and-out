import type { WorkerApiClient } from "@in-and-out/api-client";
import type { DesktopUser, WorkerHomeOutput, WorkerWorktimeItem } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, Show } from "solid-js";
import { formatSpanishCompactDate, resolveWorkerPhotoUrl } from "../utils/format";
import { ConfirmWorktimeModal, type PendingConfirmAction } from "./home/ConfirmWorktimeModal";
import { HolidayBalanceCard } from "./home/HolidayBalanceCard";
import { HomeStatusBanners } from "./home/HomeStatusBanners";
import { ProfileGreetingCard } from "./home/ProfileGreetingCard";
import { TodayShiftCard } from "./home/TodayShiftCard";
import { WorktimeConfirmationCard } from "./home/WorktimeConfirmationCard";

export interface HomePageProps {
  user: DesktopUser | null;
  workerClient: WorkerApiClient;
  apiBaseUrl: string;
  onPendingCountChange?: (count: number) => void;
}

export function HomePage(props: HomePageProps) {
  const [homeSummary, setHomeSummary] = createSignal<WorkerHomeOutput | null>(null);
  const [pendingWorktimes, setPendingWorktimes] = createSignal<WorkerWorktimeItem[]>([]);
  const [recentWorktimes, setRecentWorktimes] = createSignal<WorkerWorktimeItem[]>([]);
  const [recentLoaded, setRecentLoaded] = createSignal(false);
  const [showRecent, setShowRecent] = createSignal(false);
  const [loadingRecent, setLoadingRecent] = createSignal(false);

  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [feedback, setFeedback] = createSignal<string | null>(null);

  const [confirmAction, setConfirmAction] = createSignal<PendingConfirmAction | null>(null);
  const [submittingConfirm, setSubmittingConfirm] = createSignal(false);
  const [confirmError, setConfirmError] = createSignal<string | null>(null);

  const loadHome = async () => {
    setLoading(true);
    setError(null);
    try {
      const [home, pending] = await Promise.all([
        props.workerClient.home.get.query(),
        props.workerClient.worktime.list.query({ status: "pending" }),
      ]);
      setHomeSummary(home);
      setPendingWorktimes(pending.items);
      props.onPendingCountChange?.(pending.items.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar tus datos.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadHome();
  });

  const toggleRecentHistory = async () => {
    const nextOpen = !showRecent();
    setShowRecent(nextOpen);
    if (!nextOpen || recentLoaded()) return;

    setLoadingRecent(true);
    try {
      const res = await props.workerClient.worktime.list.query({ status: "recent", limit: 20 });
      setRecentWorktimes(res.items);
      setRecentLoaded(true);
    } catch {
      // Keep collapsible usable if fetch fails
    } finally {
      setLoadingRecent(false);
    }
  };

  const handleConfirmWorktime = async () => {
    const action = confirmAction();
    if (!action) return;
    setSubmittingConfirm(true);
    setConfirmError(null);
    try {
      const res = await props.workerClient.worktime.confirm.mutate({
        id: action.item.id,
        status: action.targetStatus,
      });
      const updatedPending = pendingWorktimes().filter((wt) => wt.id !== action.item.id);
      setPendingWorktimes(updatedPending);
      props.onPendingCountChange?.(updatedPending.length);

      if (recentLoaded()) {
        setRecentWorktimes([res.item, ...recentWorktimes()]);
      }
      setConfirmAction(null);
      setFeedback(
        action.targetStatus === "worked"
          ? `Turno del ${formatSpanishCompactDate(action.item.date)} confirmado como trabajado.`
          : `Turno del ${formatSpanishCompactDate(action.item.date)} marcado como no trabajado.`,
      );
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : "No se pudo confirmar el turno.");
    } finally {
      setSubmittingConfirm(false);
    }
  };

  const handleSelectConfirmAction = (action: PendingConfirmAction) => {
    setConfirmError(null);
    setConfirmAction(action);
  };

  const displayName = createMemo(() => {
    const profile = homeSummary()?.profile;
    return profile?.fullName.trim() || profile?.label.trim() || props.user?.name || "Trabajadora";
  });

  const photoUrl = createMemo(() => {
    const photo = homeSummary()?.profile.photo ?? "";
    return resolveWorkerPhotoUrl(props.apiBaseUrl, photo);
  });

  return (
    <section aria-label="Inicio" class="space-y-4">
      <HomeStatusBanners
        error={error()}
        feedback={feedback()}
        onRetry={() => void loadHome()}
        onDismissFeedback={() => setFeedback(null)}
      />

      <Show
        when={!loading()}
        fallback={
          <div class="space-y-4">
            <div class="h-24 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-36 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-36 animate-pulse rounded-3xl bg-white/80" />
          </div>
        }
      >
        <Show when={homeSummary()}>
          {(home) => (
            <>
              <ProfileGreetingCard
                displayName={displayName()}
                photoUrl={photoUrl()}
                shiftDate={home().todayShift.date}
                email={home().profile.email}
              />

              <TodayShiftCard todayShift={home().todayShift} />

              <HolidayBalanceCard summary={home().holidaySummary} />

              <WorktimeConfirmationCard
                pendingWorktimes={pendingWorktimes()}
                recentWorktimes={recentWorktimes()}
                showRecent={showRecent()}
                loadingRecent={loadingRecent()}
                onSelectConfirmAction={handleSelectConfirmAction}
                onToggleRecentHistory={() => void toggleRecentHistory()}
              />
            </>
          )}
        </Show>
      </Show>

      <ConfirmWorktimeModal
        action={confirmAction()}
        submitting={submittingConfirm()}
        error={confirmError()}
        onConfirm={() => void handleConfirmWorktime()}
        onClose={() => setConfirmAction(null)}
      />
    </section>
  );
}
