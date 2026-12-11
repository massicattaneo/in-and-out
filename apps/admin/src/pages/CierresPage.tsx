import type { AdminApiClient } from "@in-and-out/api-client";
import {
  getAdminMadridParts,
  type AdminClosureCenterOption,
  type AdminClosureItem,
  type ListAdminClosuresOutput,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";

export interface CierresPageProps {
  adminClient: AdminApiClient;
}

type CenterClosureType = "bankHoliday" | "closure";

function formatEsDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function formatDateSpan(fromDate: string, toDate: string): string {
  if (fromDate === toDate) return formatEsDate(fromDate);
  return `${formatEsDate(fromDate)} – ${formatEsDate(toDate)}`;
}

function getTodayMadridIso(): string {
  return getAdminMadridParts(Date.now()).dateStr;
}

export function CierresPage(props: CierresPageProps) {
  const initialToday = getTodayMadridIso();
  const initialYear = Number(initialToday.slice(0, 4));

  const [selectedYear, setSelectedYear] = createSignal<number>(initialYear);
  const [selectedCenter, setSelectedCenter] = createSignal<string>("all");
  const [selectedType, setSelectedType] = createSignal<"all" | CenterClosureType>("all");
  const [searchQuery, setSearchQuery] = createSignal("");

  const [data, setData] = createSignal<ListAdminClosuresOutput | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  // Add modal state
  const [modalOpen, setModalOpen] = createSignal(false);
  const [modalType, setModalType] = createSignal<CenterClosureType>("bankHoliday");
  const [modalDescription, setModalDescription] = createSignal("FESTIVIDAD");
  const [modalFromDate, setModalFromDate] = createSignal(initialToday);
  const [modalToDate, setModalToDate] = createSignal(initialToday);
  const [modalCenterIndexes, setModalCenterIndexes] = createSignal<number[]>([]);
  const [modalError, setModalError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = createSignal<AdminClosureItem | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const loadClosures = async () => {
    setLoading(true);
    setError(null);
    try {
      const centerVal = selectedCenter();
      const typeVal = selectedType();
      const result = await props.adminClient.closures.list.query({
        year: selectedYear(),
        scope: "centers",
        ...(centerVal !== "all" ? { centerIndex: Number(centerVal) } : {}),
        ...(typeVal !== "all" ? { type: typeVal } : {}),
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los cierres");
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    // Track reactive filter dependencies
    selectedYear();
    selectedCenter();
    selectedType();
    void loadClosures();
  });

  const centers = createMemo<AdminClosureCenterOption[]>(() => data()?.centers ?? []);
  const activePhysicalCenters = createMemo<AdminClosureCenterOption[]>(() =>
    centers().filter((center) => !center.closed && center.physical),
  );
  const availableYears = createMemo<number[]>(
    () => data()?.availableYears ?? [initialYear + 1, initialYear],
  );

  const visibleItems = createMemo<AdminClosureItem[]>(() => {
    const items = data()?.items ?? [];
    const q = searchQuery().trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const haystack = [item.description, item.centerLabel ?? "", item.fromDate, item.toDate]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  });

  const centerColorMap = createMemo(() => {
    const map = new Map<number, string>();
    for (const center of centers()) {
      map.set(center.index, center.color);
    }
    return map;
  });

  const openCreateModal = (type: CenterClosureType) => {
    setModalType(type);
    setModalDescription(type === "bankHoliday" ? "FESTIVIDAD" : "CIERRE");
    const defaultDate =
      selectedYear() === initialYear ? initialToday : `${selectedYear()}-01-01`;
    setModalFromDate(defaultDate);
    setModalToDate(defaultDate);
    const defaultCenters = activePhysicalCenters();
    setModalCenterIndexes(
      (defaultCenters.length > 0 ? defaultCenters : centers()).map((c) => c.index),
    );
    setModalError(null);
    setModalOpen(true);
  };

  const toggleCenterSelection = (centerIndex: number) => {
    setModalCenterIndexes((prev) =>
      prev.includes(centerIndex)
        ? prev.filter((idx) => idx !== centerIndex)
        : [...prev, centerIndex],
    );
  };

  const handleCreateSubmit = async (e: SubmitEvent) => {
    e.preventDefault();
    const description = modalDescription().trim();
    const fromDate = modalFromDate();
    const toDate = modalToDate();
    const centerIndexes = modalCenterIndexes();

    if (!description) {
      setModalError("Introduce una descripción");
      return;
    }
    if (centerIndexes.length === 0) {
      setModalError("Selecciona al menos un centro");
      return;
    }
    if (toDate < fromDate) {
      setModalError("La fecha final debe ser igual o posterior a la fecha inicial");
      return;
    }

    setSaving(true);
    setModalError(null);
    try {
      await props.adminClient.closures.createCenter.mutate({
        type: modalType(),
        description,
        centerIndexes,
        fromDate,
        toDate,
      });
      setModalOpen(false);
      const createdYear = Number(fromDate.slice(0, 4));
      if (Number.isFinite(createdYear) && createdYear !== selectedYear()) {
        setSelectedYear(createdYear);
      } else {
        await loadClosures();
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "No se pudo guardar el cierre");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    const target = deleteTarget();
    if (!target) return;
    setDeleting(true);
    setError(null);
    try {
      await props.adminClient.closures.delete.mutate({ id: target.id });
      setDeleteTarget(null);
      await loadClosures();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el registro");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section
      aria-label="Festividades y Cierres"
      class="flex h-full flex-col overflow-y-auto bg-[#eeeeee] p-4 md:p-6"
    >
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <div class="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
          <div>
            <h1 class="text-lg font-semibold tracking-tight text-stone-900">
              Festividades y Cierres
            </h1>
            <p class="mt-0.5 text-xs text-stone-500">
              Calendario de festivos y cierres de centros. Las festividades se excluyen
              automáticamente del cómputo de vacaciones y bloquean las citas online.
            </p>
          </div>
          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateModal("bankHoliday")}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold tracking-wide text-white shadow-xs transition hover:bg-[#499322]"
            >
              + Festividad
            </button>
            <button
              type="button"
              onClick={() => openCreateModal("closure")}
              class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold tracking-wide text-stone-800 shadow-xs transition hover:bg-stone-50"
            >
              + Cierre
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-end gap-3 rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
          <div class="flex flex-col gap-1">
            <label for="cierres-year" class="text-[11px] font-semibold text-stone-500 uppercase">
              Año
            </label>
            <select
              id="cierres-year"
              value={String(selectedYear())}
              onChange={(e) => setSelectedYear(Number(e.currentTarget.value))}
              class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs font-medium text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
            >
              <For each={availableYears()}>
                {(year) => <option value={String(year)}>{year}</option>}
              </For>
            </select>
          </div>

          <div class="flex flex-col gap-1">
            <label for="cierres-center" class="text-[11px] font-semibold text-stone-500 uppercase">
              Centro
            </label>
            <select
              id="cierres-center"
              value={selectedCenter()}
              onChange={(e) => setSelectedCenter(e.currentTarget.value)}
              class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs font-medium text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
            >
              <option value="all">Todos los centros</option>
              <For each={centers()}>
                {(center) => <option value={String(center.index)}>{center.label}</option>}
              </For>
            </select>
          </div>

          <div class="flex flex-col gap-1">
            <label for="cierres-type" class="text-[11px] font-semibold text-stone-500 uppercase">
              Tipo
            </label>
            <select
              id="cierres-type"
              value={selectedType()}
              onChange={(e) =>
                setSelectedType(e.currentTarget.value as "all" | CenterClosureType)
              }
              class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs font-medium text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
            >
              <option value="all">Todos</option>
              <option value="bankHoliday">Festividad</option>
              <option value="closure">Cierre</option>
            </select>
          </div>

          <div class="flex min-w-[200px] flex-1 flex-col gap-1">
            <label for="cierres-search" class="text-[11px] font-semibold text-stone-500 uppercase">
              Buscar
            </label>
            <input
              id="cierres-search"
              type="text"
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
              placeholder="Descripción o centro..."
              class="rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <Show when={error()}>
          {(err) => (
            <div
              role="alert"
              class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
            >
              {err()}
            </div>
          )}
        </Show>

        <div class="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
          <Show
            when={!loading()}
            fallback={<p class="p-6 text-center text-xs text-stone-500">Cargando cierres...</p>}
          >
            <Show
              when={visibleItems().length > 0}
              fallback={
                <div class="p-8 text-center">
                  <p class="text-sm font-medium text-stone-700">
                    No hay festividades ni cierres para {selectedYear()}
                  </p>
                  <p class="mt-1 text-xs text-stone-500">
                    Añade una festividad o cierre de centro con los botones superiores.
                  </p>
                </div>
              }
            >
              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr class="border-b border-stone-200 bg-stone-50/80 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                      <th class="px-4 py-3">Tipo</th>
                      <th class="px-4 py-3">Descripción</th>
                      <th class="px-4 py-3">Fechas</th>
                      <th class="px-4 py-3">Centro</th>
                      <th class="px-4 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-stone-100">
                    <For each={visibleItems()}>
                      {(item) => {
                        const isHoliday = item.type === "bankHoliday";
                        const dotColor =
                          item.centerIndex !== null
                            ? (centerColorMap().get(item.centerIndex) ?? "#a8a29e")
                            : "#a8a29e";
                        return (
                          <tr class="transition hover:bg-stone-50/70">
                            <td class="px-4 py-3 whitespace-nowrap">
                              <span
                                class={
                                  isHoliday
                                    ? "inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
                                    : "inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800"
                                }
                              >
                                {isHoliday ? "Festividad" : "Cierre"}
                              </span>
                            </td>
                            <td class="px-4 py-3 font-medium text-stone-900">{item.description}</td>
                            <td class="px-4 py-3 whitespace-nowrap text-stone-700">
                              <span>{formatDateSpan(item.fromDate, item.toDate)}</span>
                              <span class="ml-2 text-[11px] text-stone-400">
                                ({item.daysCount} {item.daysCount === 1 ? "día" : "días"})
                              </span>
                            </td>
                            <td class="px-4 py-3 whitespace-nowrap">
                              <span class="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                                <span
                                  class="h-2 w-2 rounded-full"
                                  style={{ "background-color": dotColor }}
                                />
                                {item.centerLabel ?? "Sin centro"}
                              </span>
                            </td>
                            <td class="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                class="cursor-pointer rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 transition hover:bg-rose-50"
                              >
                                Eliminar
                              </button>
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
        </div>
      </div>

      {/* Add Center Closure Modal */}
      <Show when={modalOpen()}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modalType() === "bankHoliday" ? "Nueva festividad" : "Nuevo cierre"}
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div class="w-full max-w-md overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
            <div class="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              <h2 class="text-sm font-semibold text-stone-900">
                {modalType() === "bankHoliday" ? "Nueva festividad" : "Nuevo cierre de centro"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                class="cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100"
              >
                ✕
              </button>
            </div>

            <form class="space-y-4 p-5" onSubmit={(e) => void handleCreateSubmit(e)}>
              <div>
                <label
                  for="closure-description"
                  class="block text-xs font-semibold text-stone-600"
                >
                  Descripción
                </label>
                <input
                  id="closure-description"
                  type="text"
                  required
                  value={modalDescription()}
                  onInput={(e) => setModalDescription(e.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="closure-from" class="block text-xs font-semibold text-stone-600">
                    Desde
                  </label>
                  <input
                    id="closure-from"
                    type="date"
                    required
                    value={modalFromDate()}
                    onInput={(e) => {
                      const nextFrom = e.currentTarget.value;
                      setModalFromDate(nextFrom);
                      if (modalToDate() < nextFrom) setModalToDate(nextFrom);
                    }}
                    class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="closure-to" class="block text-xs font-semibold text-stone-600">
                    Hasta
                  </label>
                  <input
                    id="closure-to"
                    type="date"
                    required
                    min={modalFromDate()}
                    value={modalToDate()}
                    onInput={(e) => setModalToDate(e.currentTarget.value)}
                    class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold text-stone-600">Centros afectados</span>
                  <div class="flex gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setModalCenterIndexes(
                          (activePhysicalCenters().length > 0
                            ? activePhysicalCenters()
                            : centers()
                          ).map((c) => c.index),
                        )
                      }
                      class="cursor-pointer font-medium text-[#56ab29] hover:underline"
                    >
                      Todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalCenterIndexes([])}
                      class="cursor-pointer font-medium text-stone-500 hover:underline"
                    >
                      Ninguno
                    </button>
                  </div>
                </div>
                <div class="mt-2 grid grid-cols-2 gap-2">
                  <For each={centers()}>
                    {(center) => {
                      const checked = () => modalCenterIndexes().includes(center.index);
                      return (
                        <label class="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-800 hover:bg-stone-50">
                          <input
                            type="checkbox"
                            checked={checked()}
                            onChange={() => toggleCenterSelection(center.index)}
                            class="accent-[#56ab29]"
                          />
                          <span class="truncate font-medium">{center.label}</span>
                        </label>
                      );
                    }}
                  </For>
                </div>
              </div>

              <Show when={modalError()}>
                {(msg) => (
                  <p
                    role="alert"
                    class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                  >
                    {msg()}
                  </p>
                )}
              </Show>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving()}
                  class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322] disabled:opacity-50"
                >
                  {saving() ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* Delete Confirmation Modal */}
      <Show when={deleteTarget()}>
        {(target) => (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar eliminación"
            class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          >
            <div class="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-5 shadow-xl">
              <h2 class="text-sm font-semibold text-stone-900">Eliminar registro</h2>
              <p class="mt-2 text-xs text-stone-600">
                ¿Seguro que deseas eliminar{" "}
                <strong class="text-stone-900">{target().description}</strong> (
                {target().centerLabel ?? "Sin centro"} ·{" "}
                {formatDateSpan(target().fromDate, target().toDate)})?
              </p>
              <div class="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deleting()}
                  onClick={() => setDeleteTarget(null)}
                  class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deleting()}
                  onClick={() => void handleConfirmDelete()}
                  class="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {deleting() ? "Eliminando..." : "Confirmar eliminación"}
                </button>
              </div>
            </div>
          </div>
        )}
      </Show>
    </section>
  );
}
