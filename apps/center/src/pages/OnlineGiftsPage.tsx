import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  DESKTOP_REACTIVATE_EXPIRED_CODE,
  stripTrailingSlashes,
  type DesktopPendingOnlineGift,
} from "@in-and-out/domain";
import { A, useNavigate, useParams } from "@solidjs/router";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { ConfirmActionDialog, PromptCodeDialog } from "./ClientActionDialogs";
import { ConvertGiftToClientModal } from "./ConvertGiftToClientModal";
import { formatCurrencyEur, formatLongSpanishDate, getMadridDateTimeParts } from "./cashDateUtils";

export interface OnlineGiftsPageProps {
  desktopClient: DesktopApiClient;
  apiBaseUrl: string;
}

function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatBuyerName(gift: DesktopPendingOnlineGift): string {
  if (!gift.buyer) return "Cliente desconocido";
  const full = `${gift.buyer.name} ${gift.buyer.surname}`.trim();
  return full || gift.buyer.email || "Cliente sin nombre";
}

function formatGiftDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "";
  return formatLongSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

function buildGiftPdfUrl(
  apiBaseUrl: string,
  gift: DesktopPendingOnlineGift,
  download: boolean,
): string {
  const params = new URLSearchParams();
  params.set("name", gift.recipientName);
  if (gift.creditAmountEur > 0) {
    params.set("credit", String(gift.creditAmountEur));
  }
  for (const id of gift.cartIds) {
    params.append("cart", id);
  }
  if (download) {
    params.set("download", "1");
  }
  const base = stripTrailingSlashes(apiBaseUrl);
  return `${base}/api/gift-pdf/${encodeURIComponent(gift.giftId)}?${params.toString()}`;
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

  let searchInputRef: HTMLInputElement | undefined;

  onMount(() => {
    void loadGifts();
    queueMicrotask(() => searchInputRef?.focus());
  });

  const filteredGifts = createMemo(() => {
    const q = normalizeSearch(searchQuery());
    const list = gifts();
    if (!q) return list;
    return list.filter((gift) => {
      const haystack = normalizeSearch(
        [
          gift.recipientName,
          gift.giftId,
          gift.buyer?.name ?? "",
          gift.buyer?.surname ?? "",
          gift.buyer?.email ?? "",
          ...gift.items.map((item) => `${item.type} ${item.title}`),
        ].join(" "),
      );
      return haystack.includes(q);
    });
  });

  const selectedGift = createMemo(() => {
    const id = params.giftId;
    if (!id) return null;
    return gifts().find((g) => g.giftId === id) ?? null;
  });

  const isLockedExpired = (gift: DesktopPendingOnlineGift) =>
    gift.expired && !reopenedGiftIds().has(gift.giftId);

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
      {/* Left column: Search + pending gifts list */}
      <div class="flex min-h-0 flex-col gap-2.5 lg:w-[400px] lg:shrink-0">
        <div class="flex flex-col gap-2 rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h1 class="text-sm font-semibold tracking-tight text-stone-900">Regalos online</h1>
              <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-xs font-semibold text-[#36671b]">
                {gifts().length}
              </span>
            </div>
            <button
              type="button"
              disabled={loading()}
              onClick={() => void loadGifts()}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading() ? "Cargando..." : "Actualizar"}
            </button>
          </div>

          <div class="relative">
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
            >
              <path
                fill-rule="evenodd"
                d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
                clip-rule="evenodd"
              />
            </svg>
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Buscar entre los regalos"
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
              placeholder="Buscar entre los regalos..."
              class="w-full rounded-lg border border-stone-300 bg-stone-50/70 py-1.5 pr-3 pl-8 text-xs text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
          </div>
        </div>

        <Show when={error()}>
          {(err) => (
            <div
              role="alert"
              class="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => void loadGifts()}
                class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <div class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-2 shadow-xs">
          <Show
            when={!loading()}
            fallback={<p class="p-4 text-center text-xs text-stone-500">Cargando regalos...</p>}
          >
            <Show
              when={filteredGifts().length > 0}
              fallback={
                <p class="p-6 text-center text-xs text-stone-500">
                  {gifts().length === 0
                    ? "Ningún regalo online pendiente."
                    : "No hay regalos que coincidan con la búsqueda."}
                </p>
              }
            >
              <div class="space-y-1.5">
                <For each={filteredGifts()}>
                  {(gift) => {
                    const isSelected = () => params.giftId === gift.giftId;
                    return (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => navigate(`/regalos/${encodeURIComponent(gift.giftId)}`)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            navigate(`/regalos/${encodeURIComponent(gift.giftId)}`);
                          }
                        }}
                        class={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#111111] text-white shadow-xs"
                            : "border-stone-200/70 bg-stone-50/50 text-stone-900 hover:border-stone-300 hover:bg-stone-100/70"
                        }`}
                      >
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0 text-xs">
                            <p class={isSelected() ? "text-stone-300" : "text-stone-500"}>
                              <span class="font-semibold uppercase">Comprado:</span>{" "}
                              {formatGiftDate(gift.timestamp)}
                            </p>
                            <p class="mt-0.5 truncate">
                              <span
                                class={`font-semibold uppercase ${
                                  isSelected() ? "text-stone-300" : "text-stone-500"
                                }`}
                              >
                                Por:
                              </span>{" "}
                              <Show when={gift.buyer} fallback={<span>Cliente desconocido</span>}>
                                {(buyer) => (
                                  <A
                                    href={`/clientes/${buyer().id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    class={`font-medium underline-offset-2 hover:underline ${
                                      isSelected() ? "text-[#b6e49b]" : "text-[#36671b]"
                                    }`}
                                  >
                                    {formatBuyerName(gift)}
                                  </A>
                                )}
                              </Show>
                            </p>
                            <p class="mt-0.5 truncate text-sm font-semibold">
                              <span
                                class={`text-xs font-semibold uppercase ${
                                  isSelected() ? "text-stone-300" : "text-stone-500"
                                }`}
                              >
                                Para:
                              </span>{" "}
                              {gift.recipientName || "Sin nombre"}
                            </p>
                          </div>

                          <div class="flex shrink-0 flex-col items-end gap-1">
                            <Show when={gift.amountEur > 0}>
                              <span
                                class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  isSelected()
                                    ? "bg-white/15 text-white"
                                    : "bg-white text-stone-700"
                                }`}
                              >
                                {formatCurrencyEur(gift.amountEur)}
                              </span>
                            </Show>
                            <Show when={gift.expired}>
                              <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
                                Caducado
                              </span>
                            </Show>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>
          </Show>
        </div>
      </div>

      {/* Right column: Selected gift details + PDF preview */}
      <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
        <Show
          when={selectedGift()}
          fallback={
            <div class="flex h-full flex-col items-center justify-center p-8 text-center">
              <p class="text-sm font-semibold text-stone-700">Selecciona un regalo de la lista</p>
              <p class="mt-1 text-xs text-stone-500">
                Aquí podrás ver el contenido, previsualizar el PDF, descargarlo o convertirlo en
                bono para un cliente.
              </p>
            </div>
          }
        >
          {(gift) => (
            <div class="flex h-full min-h-0 flex-col">
              {/* Gift summary & actions bar */}
              <div class="border-b border-stone-200/80 bg-stone-50/70 px-4 py-3">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 class="text-base font-semibold text-stone-900">
                      Regalo para {gift().recipientName || "Sin nombre"}
                    </h2>
                    <p class="mt-0.5 text-xs text-stone-500">
                      Comprado el {formatGiftDate(gift().timestamp)}
                      <Show when={gift().buyer}>
                        {(buyer) => (
                          <>
                            {" "}
                            por{" "}
                            <A
                              href={`/clientes/${buyer().id}`}
                              class="font-medium text-[#36671b] underline-offset-2 hover:underline"
                            >
                              {formatBuyerName(gift())}
                            </A>
                          </>
                        )}
                      </Show>
                    </p>
                  </div>

                  {/* Action buttons or expired lock */}
                  <Show
                    when={!isLockedExpired(gift())}
                    fallback={
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                          Regalo caducado (&gt; 1 año)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setReactivateError(null);
                            setReactivateGiftId(gift().giftId);
                          }}
                          class="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                        >
                          Reactivar regalo
                        </button>
                      </div>
                    }
                  >
                    <div class="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMarkUsedError(null);
                          setConfirmUseGift(gift());
                        }}
                        class="cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-1.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322]"
                      >
                        Usar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConvertModalGift(gift())}
                        class="cursor-pointer rounded-lg bg-[#111111] px-3.5 py-1.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-stone-800"
                      >
                        Convertir en bono
                      </button>
                      <a
                        href={buildGiftPdfUrl(props.apiBaseUrl, gift(), true)}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex cursor-pointer items-center rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold tracking-wider text-stone-800 uppercase transition hover:bg-stone-100"
                      >
                        Descargar PDF
                      </a>
                    </div>
                  </Show>
                </div>

                {/* Included items & credit pills */}
                <div class="mt-2.5 flex flex-wrap gap-1.5">
                  <For each={gift().items}>
                    {(item) => (
                      <span class="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs text-stone-800">
                        <strong class="text-[#36671b]">{item.count} ×</strong>{" "}
                        {item.type ? `${item.type}: ` : ""}
                        {item.title}
                      </span>
                    )}
                  </For>
                  <Show when={gift().creditAmountEur > 0}>
                    <span class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-2.5 py-1 text-xs font-semibold text-[#36671b]">
                      Crédito: {formatCurrencyEur(gift().creditAmountEur)}
                    </span>
                  </Show>
                </div>
              </div>

              {/* Embedded PDF Preview */}
              <div class="min-h-0 flex-1 bg-stone-100 p-3">
                <iframe
                  title={`Vista previa del regalo para ${gift().recipientName}`}
                  src={buildGiftPdfUrl(props.apiBaseUrl, gift(), false)}
                  class="h-full w-full rounded-lg border border-stone-200 bg-white"
                />
              </div>
            </div>
          )}
        </Show>
      </div>

      {/* Confirm mark used dialog */}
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

      {/* Reactivate expired gift dialog */}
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

      {/* Convert gift to client bonus modal */}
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
