import type { DesktopApiClient } from "@in-and-out/api-client";
import { DESKTOP_REACTIVATE_EXPIRED_CODE, type DesktopPendingOnlineGift } from "@in-and-out/domain";
import { useNavigate, useParams } from "@solidjs/router";
import { createMemo, createSignal, onMount } from "solid-js";
import { ConfirmActionDialog, PromptCodeDialog } from "./ClientActionDialogs";
import { ConvertGiftToClientModal } from "./ConvertGiftToClientModal";
import { OnlineGiftDetailPane } from "./onlineGifts/OnlineGiftDetailPane";
import { OnlineGiftListPane } from "./onlineGifts/OnlineGiftListPane";
import { matchesGiftSearch, normalizeGiftSearch } from "./onlineGifts/onlineGiftFormatters";

export interface OnlineGiftsPageProps {
  desktopClient: DesktopApiClient;
  apiBaseUrl: string;
}

/** Pending online gifts page (`/regalos` and `/regalos/:giftId`). */
export function OnlineGiftsPage(props: OnlineGiftsPageProps) {
  const params = useParams<{ giftId?: string }>();
  const navigate = useNavigate();

  const [gifts, setGifts] = createSignal<DesktopPendingOnlineGift[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [searchQuery, setSearchQuery] = createSignal("");

  const [reopenedGiftIds, setReopenedGiftIds] = createSignal<Set<string>>(new Set());
  const [reactivateGiftId, setReactivateGiftId] = createSignal<string | null>(null);
  const [reactivateError, setReactivateError] = createSignal<string | null>(null);

  const [confirmUseGift, setConfirmUseGift] = createSignal<DesktopPendingOnlineGift | null>(null);
  const [markingUsed, setMarkingUsed] = createSignal(false);
  const [markUsedError, setMarkUsedError] = createSignal<string | null>(null);

  const [convertModalGift, setConvertModalGift] = createSignal<DesktopPendingOnlineGift | null>(
    null,
  );

  const loadGifts = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await props.desktopClient.orders.pendingGifts.query();
      setGifts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los regalos online.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadGifts();
  });

  const filteredGifts = createMemo(() => {
    const q = normalizeGiftSearch(searchQuery());
    const list = gifts();
    if (!q) return list;
    return list.filter((gift) => matchesGiftSearch(gift, q));
  });

  const selectedGift = createMemo(() => {
    const id = params.giftId;
    if (!id) return null;
    return gifts().find((g) => g.giftId === id) ?? null;
  });

  const selectedGiftLockedExpired = createMemo(() => {
    const current = selectedGift();
    return current !== null && current.expired && !reopenedGiftIds().has(current.giftId);
  });

  const handleConfirmMarkUsed = async () => {
    const target = confirmUseGift();
    if (!target) return;
    setMarkingUsed(true);
    setMarkUsedError(null);
    try {
      await props.desktopClient.orders.markGiftUsed.mutate({
        orderId: target.orderId,
        giftId: target.giftId,
      });
      setConfirmUseGift(null);
      navigate("/regalos");
      await loadGifts();
    } catch (err) {
      setMarkUsedError(
        err instanceof Error ? err.message : "No se pudo marcar el regalo como usado.",
      );
    } finally {
      setMarkingUsed(false);
    }
  };

  const handleReactivateCodeSubmit = (code: string) => {
    const targetId = reactivateGiftId();
    if (!targetId) return;
    if (code === DESKTOP_REACTIVATE_EXPIRED_CODE) {
      const next = new Set(reopenedGiftIds());
      next.add(targetId);
      setReopenedGiftIds(next);
      setReactivateGiftId(null);
      setReactivateError(null);
    } else {
      setReactivateError("Código incorrecto.");
    }
  };

  return (
    <section
      aria-label="Regalos online"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3.5 lg:flex-row"
    >
      <OnlineGiftListPane
        totalCount={gifts().length}
        filteredGifts={filteredGifts()}
        selectedGiftId={params.giftId}
        loading={loading()}
        error={error()}
        searchQuery={searchQuery()}
        onSearchQueryChange={setSearchQuery}
        onRefresh={() => void loadGifts()}
        onSelectGift={(giftId) => navigate(`/regalos/${encodeURIComponent(giftId)}`)}
      />

      <OnlineGiftDetailPane
        gift={selectedGift()}
        apiBaseUrl={props.apiBaseUrl}
        lockedExpired={selectedGiftLockedExpired()}
        onMarkUsed={(gift) => {
          setMarkUsedError(null);
          setConfirmUseGift(gift);
        }}
        onConvertToBonus={setConvertModalGift}
        onRequestReactivate={(giftId) => {
          setReactivateError(null);
          setReactivateGiftId(giftId);
        }}
      />

      <ConfirmActionDialog
        open={confirmUseGift() !== null}
        title="¿Estás seguro?"
        message="¿Has usado todos los tratamientos de este regalo?"
        confirmLabel="Sí, marcar como usado"
        busy={markingUsed()}
        error={markUsedError()}
        onClose={() => {
          if (!markingUsed()) {
            setConfirmUseGift(null);
            setMarkUsedError(null);
          }
        }}
        onConfirm={() => void handleConfirmMarkUsed()}
      />

      <PromptCodeDialog
        open={reactivateGiftId() !== null}
        title="Reactivar regalo online caducado"
        message="Este regalo ha superado el plazo de caducidad. Introduce el código de autorización para reactivarlo."
        error={reactivateError()}
        onClose={() => {
          setReactivateGiftId(null);
          setReactivateError(null);
        }}
        onSubmit={handleReactivateCodeSubmit}
      />

      <ConvertGiftToClientModal
        open={convertModalGift() !== null}
        gift={convertModalGift()}
        desktopClient={props.desktopClient}
        onClose={() => setConvertModalGift(null)}
        onConverted={(targetClientId) => {
          setConvertModalGift(null);
          navigate(`/clientes/${encodeURIComponent(targetClientId)}`);
        }}
      />
    </section>
  );
}
