import type { AdminApiClient } from "@in-and-out/api-client";
import {
  BBVA_EXPENSE_CATEGORIES,
  BBVA_VAT_PROFILES,
  type AdminVatRule,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
} from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { EXPENSE_CATEGORY_META, VAT_PROFILE_META } from "./quarterUtils";

export interface VatRulesModalProps {
  open: boolean;
  initialPattern?: string;
  adminClient: AdminApiClient;
  onClose: () => void;
  onRulesChanged: () => void;
}

interface VatRuleCreateFormProps {
  pattern: string;
  vatProfile: BbvaVatProfile;
  expenseCategory: BbvaExpenseCategory | "";
  label: string;
  saving: boolean;
  onPatternInput: (value: string) => void;
  onVatProfileChange: (value: BbvaVatProfile) => void;
  onExpenseCategoryChange: (value: BbvaExpenseCategory | "") => void;
  onLabelInput: (value: string) => void;
  onSubmit: (event: Event) => void;
}

function VatRuleCreateForm(props: VatRuleCreateFormProps) {
  return (
    <form
      onSubmit={(e) => props.onSubmit(e)}
      class="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3 sm:grid-cols-12"
    >
      <div class="sm:col-span-6">
        <label for="vat-rule-pattern" class="block text-[11px] font-medium text-stone-600">
          Texto / Patrón BBVA
        </label>
        <input
          id="vat-rule-pattern"
          type="text"
          required
          minLength={2}
          placeholder="Ej: ASESORIA GENERAL"
          value={props.pattern}
          onInput={(e) => props.onPatternInput(e.currentTarget.value)}
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div class="sm:col-span-6">
        <label for="vat-rule-profile" class="block text-[11px] font-medium text-stone-600">
          Perfil IVA
        </label>
        <select
          id="vat-rule-profile"
          value={props.vatProfile}
          onChange={(e) => props.onVatProfileChange(e.currentTarget.value as BbvaVatProfile)}
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        >
          <For each={BBVA_VAT_PROFILES}>
            {(profile) => <option value={profile}>{VAT_PROFILE_META[profile].label}</option>}
          </For>
        </select>
      </div>

      <div class="sm:col-span-6">
        <label for="vat-rule-category" class="block text-[11px] font-medium text-stone-600">
          Tipo de gasto (opcional)
        </label>
        <select
          id="vat-rule-category"
          value={props.expenseCategory}
          onChange={(e) =>
            props.onExpenseCategoryChange(e.currentTarget.value as BbvaExpenseCategory | "")
          }
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        >
          <option value="">Automático</option>
          <For each={BBVA_EXPENSE_CATEGORIES}>
            {(cat) => <option value={cat}>{EXPENSE_CATEGORY_META[cat].label}</option>}
          </For>
        </select>
      </div>

      <div class="sm:col-span-6">
        <label for="vat-rule-label" class="block text-[11px] font-medium text-stone-600">
          Etiqueta (opcional)
        </label>
        <div class="mt-1 flex gap-1.5">
          <input
            id="vat-rule-label"
            type="text"
            placeholder="Ej: Gestoría"
            value={props.label}
            onInput={(e) => props.onLabelInput(e.currentTarget.value)}
            class="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
          <button
            type="submit"
            disabled={props.saving || props.pattern.trim().length < 2}
            class="shrink-0 cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            Añadir
          </button>
        </div>
      </div>
    </form>
  );
}

interface VatRulesListProps {
  rules: readonly AdminVatRule[];
  loading: boolean;
  saving: boolean;
  onDeleteRule: (id: string) => void;
}

