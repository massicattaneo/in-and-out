import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBbvaEntry } from "@in-and-out/domain";
import { createSignal } from "solid-js";
import {
  buildUpdateBbvaTaxPayload,
  createEmptyTaxDraft,
  createTaxDraftFromEntry,
  type BbvaTaxDraft,
} from "./bbvaEntryFilters";

export interface BbvaEntryEditorContext {
  getAdminClient: () => AdminApiClient;
  onEntryUpdated: (updated: AdminBbvaEntry) => void;
  setActionError: (message: string | null) => void;
}

interface EntryMutationRequest {
  entryId: string;
  fallbackMessage: string;
  onSuccess?: () => void;
  mutate: () => Promise<AdminBbvaEntry>;
}

function createEntryMutationRunner(
  ctx: BbvaEntryEditorContext,
  savingId: () => string | null,
  setSavingId: (id: string | null) => void,
) {
  return async (req: EntryMutationRequest): Promise<void> => {
    if (savingId() === req.entryId) return;
    setSavingId(req.entryId);
    ctx.setActionError(null);
    try {
      const updated = await req.mutate();
      ctx.onEntryUpdated(updated);
      req.onSuccess?.();
    } catch (err) {
      ctx.setActionError(err instanceof Error ? err.message : req.fallbackMessage);
    } finally {
      setSavingId(null);
    }
  };
}

export function createBbvaEntryEditor(ctx: BbvaEntryEditorContext) {
  const [savingId, setSavingId] = createSignal<string | null>(null);
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [draft, setDraft] = createSignal<BbvaTaxDraft>(createEmptyTaxDraft());
  const runMutation = createEntryMutationRunner(ctx, savingId, setSavingId);
  const closeEditor = () => setEditingId(null);

  const openEditor = (entry: AdminBbvaEntry) => {
    if (editingId() === entry.id) {
      closeEditor();
      return;
    }
    setEditingId(entry.id);
    setDraft(createTaxDraftFromEntry(entry));
  };

  const updateDraft = (patch: Partial<BbvaTaxDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleToggleReconciled = (entry: AdminBbvaEntry) =>
    void runMutation({
      entryId: entry.id,
      fallbackMessage: "No se pudo guardar el estado conciliado.",
      mutate: () =>
        ctx.getAdminClient().finance.updateBbvaTax.mutate({
          id: entry.id,
          reconciled: !entry.reconciled,
        }),
    });

  const handleSaveTax = (entry: AdminBbvaEntry) =>
    void runMutation({
      entryId: entry.id,
      fallbackMessage: "No se pudo guardar la clasificación del gasto.",
      onSuccess: closeEditor,
      mutate: () =>
        ctx
          .getAdminClient()
          .finance.updateBbvaTax.mutate(buildUpdateBbvaTaxPayload(entry, draft())),
    });

  const handleResetAuto = (entry: AdminBbvaEntry) =>
    void runMutation({
      entryId: entry.id,
      fallbackMessage: "No se pudo restaurar el cálculo automático.",
      onSuccess: closeEditor,
      mutate: () =>
        ctx.getAdminClient().finance.updateBbvaTax.mutate({ id: entry.id, resetToAuto: true }),
    });

  return {
    savingId,
    editingId,
    draft,
    openEditor,
    updateDraft,
    closeEditor,
    handleToggleReconciled,
    handleSaveTax,
    handleResetAuto,
  };
}
