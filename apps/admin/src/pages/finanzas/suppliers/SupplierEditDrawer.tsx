import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminSupplierListItem,
  AdminUpsertSupplierInput,
  InvoiceRequestRecord,
  SupplierPreferredChannel,
} from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import { formatShortDate } from "../reconciliation/reconciliationPresentation";
import { SupplierEditFields, type SupplierFormBindings } from "./SupplierEditFields";
import { DrawerMergeSupplierSection } from "./SupplierMergeControls";
import { REQUEST_CHANNEL_LABELS } from "./supplierPresentation";

export interface SupplierEditDrawerProps {
  supplier: AdminSupplierListItem | "new" | null;
  allSuppliers: readonly AdminSupplierListItem[];
  adminClient: AdminApiClient;
  saving: boolean;
  merging: boolean;
  aiAvailable: boolean;
  enriching: boolean;
  onClose: () => void;
  onSave: (input: AdminUpsertSupplierInput) => Promise<boolean>;
  onDelete: (id: string) => void;
  onMergeIntoSupplier: (targetId: string, sourceIds: string[]) => Promise<boolean>;
  onEnrichFromInvoices: (supplier: AdminSupplierListItem) => void;
}

function SupplierRequestHistorySection(props: { history: readonly InvoiceRequestRecord[] }) {
  return (
    <Show when={props.history.length > 0}>
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
        <p class="text-xs font-bold text-stone-800">
          Historial de solicitudes ({props.history.length})
        </p>
        <ul class="mt-2 space-y-1.5">
          <For each={props.history.slice(0, 8)}>
            {(req) => (
              <li class="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] ring-1 ring-stone-200/70">
                <div class="min-w-0">
                  <p class="truncate font-semibold text-stone-800">
                    {formatShortDate(req.sentAt)} · {REQUEST_CHANNEL_LABELS[req.channel]} ·{" "}
                    {req.recipient}
                  </p>
                  <p class="text-[10px] text-stone-500">
                    {req.reminderNumber > 1 ? `${req.reminderNumber}º aviso` : "1ª solicitud"} ·{" "}
                    {req.bbvaEntryIds.length}{" "}
                    {req.bbvaEntryIds.length === 1 ? "pago" : "pagos"}
                  </p>
                </div>
                <span class="shrink-0 font-bold text-stone-900 tabular-nums">
                  {formatEuro(req.totalMissingEur)}
                </span>
              </li>
            )}
          </For>
        </ul>
      </div>
    </Show>
  );
}

function createSupplierFormSignals(): SupplierFormBindings & {
  hydrate: (s: AdminSupplierListItem | "new") => void;
  toUpsertInput: (existing: AdminSupplierListItem | null) => AdminUpsertSupplierInput;
} {
  const [name, setName] = createSignal("");
  const [nif, setNif] = createSignal("");
  const [billingEmail, setBillingEmail] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [whatsapp, setWhatsapp] = createSignal("");
  const [website, setWebsite] = createSignal("");
  const [preferredChannel, setPreferredChannel] = createSignal<SupplierPreferredChannel>("email");
  const [notes, setNotes] = createSignal("");

  const hydrate = (s: AdminSupplierListItem | "new") => {
    if (s === "new") {
      setName("");
      setNif("");
      setBillingEmail("");
      setPhone("");
      setWhatsapp("");
      setWebsite("");
      setPreferredChannel("email");
      setNotes("");
      return;
    }
    setName(s.name);
    setNif(s.nif ?? "");
    setBillingEmail(s.billingEmail ?? "");
    setPhone(s.phone ?? "");
    setWhatsapp(s.whatsapp ?? "");
    setWebsite(s.website ?? "");
    setPreferredChannel(s.preferredChannel);
    setNotes(s.notes ?? "");
  };

  const toUpsertInput = (existing: AdminSupplierListItem | null): AdminUpsertSupplierInput => ({
    id: existing?.id,
    supplierKey: existing?.supplierKey,
    name: name().trim(),
    nif: nif().trim() || null,
    billingEmail: billingEmail().trim() || null,
    phone: phone().trim() || null,
    whatsapp: whatsapp().trim() || null,
    website: website().trim() || null,
    preferredChannel: preferredChannel(),
    notes: notes().trim() || null,
  });

  return {
    name,
    setName,
    nif,
    setNif,
    billingEmail,
    setBillingEmail,
    phone,
    setPhone,
    whatsapp,
    setWhatsapp,
    website,
    setWebsite,
    preferredChannel,
    setPreferredChannel,
    notes,
    setNotes,
    hydrate,
    toUpsertInput,
  };
}

export function SupplierEditDrawer(props: SupplierEditDrawerProps) {
  const form = createSupplierFormSignals();
  const [history, setHistory] = createSignal<InvoiceRequestRecord[]>([]);

  const existingSupplier = () =>
    props.supplier && props.supplier !== "new" ? props.supplier : null;

  createEffect(() => {
    const s = props.supplier;
    if (!s) return;
    form.hydrate(s);
    if (s === "new") {
      setHistory([]);
      return;
    }
    void props.adminClient.finance.suppliers.requestHistory
      .query({ supplierKey: s.supplierKey })
      .then((res) => setHistory(res.items))
      .catch(() => setHistory([]));
  });

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (!form.name().trim()) return;
    void props.onSave(form.toUpsertInput(existingSupplier()));
  };

  return (
    <Show when={props.supplier}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Editar proveedor"
        class="fixed inset-0 z-50 flex justify-end bg-stone-950/40 backdrop-blur-[1px]"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <form
          onSubmit={handleSubmit}
          class="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
        >
          <div class="flex items-center justify-between gap-2 border-b border-stone-200 px-5 py-3.5">
            <h2 class="text-sm font-bold text-stone-950">
              {existingSupplier() ? existingSupplier()!.name : "Nuevo proveedor"}
            </h2>
            <button
              type="button"
              onClick={() => props.onClose()}
              class="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-stone-500 hover:bg-stone-100"
            >
              Cerrar
            </button>
          </div>

          <div class="flex-1 space-y-3 overflow-y-auto p-5 text-xs">
            <SupplierEditFields form={form} />
            <Show when={existingSupplier()}>
              {(sup) => (
                <DrawerMergeSupplierSection
                  currentSupplier={sup()}
                  allSuppliers={props.allSuppliers}
                  merging={props.merging}
                  onMergeIntoCurrent={(sourceId) =>
                    void props.onMergeIntoSupplier(sup().id, [sourceId])
                  }
                />
              )}
            </Show>
            <SupplierRequestHistorySection history={history()} />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3">
            <Show when={existingSupplier()} fallback={<span />}>
              {(sup) => (
                <button
                  type="button"
                  disabled={props.saving}
                  onClick={() => props.onDelete(sup().id)}
                  class="cursor-pointer rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  Eliminar
                </button>
              )}
            </Show>
            <div class="flex items-center gap-2">
              <Show when={existingSupplier()}>
                <button
                  type="button"
                  disabled={props.enriching}
                  onClick={() => props.onEnrichFromInvoices(existingSupplier()!)}
                  class="cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {props.enriching ? "Buscando..." : "Extraer de facturas"}
                </button>
              </Show>
              <button
                type="submit"
                disabled={props.saving}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#499322] disabled:opacity-50"
              >
                {props.saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Show>
  );
}
