import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBonusDetail, AdminBonusTreatmentOption } from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { LocaleTabs, type AdminEditorLocale } from "../components/shared/LocaleTabs";
import { RichTextEditor } from "../components/shared/RichTextEditor";

export interface BonosPageProps {
  adminClient: AdminApiClient;
}

const NEW_ID = "__new__";
const POSITION_OPTIONS = [1, 2, 3, 4, 5] as const;

function todayIsoMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function BonosPage(props: BonosPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [bonuses, setBonuses] = createSignal<AdminBonusDetail[]>([]);
  const [treatments, setTreatments] = createSignal<AdminBonusTreatmentOption[]>([]);

  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");

  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [title, setTitle] = createSignal("");
  const [price, setPrice] = createSignal(0);
  const [credit, setCredit] = createSignal(0);
  const [position, setPosition] = createSignal(5);
  const [fromDate, setFromDate] = createSignal(todayIsoMadrid());
  const [toDate, setToDate] = createSignal(todayIsoMadrid());
  const [includedTreatments, setIncludedTreatments] = createSignal<
    Array<{ id: AdminBonusTreatmentOption["id"]; quantity: number }>
  >([]);
  const [treatmentSearch, setTreatmentSearch] = createSignal("");
  const [description, setDescription] = createSignal("");

  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedId() === NEW_ID);
  const selectedBonus = createMemo(() =>
    isCreating() ? null : bonuses().find((b) => b.id === selectedId()) ?? null,
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedBonus()));
  const hasEnglishContent = createMemo(() =>
    Boolean(enTitle().trim() || enDescription().trim()),
  );

  const filteredBonuses = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return bonuses();
    return bonuses().filter(
      (b) => b.title.toLowerCase().includes(q) || b.id.toLowerCase().includes(q),
    );
  });

  const filteredTreatmentOptions = createMemo(() => {
    const q = treatmentSearch().trim().toLowerCase();
    const chosen = new Set(includedTreatments().map((t) => t.id));
    return treatments()
      .filter((t) => !chosen.has(t.id))
      .filter((t) =>
        !q
          ? true
          : `${t.type}: ${t.title}`.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q),
      )
      .slice(0, 30);
  });

  const realTotalPrice = createMemo(() => {
    const allTreatments = treatments();
    return includedTreatments().reduce((sum, item) => {
      const trt = allTreatments.find((t) => t.id === item.id);
      return sum + (trt?.price ?? 0) * item.quantity;
    }, 0);
  });

  const hydrateForm = (bonus: AdminBonusDetail | null) => {
    const today = todayIsoMadrid();
    setLocale("es");
    setTitle(bonus?.title ?? "");
    setPrice(bonus?.price ?? 0);
    setCredit(bonus?.credit ?? 0);
    setPosition(bonus?.position ?? 5);
    setFromDate(bonus?.fromDate ?? today);
    setToDate(bonus?.toDate ?? today);
    setIncludedTreatments(
      bonus ? bonus.treatments.map((t) => ({ id: t.id, quantity: t.quantity })) : [],
    );
    setTreatmentSearch("");
    setDescription(bonus?.description ?? "");
    setEnTitle(bonus?.translations?.en.title ?? "");
    setEnDescription(bonus?.translations?.en.description ?? "");
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectBonus = (bonus: AdminBonusDetail) => {
    setSelectedId(bonus.id);
    hydrateForm(bonus);
  };

  const startNew = () => {
    setSelectedId(NEW_ID);
    hydrateForm(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.bonuses.list.query();
      setBonuses(res.bonuses);
      setTreatments(res.treatments);
      const current = selectedId();
      if (current && current !== NEW_ID) {
        const found = res.bonuses.find((b) => b.id === current) ?? res.bonuses[0] ?? null;
        if (found) selectBonus(found);
        else setSelectedId(null);
      } else if (!current && res.bonuses[0]) {
        selectBonus(res.bonuses[0]);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar los bonos.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const addTreatment = (id: AdminBonusTreatmentOption["id"]) => {
    setIncludedTreatments((prev) =>
      prev.some((t) => t.id === id) ? prev : [...prev, { id, quantity: 1 }],
    );
    setTreatmentSearch("");
  };

  const updateTreatmentQty = (id: AdminBonusTreatmentOption["id"], delta: number) => {
    setIncludedTreatments((prev) =>
      prev.map((t) => (t.id === id ? { ...t, quantity: Math.max(1, t.quantity + delta) } : t)),
    );
  };

  const removeTreatment = (id: AdminBonusTreatmentOption["id"]) => {
    setIncludedTreatments((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    const translations = hasEnglishContent()
      ? {
          en: {
            title: enTitle().trim() || title().trim(),
            description: enDescription(),
          },
        }
      : undefined;

    const payload = {
      title: title().trim(),
      description: description(),
      translations,
      price: Math.max(0, price()),
      credit: Math.max(0, credit()),
      position: position(),
      fromDate: fromDate(),
      toDate: toDate(),
      treatments: includedTreatments(),
    };

    try {
      if (isCreating()) {
        const created = await props.adminClient.bonuses.create.mutate(payload);
        setBonuses((prev) =>
          [...prev, created].sort((a, b) => a.title.localeCompare(b.title, "es")),
        );
        selectBonus(created);
        setSaveSuccess("Bono creado correctamente.");
      } else {
        const current = selectedBonus();
        if (!current) return;
        const updated = await props.adminClient.bonuses.update.mutate({
          id: current.id,
          ...payload,
        });
        setBonuses((prev) =>
          prev
            .map((b) => (b.id === updated.id ? updated : b))
            .sort((a, b) => a.title.localeCompare(b.title, "es")),
        );
        hydrateForm(updated);
        setSaveSuccess("Bono actualizado correctamente.");
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo guardar el bono.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = selectedBonus();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await props.adminClient.bonuses.delete.mutate({ id: current.id });
      const remaining = bonuses().filter((b) => b.id !== current.id);
      setBonuses(remaining);
      setConfirmDelete(false);
      if (remaining[0]) selectBonus(remaining[0]);
      else setSelectedId(null);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "No se pudo eliminar el bono.");
    } finally {
      setDeleting(false);
    }
  };

  const nowMs = Date.now();

  return (
    <CatalogMasterDetailLayout
      hasSelection={hasSelection()}
      onClearSelection={() => setSelectedId(null)}
      sidebar={
        <div class="flex h-full min-h-0 flex-col">
          <div class="space-y-2.5 border-b border-stone-200 p-4">
            <div class="flex items-center justify-between gap-2">
              <h1 class="text-base font-bold text-stone-900">Bonos</h1>
              <button
                type="button"
                onClick={startNew}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
              >
                + Nuevo
              </button>
            </div>
            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar bono..."
              class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
            />
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto p-2">
            <Show when={loadError()}>
              {(err) => (
                <div class="m-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <div>{err()}</div>
                  <button
                    type="button"
                    onClick={() => void loadData()}
                    class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </Show>

            <Show
              when={!loading()}
              fallback={<p class="p-4 text-xs text-stone-500">Cargando bonos...</p>}
            >
              <div class="space-y-1">
                <For each={filteredBonuses()}>
                  {(bonus) => {
                    const isSelected = () => selectedId() === bonus.id;
                    const statusLabel = () => {
                      if (bonus.to < nowMs) return { text: "Caducado", cls: "bg-stone-200 text-stone-600" };
                      if (bonus.from > nowMs) return { text: "Próximo", cls: "bg-sky-100 text-sky-700" };
                      return { text: "Activo", cls: "bg-[#56ab29]/15 text-[#36671b]" };
                    };
                    return (
                      <button
                        type="button"
                        onClick={() => selectBonus(bonus)}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                            : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                        }`}
                      >
                        <div class="min-w-0">
                          <div class="truncate text-xs font-semibold text-stone-900">
                            {bonus.title}
                          </div>
                          <div class="truncate text-[11px] text-stone-500">
                            {bonus.price.toFixed(2)} € · {bonus.fromDate} → {bonus.toDate}
                          </div>
                        </div>
                        <span
                          class={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold ${statusLabel().cls}`}
                        >
                          {statusLabel().text}
                        </span>
                      </button>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </div>
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona un bono o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-lg font-bold text-stone-900">
                {isCreating() ? "Nuevo bono" : selectedBonus()?.title}
              </h2>
              <Show when={!isCreating() && selectedBonus()}>
                {(b) => (
                  <p class="text-xs text-stone-500">
                    Identificador: <span class="font-mono">{b().id}</span>
                  </p>
                )}
              </Show>
            </div>

            <div class="flex items-center gap-2">
              <LocaleTabs
                value={locale()}
                onChange={setLocale}
                hasEnglishContent={hasEnglishContent()}
              />

              <Show when={!isCreating() && selectedBonus()}>
                <Show
                  when={confirmDelete()}
                  fallback={
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      Eliminar
                    </button>
                  }
                >
                  <button
                    type="button"
                    disabled={deleting()}
                    onClick={() => void handleDelete()}
                    class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleting() ? "Eliminando..." : "Confirmar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700"
                  >
                    Cancelar
                  </button>
                </Show>
              </Show>
            </div>
          </div>

          <form onSubmit={(e) => void handleSave(e)} class="mt-5 space-y-5">
            <Show
              when={locale() === "es"}
              fallback={
                <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <div>
                    <label
                      for="bonus-en-title"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Title (EN)
                    </label>
                    <input
                      id="bonus-en-title"
                      type="text"
                      value={enTitle()}
                      onInput={(e) => setEnTitle(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <RichTextEditor
                    id="bonus-en-description"
                    label="Description (EN)"
                    value={enDescription()}
                    onChange={setEnDescription}
                  />
                </section>
              }
            >
              <section class="grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs sm:grid-cols-2">
                <div class="sm:col-span-2">
                  <label
                    for="bonus-title"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Título *
                  </label>
                  <input
                    id="bonus-title"
                    type="text"
                    required
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    for="bonus-from"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Válido desde *
                  </label>
                  <input
                    id="bonus-from"
                    type="date"
                    required
                    value={fromDate()}
                    onInput={(e) => setFromDate(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    for="bonus-to"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Válido hasta *
                  </label>
                  <input
                    id="bonus-to"
                    type="date"
                    required
                    value={toDate()}
                    onInput={(e) => setToDate(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    for="bonus-price"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Precio (€) *
                  </label>
                  <input
                    id="bonus-price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={price()}
                    onInput={(e) => {
                      const n = Number(e.currentTarget.value);
                      setPrice(Number.isFinite(n) ? n : 0);
                    }}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    for="bonus-credit"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Crédito (€) *
                  </label>
                  <input
                    id="bonus-credit"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={credit()}
                    onInput={(e) => {
                      const n = Number(e.currentTarget.value);
                      setCredit(Number.isFinite(n) ? n : 0);
                    }}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label
                    for="bonus-position"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Posición Online
                  </label>
                  <select
                    id="bonus-position"
                    value={position()}
                    onChange={(e) => setPosition(Number(e.currentTarget.value))}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  >
                    <For each={POSITION_OPTIONS}>
                      {(pos) => <option value={pos}>{pos}ª posición</option>}
                    </For>
                  </select>
                </div>
              </section>

              <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="text-sm font-semibold text-stone-900">Tratamientos incluidos</h3>
                  <div class="text-xs font-semibold text-stone-700">
                    Precio real:{" "}
                    <span class="text-[#36671b]">{realTotalPrice().toFixed(2)} €</span>
                  </div>
                </div>

                <div class="mt-3">
                  <input
                    type="text"
                    value={treatmentSearch()}
                    onInput={(e) => setTreatmentSearch(e.currentTarget.value)}
                    placeholder="Buscar tratamiento para añadir..."
                    class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                  <Show when={treatmentSearch().trim().length > 0}>
                    <div class="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-sm">
                      <For each={filteredTreatmentOptions()}>
                        {(trt) => (
                          <button
                            type="button"
                            onClick={() => addTreatment(trt.id)}
                            class="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#f2f9ee]"
                          >
                            <span>
                              <strong>{trt.type}:</strong> {trt.title}
                            </span>
                            <span class="font-semibold text-stone-600">
                              {trt.price.toFixed(2)} €
                            </span>
                          </button>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>

                <div class="mt-3 space-y-2">
                  <Show
                    when={includedTreatments().length > 0}
                    fallback={
                      <p class="text-xs text-stone-400">Sin tratamientos vinculados (bono de crédito).</p>
                    }
                  >
                    <For each={includedTreatments()}>
                      {(item) => {
                        const trt = () => treatments().find((t) => t.id === item.id);
                        return (
                          <div class="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2">
                            <div class="min-w-0 text-xs">
                              <span class="font-semibold text-stone-900">
                                {trt() ? `${trt()!.type}: ${trt()!.title}` : item.id}
                              </span>
                            </div>
                            <div class="flex shrink-0 items-center gap-2">
                              <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
                                <button
                                  type="button"
                                  onClick={() => updateTreatmentQty(item.id, -1)}
                                  class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
                                >
                                  −
                                </button>
                                <span class="min-w-8 text-center text-xs font-semibold">
                                  {item.quantity}x
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateTreatmentQty(item.id, 1)}
                                  class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeTreatment(item.id)}
                                class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-xs text-rose-700 hover:bg-rose-50"
                              >
                                Quitar
                              </button>
                            </div>
                          </div>
                        );
                      }}
                    </For>
                  </Show>
                </div>
              </section>

              <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <RichTextEditor
                  id="bonus-description"
                  label="Descripción"
                  value={description()}
                  onChange={setDescription}
                />
              </section>
            </Show>

            <Show when={saveError()}>
              {(err) => (
                <div
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
                >
                  {err()}
                </div>
              )}
            </Show>

            <Show when={saveSuccess()}>
              {(msg) => (
                <div
                  role="status"
                  class="rounded-xl border border-[#56ab29]/30 bg-[#f2f9ee] px-4 py-2.5 text-xs font-medium text-[#36671b]"
                >
                  {msg()}
                </div>
              )}
            </Show>

            <div class="flex justify-end">
              <button
                type="submit"
                disabled={saving()}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:opacity-50"
              >
                {saving() ? "Guardando..." : isCreating() ? "Crear bono" : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      }
    />
  );
}
