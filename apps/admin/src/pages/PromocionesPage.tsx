import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminPromotionDetail, AdminPromotionTargetOption } from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { LocaleTabs, type AdminEditorLocale } from "../components/shared/LocaleTabs";
import { MediaImageUploader } from "../components/shared/MediaImageUploader";
import { RichTextEditor } from "../components/shared/RichTextEditor";

export interface PromocionesPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

const NEW_ID = "__new__";

function todayIsoMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function PromocionesPage(props: PromocionesPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [promotions, setPromotions] = createSignal<AdminPromotionDetail[]>([]);
  const [targets, setTargets] = createSignal<AdminPromotionTargetOption[]>([]);

  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [statusFilter, setStatusFilter] = createSignal<"all" | "active" | "expired">("all");

  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [title, setTitle] = createSignal("");
  const [fromDate, setFromDate] = createSignal(todayIsoMadrid());
  const [toDate, setToDate] = createSignal(todayIsoMadrid());
  const [operator, setOperator] = createSignal<"and" | "or">("and");
  const [discounts, setDiscounts] = createSignal<AdminPromotionDetail["discounts"]>([]);
  const [targetSearch, setTargetSearch] = createSignal("");
  const [photo, setPhoto] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedId() === NEW_ID);
  const selectedPromo = createMemo(() =>
    isCreating() ? null : promotions().find((p) => p.id === selectedId()) ?? null,
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedPromo()));
  const hasEnglishContent = createMemo(() =>
    Boolean(enTitle().trim() || enDescription().trim()),
  );

  const nowMs = Date.now();

  const filteredPromotions = createMemo(() => {
    const q = search().trim().toLowerCase();
    const filter = statusFilter();
    return promotions().filter((p) => {
      if (filter === "active" && (p.from > nowMs || p.to < nowMs)) return false;
      if (filter === "expired" && p.to >= nowMs) return false;
      if (!q) return true;
      return p.title.toLowerCase().includes(q) || p.id.toLowerCase().includes(q);
    });
  });

  const filteredTargetOptions = createMemo(() => {
    const q = targetSearch().trim().toLowerCase();
    const chosen = new Set(discounts().map((d) => d.id));
    return targets()
      .filter((t) => !chosen.has(t.id))
      .filter((t) =>
        !q
          ? true
          : t.label.toLowerCase().includes(q) ||
            t.groupLabel.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q),
      )
      .slice(0, 30);
  });

  const estimatedTotal = createMemo(() => {
    const allTargets = targets();
    return discounts().reduce((sum, rule) => {
      const target = allTargets.find((t) => t.id === rule.id);
      if (!target) return sum;
      return sum + target.price * rule.quantity * rule.multiplier;
    }, 0);
  });

  const hydrateForm = (promo: AdminPromotionDetail | null) => {
    const today = todayIsoMadrid();
    setLocale("es");
    setTitle(promo?.title ?? "");
    setFromDate(promo?.fromDate ?? today);
    setToDate(promo?.toDate ?? today);
    const op = promo?.discounts[0]?.operator ?? "and";
    setOperator(op);
    setDiscounts(promo ? promo.discounts.map((d) => ({ ...d })) : []);
    setTargetSearch("");
    setPhoto(promo?.photo ?? "");
    setDescription(promo?.description ?? "");
    setEnTitle(promo?.translations?.en.title ?? "");
    setEnDescription(promo?.translations?.en.description ?? "");
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  const selectPromo = (promo: AdminPromotionDetail) => {
    setSelectedId(promo.id);
    hydrateForm(promo);
  };

  const startNew = () => {
    setSelectedId(NEW_ID);
    hydrateForm(null);
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await props.adminClient.promotions.list.query();
      setPromotions(res.promotions);
      setTargets(res.targets);
      const current = selectedId();
      if (current && current !== NEW_ID) {
        const found = res.promotions.find((p) => p.id === current) ?? res.promotions[0] ?? null;
        if (found) selectPromo(found);
        else setSelectedId(null);
      } else if (!current && res.promotions[0]) {
        selectPromo(res.promotions[0]);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudieron cargar las promociones.",
      );
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadData();
  });

  const handleOperatorChange = (nextOp: "and" | "or") => {
    setOperator(nextOp);
    setDiscounts((prev) => prev.map((d) => ({ ...d, operator: nextOp })));
  };

  const addDiscountTarget = (id: string) => {
    setDiscounts((prev) =>
      prev.some((d) => d.id === id)
        ? prev
        : [...prev, { id, quantity: 1, multiplier: 1, operator: operator() }],
    );
    setTargetSearch("");
  };

  const updateDiscountMultiplier = (id: string, percentValue: number) => {
    const safe = Number.isFinite(percentValue) ? Math.max(0, percentValue) / 100 : 1;
    setDiscounts((prev) => prev.map((d) => (d.id === id ? { ...d, multiplier: safe } : d)));
  };

  const updateDiscountQty = (id: string, delta: number) => {
    setDiscounts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, quantity: Math.max(1, d.quantity + delta) } : d)),
    );
  };

  const removeDiscount = (id: string) => {
    setDiscounts((prev) => prev.filter((d) => d.id !== id));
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
      photo: photo().trim(),
      fromDate: fromDate(),
      toDate: toDate(),
      discounts: discounts().map((d) => ({ ...d, operator: operator() })),
    };

    try {
      if (isCreating()) {
        const created = await props.adminClient.promotions.create.mutate(payload);
        setPromotions((prev) => [created, ...prev].sort((a, b) => b.from - a.from));
        selectPromo(created);
        setSaveSuccess("Promoción creada correctamente.");
      } else {
        const current = selectedPromo();
        if (!current) return;
        const updated = await props.adminClient.promotions.update.mutate({
          id: current.id,
          ...payload,
        });
        setPromotions((prev) =>
          prev
            .map((p) => (p.id === updated.id ? updated : p))
            .sort((a, b) => b.from - a.from),
        );
        hydrateForm(updated);
        setSaveSuccess("Promoción actualizada correctamente.");
      }
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo guardar la promoción.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = selectedPromo();
    if (!current) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await props.adminClient.promotions.delete.mutate({ id: current.id });
      const remaining = promotions().filter((p) => p.id !== current.id);
      setPromotions(remaining);
      setConfirmDelete(false);
      if (remaining[0]) selectPromo(remaining[0]);
      else setSelectedId(null);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "No se pudo eliminar la promoción.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <CatalogMasterDetailLayout
      hasSelection={hasSelection()}
      onClearSelection={() => setSelectedId(null)}
      sidebar={
        <div class="flex h-full min-h-0 flex-col">
          <div class="space-y-2.5 border-b border-stone-200 p-4">
            <div class="flex items-center justify-between gap-2">
              <h1 class="text-base font-bold text-stone-900">Promociones</h1>
              <button
                type="button"
                onClick={startNew}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
              >
                + Nueva
              </button>
            </div>
            <input
              type="text"
              value={search()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              placeholder="Buscar promoción..."
              class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
            />
            <div class="flex gap-1">
              <For each={["all", "active", "expired"] as const}>
                {(st) => (
                  <button
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    class={`flex-1 cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                      statusFilter() === st
                        ? "bg-[#111111] text-white"
                        : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                    }`}
                  >
                    {st === "all" ? "Todas" : st === "active" ? "Activas" : "Caducadas"}
                  </button>
                )}
              </For>
            </div>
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
              fallback={<p class="p-4 text-xs text-stone-500">Cargando promociones...</p>}
            >
              <div class="space-y-1">
                <For each={filteredPromotions()}>
                  {(promo) => {
                    const isSelected = () => selectedId() === promo.id;
                    const badge = () => {
                      if (promo.to < nowMs) return { text: "Caducada", cls: "bg-stone-200 text-stone-600" };
                      if (promo.from > nowMs) return { text: "Próxima", cls: "bg-sky-100 text-sky-700" };
                      return { text: "Activa", cls: "bg-[#56ab29]/15 text-[#36671b]" };
                    };
                    return (
                      <button
                        type="button"
                        onClick={() => selectPromo(promo)}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected()
                            ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                            : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                        }`}
                      >
                        <div class="min-w-0">
                          <div class="truncate text-xs font-semibold text-stone-900">
                            {promo.title}
                          </div>
                          <div class="truncate text-[11px] text-stone-500">
                            {promo.fromDate} → {promo.toDate}
                          </div>
                        </div>
                        <span
                          class={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold ${badge().cls}`}
                        >
                          {badge().text}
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
          Selecciona una promoción o crea una nueva.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-lg font-bold text-stone-900">
                {isCreating() ? "Nueva promoción" : selectedPromo()?.title}
              </h2>
              <Show when={!isCreating() && selectedPromo()}>
                {(p) => (
                  <p class="text-xs text-stone-500">
                    Identificador: <span class="font-mono">{p().id}</span>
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
              <Show when={!isCreating() && selectedPromo()}>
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
                      for="promo-en-title"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Title (EN)
                    </label>
                    <input
                      id="promo-en-title"
                      type="text"
                      value={enTitle()}
                      onInput={(e) => setEnTitle(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                    />
                  </div>
                  <RichTextEditor
                    id="promo-en-description"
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
                    for="promo-title"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Título *
                  </label>
                  <input
                    id="promo-title"
                    type="text"
                    required
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    for="promo-from"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Válida desde *
                  </label>
                  <input
                    id="promo-from"
                    type="date"
                    required
                    value={fromDate()}
                    onInput={(e) => setFromDate(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    for="promo-to"
                    class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                  >
                    Válida hasta *
                  </label>
                  <input
                    id="promo-to"
                    type="date"
                    required
                    value={toDate()}
                    onInput={(e) => setToDate(e.currentTarget.value)}
                    class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm"
                  />
                </div>
              </section>

              <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 class="text-sm font-semibold text-stone-900">Descuentos e ítems incluidos</h3>
                    <p class="text-xs text-stone-500">
                      El porcentaje indica el precio final a cobrar (ej. 80% = 20% de descuento).
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    <label
                      for="promo-operator"
                      class="text-xs font-semibold text-stone-600 uppercase"
                    >
                      Operador:
                    </label>
                    <select
                      id="promo-operator"
                      value={operator()}
                      onChange={(e) =>
                        handleOperatorChange(e.currentTarget.value === "or" ? "or" : "and")
                      }
                      class="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-semibold uppercase"
                    >
                      <option value="and">AND (pack combinado)</option>
                      <option value="or">OR (individual)</option>
                    </select>
                  </div>
                </div>

                <div class="mt-3">
                  <input
                    type="text"
                    value={targetSearch()}
                    onInput={(e) => setTargetSearch(e.currentTarget.value)}
                    placeholder="Buscar tratamiento, producto o bono..."
                    class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                  />
                  <Show when={targetSearch().trim().length > 0}>
                    <div class="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-sm">
                      <For each={filteredTargetOptions()}>
                        {(t) => (
                          <button
                            type="button"
                            onClick={() => addDiscountTarget(t.id)}
                            class="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#f2f9ee]"
                          >
                            <span>
                              <span class="mr-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600">
                                {t.groupLabel}
                              </span>
                              {t.label}
                            </span>
                            <span class="font-semibold text-stone-600">
                              {t.price.toFixed(2)} €
                            </span>
                          </button>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>

                <Show when={operator() === "and" && discounts().length > 0}>
                  <div class="mt-3 flex justify-end text-xs font-semibold text-stone-700">
                    Precio total estimado:{" "}
                    <span class="ml-1 text-[#36671b]">{estimatedTotal().toFixed(2)} €</span>
                  </div>
                </Show>

                <div class="mt-3 space-y-2">
                  <Show
                    when={discounts().length > 0}
                    fallback={
                      <p class="text-xs text-stone-400">
                        Sin ítems añadidos a esta promoción.
                      </p>
                    }
                  >
                    <For each={discounts()}>
                      {(rule) => {
                        const target = () => targets().find((t) => t.id === rule.id);
                        return (
                          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2">
                            <div class="min-w-0 flex-1 text-xs">
                              <span class="font-semibold text-stone-900">
                                {target()?.label ?? rule.id}
                              </span>
                              <Show when={target()}>
                                {(t) => (
                                  <span class="ml-1.5 text-[11px] text-stone-500">
                                    ({(t().price * rule.multiplier).toFixed(2)} € / ud.)
                                  </span>
                                )}
                              </Show>
                            </div>
                            <div class="flex items-center gap-2">
                              <label class="inline-flex items-center gap-1 text-xs text-stone-600">
                                <span>%</span>
                                <input
                                  aria-label={`Porcentaje para ${target()?.label ?? rule.id}`}
                                  type="number"
                                  min="0"
                                  max="1000"
                                  step="1"
                                  value={Math.round(rule.multiplier * 100)}
                                  onInput={(e) =>
                                    updateDiscountMultiplier(rule.id, Number(e.currentTarget.value))
                                  }
                                  class="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-right text-xs font-semibold"
                                />
                              </label>
                              <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
                                <button
                                  type="button"
                                  onClick={() => updateDiscountQty(rule.id, -1)}
                                  class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
                                >
                                  −
                                </button>
                                <span class="min-w-7 text-center text-xs font-semibold">
                                  {rule.quantity}x
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateDiscountQty(rule.id, 1)}
                                  class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeDiscount(rule.id)}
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

              <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <RichTextEditor
                  id="promo-description"
                  label="Descripción"
                  value={description()}
                  onChange={setDescription}
                />
                <MediaImageUploader
                  label="Foto de la promoción"
                  folder="promotions"
                  value={photo()}
                  apiBaseUrl={props.apiBaseUrl}
                  getBearerToken={props.getBearerToken}
                  onChange={setPhoto}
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
                {saving() ? "Guardando..." : isCreating() ? "Crear promoción" : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      }
    />
  );
}