function VatRulesList(props: VatRulesListProps) {
  return (
    <div class="mt-3 min-h-0 flex-1 divide-y divide-stone-100 overflow-y-auto pr-1">
      <Show
        when={!props.loading}
        fallback={<div class="py-8 text-center text-xs text-stone-400">Cargando reglas...</div>}
      >
        <For each={props.rules}>
          {(rule) => {
            const meta = () => VAT_PROFILE_META[rule.vatProfile];
            return (
              <div class="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <code class="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] text-stone-800">
                      {rule.pattern}
                    </code>
                    <span
                      class={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${meta().badgeClass}`}
                    >
                      {meta().shortLabel}
                    </span>
                    <Show when={rule.expenseCategory}>
                      {(cat) => (
                        <span
                          class={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${EXPENSE_CATEGORY_META[cat()].badgeClass}`}
                        >
                          {EXPENSE_CATEGORY_META[cat()].shortLabel}
                        </span>
                      )}
                    </Show>
                    <Show when={rule.isBuiltin}>
                      <span class="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500">
                        Base
                      </span>
                    </Show>
                  </div>
                  <Show when={rule.label}>
                    <p class="mt-0.5 text-[11px] text-stone-500">{rule.label}</p>
                  </Show>
                </div>
                <Show when={!rule.isBuiltin}>
                  <button
                    type="button"
                    disabled={props.saving}
                    onClick={() => props.onDeleteRule(rule.id)}
                    class="cursor-pointer rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    Eliminar
                  </button>
                </Show>
              </div>
            );
          }}
        </For>
      </Show>
    </div>
  );
}

export function VatRulesModal(props: VatRulesModalProps) {
  const [rules, setRules] = createSignal<AdminVatRule[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const [pattern, setPattern] = createSignal("");
  const [label, setLabel] = createSignal("");
  const [vatProfile, setVatProfile] = createSignal<BbvaVatProfile>("standard_21");
  const [expenseCategory, setExpenseCategory] = createSignal<BbvaExpenseCategory | "">("");

  const loadRules = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await props.adminClient.finance.vatRulesList.query();
      setRules(res.rules);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las reglas IVA.");
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (props.open) {
      setPattern(props.initialPattern ?? "");
      setLabel("");
      setVatProfile("standard_21");
      setExpenseCategory("");
      void loadRules();
    }
  });

  const handleCreateRule = async (e: Event) => {
    e.preventDefault();
    if (!pattern().trim() || saving()) return;
    setSaving(true);
    setError(null);
    try {
      await props.adminClient.finance.upsertVatRule.mutate({
        pattern: pattern().trim(),
        vatProfile: vatProfile(),
        expenseCategory: expenseCategory() || null,
        label: label().trim() || undefined,
        priority: 50,
      });
      setPattern("");
      setLabel("");
      setExpenseCategory("");
      await loadRules();
      props.onRulesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la regla.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (saving()) return;
    setSaving(true);
    setError(null);
    try {
      await props.adminClient.finance.deleteVatRule.mutate({ id });
      await loadRules();
      props.onRulesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la regla.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Show when={props.open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Reglas de IVA para proveedores"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      >
        <div class="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white p-5 shadow-xl">
          <div class="flex items-start justify-between gap-3 border-b border-stone-200 pb-3">
            <div>
              <h3 class="text-base font-semibold text-stone-900">Reglas IVA de proveedores</h3>
              <p class="mt-0.5 text-xs text-stone-500">
                Asigna automáticamente el perfil de IVA según el texto de la descripción BBVA. Las
                reglas personalizadas tienen prioridad sobre las reglas base.
              </p>
            </div>
            <button
              type="button"
              onClick={() => props.onClose()}
              class="cursor-pointer rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
            >
              Cerrar
            </button>
          </div>

          <Show when={error()}>
            {(msg) => (
              <p
                role="alert"
                class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {msg()}
              </p>
            )}
          </Show>

          <VatRuleCreateForm
            pattern={pattern()}
            vatProfile={vatProfile()}
            expenseCategory={expenseCategory()}
            label={label()}
            saving={saving()}
            onPatternInput={setPattern}
            onVatProfileChange={setVatProfile}
            onExpenseCategoryChange={setExpenseCategory}
            onLabelInput={setLabel}
            onSubmit={(e) => void handleCreateRule(e)}
          />

          <VatRulesList
            rules={rules()}
            loading={loading()}
            saving={saving()}
            onDeleteRule={(id) => void handleDeleteRule(id)}
          />
        </div>
      </div>
    </Show>
  );
}
