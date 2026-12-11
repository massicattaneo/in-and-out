import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopCashDayResponse,
  DesktopCashEntry,
  DesktopCatalogFinderItem,
  DesktopClientSummary,
} from "@in-and-out/domain";
import { useNavigate, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { CashDepositModal } from "./CashDepositModal";
import { CashEntryModal } from "./CashEntryModal";
import { ClientSearchRail } from "./ClientSearchRail";
import { DesktopModal } from "./DesktopModal";
import { MiniCalendar } from "./MiniCalendar";
import {
  formatCurrencyEur,
  formatShortSpanishDate,
  getMadridDateTimeParts,
  getTodayMadridDateStr,
  isValidDateStr,
} from "./cashDateUtils";

export interface CashPageProps {
  desktopClient: DesktopApiClient;
}

function foldAccents(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function CashPage(props: CashPageProps) {
  const [searchParams, setSearchParams] = useSearchParams<{ date?: string }>();
  const navigate = useNavigate();

  const selectedDate = createMemo(() => {
    const raw = Array.isArray(searchParams.date) ? searchParams.date[0] : searchParams.date;
    return isValidDateStr(raw) ? raw : getTodayMadridDateStr();
  });

  const isSelectedToday = createMemo(() => selectedDate() === getTodayMadridDateStr());

  const [dayData, setDayData] = createSignal<DesktopCashDayResponse | null>(null);
  const [loadingDay, setLoadingDay] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  const [entryModalState, setEntryModalState] = createSignal<{
    open: boolean;
    mode: "create" | "edit";
    entry: DesktopCashEntry | null;
    client: DesktopClientSummary | null;
    initialAmount?: number;
    initialDescription?: string;
    initialCart?: readonly string[];
  }>({
    open: false,
    mode: "create",
    entry: null,
    client: null,
  });
  const [depositOpen, setDepositOpen] = createSignal(false);
  const [deleteTarget, setDeleteTarget] = createSignal<DesktopCashEntry | null>(null);
  const [deleting, setDeleting] = createSignal(false);
  const [deleteError, setDeleteError] = createSignal<string | null>(null);

  const [catalogItems, setCatalogItems] = createSignal<DesktopCatalogFinderItem[]>([]);
  const [catalogLoaded, setCatalogLoaded] = createSignal(false);
  const [loadingCatalog, setLoadingCatalog] = createSignal(false);
  const [quickFinderQuery, setQuickFinderQuery] = createSignal("");

  let dayRequestSeq = 0;

  const loadDay = async (dateStr: string) => {
    const seq = ++dayRequestSeq;
    setLoadingDay(true);
    setError(null);
    try {
      const response = await props.desktopClient.cash.day.query({ date: dateStr });
      if (seq !== dayRequestSeq) return;
      setDayData(response);
    } catch (err) {
      if (seq !== dayRequestSeq) return;
      setError(err instanceof Error ? err.message : "No se pudo cargar la caja del día");
    } finally {
      if (seq === dayRequestSeq) {
        setLoadingDay(false);
      }
    }
  };

  createEffect(() => {
    void loadDay(selectedDate());
  });

  const isSingleEditableCenter = createMemo(() => (dayData()?.editableCenters.length ?? 0) === 1);

  createEffect(() => {
    if (!isSingleEditableCenter() || catalogLoaded() || loadingCatalog()) return;
    setLoadingCatalog(true);
    void props.desktopClient.clients.catalog
      .query()
      .then((res) => {
        setCatalogItems(
          res.items.filter(
            (item) =>
              item.type === "treatments" ||
              item.type === "products" ||
              item.type === "bonusCards",
          ),
        );
        setCatalogLoaded(true);
      })
      .catch(() => {
        // Non-blocking: quick-sale finder remains optional if catalog fails to load
      })
      .finally(() => {
        setLoadingCatalog(false);
      });
  });

  const filteredQuickSaleItems = createMemo(() => {
    const words = foldAccents(quickFinderQuery()).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return catalogItems();
    return catalogItems().filter((item) => {
      const target = foldAccents(item.label);
      return words.every((word) => target.includes(word));
    });
  });

  const handleQuickSaleSelect = (item: DesktopCatalogFinderItem) => {
    const amount = item.price > 0 ? item.price : item.credit;
    setEntryModalState({
      open: true,
      mode: "create",
      entry: null,
      client: null,
      initialDescription: item.label,
      initialAmount: amount,
      initialCart: item.cart.length > 0 ? item.cart : [item.id],
    });
  };

  const selectDateInUrl = (nextDate: string) => {
    setSearchParams({ date: nextDate });
  };

  const handleSavedEntry = (entryDateMs: number) => {
    setEntryModalState({ open: false, mode: "create", entry: null, client: null });
    setDepositOpen(false);
    const savedDateStr = getMadridDateTimeParts(entryDateMs).dateStr;
    if (savedDateStr !== selectedDate()) {
      selectDateInUrl(savedDateStr);
    } else {
      void loadDay(selectedDate());
    }
  };

  const confirmDelete = async () => {
    const target = deleteTarget();
    if (!target || deleting()) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await props.desktopClient.cash.delete.mutate({ id: target.id });
      setDeleteTarget(null);
      await loadDay(selectedDate());
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "No se pudo eliminar el movimiento.");
    } finally {
      setDeleting(false);
    }
  };

  const centerColorMap = createMemo(() => {
    const map = new Map<string, string>();
    for (const summary of dayData()?.summaries ?? []) {
      map.set(summary.centerId, summary.color);
    }
    return map;
  });

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      {/* Left column: MiniCalendar + Client search rail */}
      <ClientSearchRail
        desktopClient={props.desktopClient}
        onError={(msg) => setError(msg)}
        onClientSelect={(client) =>
          setEntryModalState({
            open: true,
            mode: "create",
            entry: null,
            client,
          })
        }
        topSlot={<MiniCalendar selectedDate={selectedDate()} onSelectDate={selectDateInUrl} />}
      />

      {/* Middle + Right panels */}
      <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5 lg:flex-row lg:overflow-hidden">
        {/* Middle column: Actions bar + Day cash movements list */}
        <section
          aria-label="Movimientos de caja"
          class="flex min-h-64 min-w-0 flex-1 flex-col gap-2.5 lg:min-h-0"
        >
          <Show when={error()}>
            {(err) => (
              <div class="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                <span>{err()}</span>
                <button
                  type="button"
                  onClick={() => void loadDay(selectedDate())}
                  class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
                >
                  Reintentar
                </button>
              </div>
            )}
          </Show>

          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2 shadow-xs">
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={(dayData()?.editableCenters.length ?? 0) === 0}
                onClick={() =>
                  setEntryModalState({
                    open: true,
                    mode: "create",
                    entry: null,
                    client: null,
                  })
                }
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold tracking-wide text-white uppercase transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden="true">+</span>
                <span>CAJA</span>
              </button>

              <button
                type="button"
                disabled={(dayData()?.editableCenters.length ?? 0) === 0}
                onClick={() => setDepositOpen(true)}
                class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold tracking-wide text-white uppercase transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden="true">+</span>
                <span>DEPOSITO</span>
              </button>
            </div>

            <div class="flex items-center gap-2">
              <Show when={!isSelectedToday()}>
                <button
                  type="button"
                  onClick={() => selectDateInUrl(getTodayMadridDateStr())}
                  class="cursor-pointer rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700 transition hover:bg-stone-100"
                >
                  Ir a hoy
                </button>
              </Show>
              <span class="text-sm font-semibold text-stone-900">
                {isSelectedToday() ? "Hoy" : formatShortSpanishDate(selectedDate())}
              </span>
            </div>
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-2 shadow-xs">
            <Show
              when={!loadingDay()}
              fallback={
                <div class="flex h-full items-center justify-center text-sm text-stone-500">
                  Cargando caja...
                </div>
              }
            >
              <Show
                when={(dayData()?.entries.length ?? 0) > 0}
                fallback={
                  <div class="flex h-full flex-col items-center justify-center gap-1 text-center text-stone-500">
                    <p class="text-sm font-medium text-stone-600">
                      No hay movimientos de caja para {formatShortSpanishDate(selectedDate())}.
                    </p>
                  </div>
                }
              >
                <div class="space-y-1.5">
                  <For each={dayData()?.entries ?? []}>
                    {(entry) => {
                      const isMulti = () => dayData()?.isMultipleCenter ?? false;
                      const centerBg = () => centerColorMap().get(entry.user);

                      return (
                        <div
                          class={`flex items-center gap-2.5 rounded-lg border px-3 py-2 transition ${
                            isMulti()
                              ? "border-stone-200/70"
                              : entry.amount >= 0
                                ? "border-stone-200/70 bg-stone-100"
                                : "border-rose-200 bg-rose-50"
                          }`}
                          style={
                            isMulti() && centerBg()
                              ? {
                                  "background-color":
                                    entry.user === "online" ? "#f5f5f4" : `${centerBg()}48`,
                                }
                              : undefined
                          }
                        >
                          <div class="flex w-12 shrink-0 flex-col items-center justify-center gap-0.5">
                            <Show when={entry.clientId}>
                              <button
                                type="button"
                                aria-label={`Ver ficha de ${entry.clientName || "cliente"}`}
                                onClick={() =>
                                  navigate(`/clientes/${encodeURIComponent(entry.clientId)}`)
                                }
                                class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-black/10 hover:text-stone-900"
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  class="h-4 w-4"
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z" />
                                </svg>
                              </button>
                            </Show>
                            <span class="text-xs font-medium text-stone-700 tabular-nums">
                              {entry.timeLabel}
                            </span>
                          </div>

                          <div class="min-w-0 flex-1">
                            <div class="text-sm font-medium text-stone-900">
                              {entry.description}
                            </div>
                            <Show when={entry.clientName || entry.billNumber}>
                              <div class="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
                                <Show when={entry.clientName}>
                                  <span class="capitalize">{entry.clientName.toLowerCase()}</span>
                                </Show>
                                <Show when={entry.billNumber}>
                                  <span class="rounded bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                                    Factura {entry.billNumber}
                                  </span>
                                </Show>
                              </div>
                            </Show>
                          </div>

                          <div class="shrink-0 text-right">
                            <div
                              class={`text-sm font-semibold tabular-nums ${
                                entry.amount < 0 ? "text-rose-700" : "text-stone-900"
                              }`}
                            >
                              {formatCurrencyEur(entry.amount)}
                            </div>
                            <div class="text-[11px] font-medium tracking-wide text-stone-500 uppercase">
                              {entry.type}
                              <Show when={isMulti()}> [{entry.user}]</Show>
                            </div>
                          </div>

                          <div class="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Editar movimiento ${entry.description}`}
                              disabled={!entry.canModify}
                              onClick={() =>
                                setEntryModalState({
                                  open: true,
                                  mode: "edit",
                                  entry,
                                  client: null,
                                })
                              }
                              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-black/10 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <svg
                                viewBox="0 0 24 24"
                                class="h-4 w-4"
                                fill="currentColor"
                                aria-hidden="true"
                              >
                                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              aria-label={`Eliminar movimiento ${entry.description}`}
                              disabled={!entry.canModify}
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(entry);
                              }}
                              class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-rose-100 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              <svg
                                viewBox="0 0 24 24"
                                class="h-4 w-4"
                                fill="currentColor"
                                aria-hidden="true"
                              >
                                <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      );
                    }}
                  </For>
                </div>
              </Show>
            </Show>
          </div>
        </section>

        {/* Right column: Quick anonymous sale finder (single-center) + Per-center cash summary + total income */}
        <aside
          aria-label="Resumen de caja"
          class="flex shrink-0 flex-col gap-2.5 overflow-y-auto lg:w-[296px] xl:w-[320px]"
        >
          <Show when={isSingleEditableCenter()}>
            <section
              aria-label="Venta rápida"
              class="flex max-h-64 shrink-0 flex-col rounded-xl border border-stone-200/80 bg-white p-2.5 shadow-xs"
            >
              <input
                type="text"
                aria-label="Busca tratamientos, bonos, productos"
                placeholder="Busca tratamientos, bonos, productos"
                value={quickFinderQuery()}
                onFocus={(e) => e.currentTarget.select()}
                onInput={(e) => setQuickFinderQuery(e.currentTarget.value)}
                class="w-full shrink-0 rounded-lg border-2 border-[#56ab29]/80 bg-white px-2.5 py-1.5 text-xs text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
              />

              <div class="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
                <Show
                  when={!loadingCatalog()}
                  fallback={<p class="px-2 py-2 text-xs text-stone-500">Cargando catálogo...</p>}
                >
                  <Show
                    when={filteredQuickSaleItems().length > 0}
                    fallback={
                      <p class="px-2 py-2 text-xs text-stone-500">
                        No se encontraron tratamientos, bonos o productos.
                      </p>
                    }
                  >
                    <For each={filteredQuickSaleItems()}>
                      {(item) => {
                        const displayPrice = item.price > 0 ? item.price : item.credit;
                        return (
                          <button
                            type="button"
                            disabled={item.disabled}
                            onClick={() => handleQuickSaleSelect(item)}
                            class="flex w-full cursor-pointer items-center gap-2 rounded-lg bg-stone-100 px-2 py-1.5 text-left transition hover:bg-stone-200/75 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <span
                              class={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold uppercase ${
                                item.type === "treatments"
                                  ? "bg-[#56ab29] text-white"
                                  : item.type === "bonusCards"
                                    ? "bg-amber-500 text-white"
                                    : "border border-stone-300 bg-white text-stone-700"
                              }`}
                              aria-hidden="true"
                            >
                              {item.type === "treatments"
                                ? "T"
                                : item.type === "bonusCards"
                                  ? "B"
                                  : "P"}
                            </span>
                            <span class="min-w-0 flex-1 truncate text-xs font-medium text-stone-900">
                              {item.label}
                            </span>
                            <span class="shrink-0 text-xs font-semibold text-stone-700 tabular-nums">
                              {formatCurrencyEur(displayPrice)}
                            </span>
                          </button>
                        );
                      }}
                    </For>
                  </Show>
                </Show>
              </div>
            </section>
          </Show>

          <For each={dayData()?.summaries ?? []}>
            {(summary) => (
              <Show
                when={!summary.isOnline}
                fallback={
                  <div class="rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
                    <h2 class="text-sm font-semibold text-[#56ab29]">ONLINE:</h2>
                    <div class="mt-1 pl-2 text-xs text-stone-800">
                      <span class="font-medium text-stone-600 uppercase">SABADELL: </span>
                      <span class="font-semibold tabular-nums">
                        {formatCurrencyEur(summary.sabadell)}
                      </span>
                    </div>
                  </div>
                }
              >
                <div class="rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
                  <h2 class="text-sm font-semibold text-[#56ab29]">{summary.label}:</h2>
                  <div class="mt-1.5 space-y-0.5 pl-1 text-xs text-stone-800">
                    <div>
                      <span class="font-medium text-stone-600 uppercase">TARJETA: </span>
                      <span class="font-semibold tabular-nums">
                        {formatCurrencyEur(summary.card)}
                      </span>
                    </div>
                    <div>
                      <span class="font-medium text-stone-600 uppercase">GASTOS: </span>
                      <span class="font-semibold tabular-nums">
                        {formatCurrencyEur(summary.debit)}
                      </span>
                    </div>
                    <div>
                      <span class="font-medium text-stone-600 uppercase">DEPOSITOS: </span>
                      <span class="font-semibold tabular-nums">
                        {formatCurrencyEur(summary.deposit)}
                      </span>
                    </div>
                  </div>

                  <div class="mt-2 flex items-end gap-2 rounded-lg bg-stone-200/75 px-2.5 py-1.5">
                    <span class="pb-0.5 text-xs font-medium text-stone-700 uppercase">
                      EFECTIVO:
                    </span>
                    <table class="w-full table-fixed text-right tabular-nums">
                      <thead>
                        <tr class="text-[10px] font-medium text-stone-500 uppercase">
                          <th>HOY</th>
                          <th>EN CAJA</th>
                          <th>TOTAL</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr class="text-xs font-semibold text-stone-900">
                          <td>{formatCurrencyEur(summary.cash)}</td>
                          <td>{formatCurrencyEur(summary.actualCashBeforeToday)}</td>
                          <td>{formatCurrencyEur(summary.totalDrawerCash)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </Show>
            )}
          </For>

          <div class="rounded-xl border border-stone-200/80 bg-white px-3.5 py-3 shadow-xs">
            <div class="text-xl font-semibold tracking-tight text-[#56ab29] tabular-nums">
              ENTRADAS: {formatCurrencyEur(dayData()?.totalEntradas ?? 0)}
            </div>
          </div>
        </aside>
      </div>

      {/* Create / Edit cash movement modal */}
      <CashEntryModal
        open={entryModalState().open}
        mode={entryModalState().mode}
        selectedDate={selectedDate()}
        entry={entryModalState().entry}
        client={entryModalState().client}
        initialAmount={entryModalState().initialAmount}
        initialDescription={entryModalState().initialDescription}
        initialCart={entryModalState().initialCart}
        editableCenters={dayData()?.editableCenters ?? []}
        desktopClient={props.desktopClient}
        onClose={() =>
          setEntryModalState({ open: false, mode: "create", entry: null, client: null })
        }
        onSaved={handleSavedEntry}
      />

      {/* Bank deposit modal */}
      <CashDepositModal
        open={depositOpen()}
        selectedDate={selectedDate()}
        editableCenters={dayData()?.editableCenters ?? []}
        desktopClient={props.desktopClient}
        onClose={() => setDepositOpen(false)}
        onSaved={handleSavedEntry}
      />

      {/* Confirm delete modal */}
      <DesktopModal
        open={Boolean(deleteTarget())}
        titleId="delete-cash-modal-title"
        title="¿Estás seguro?"
        busy={deleting()}
        maxWidthClass="max-w-sm"
        onClose={() => setDeleteTarget(null)}
      >
        <div class="p-5">
          <p class="text-sm text-stone-700">
            ¿Quieres eliminar &quot;{deleteTarget()?.description ?? ""}&quot;?
          </p>

          <Show when={deleteError()}>
            {(err) => (
              <p
                role="alert"
                class="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
              >
                {err()}
              </p>
            )}
          </Show>

          <div class="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={deleting()}
              onClick={() => setDeleteTarget(null)}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleting()}
              onClick={() => void confirmDelete()}
              class="cursor-pointer rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
            >
              {deleting() ? "Eliminando..." : "Eliminar"}
            </button>
          </div>
        </div>
      </DesktopModal>
    </div>
  );
}
