import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  desktopClientCreateInputSchema,
  type DesktopClientSummary,
  type DesktopPendingOnlineGift,
} from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { formatCurrencyEur } from "./cashDateUtils";
import { formatClientPhone } from "./ClientSearchRail";
import { DesktopModal } from "./DesktopModal";

export interface ConvertGiftToClientModalProps {
  open: boolean;
  gift: DesktopPendingOnlineGift | null;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onConverted: (targetClientId: string) => void;
}

/**
 * Modal for converting an online gift into active bonus(es) for either an existing client
 * or a newly created client.
 */
export function ConvertGiftToClientModal(props: ConvertGiftToClientModalProps) {
  const [tab, setTab] = createSignal<"existing" | "new">("existing");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  // Existing client tab state
  const [search, setSearch] = createSignal("");
  const [results, setResults] = createSignal<DesktopClientSummary[]>([]);
  const [selected, setSelected] = createSignal<DesktopClientSummary | null>(null);
  const [loadingClients, setLoadingClients] = createSignal(false);

  // New client tab state
  const [name, setName] = createSignal("");
  const [surname, setSurname] = createSignal("");
  const [tel, setTel] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [notes, setNotes] = createSignal("");

  const loadClients = async (query: string) => {
    setLoadingClients(true);
    try {
      const res = await props.desktopClient.clients.list.query({
        offset: 0,
        limit: 30,
        ...(query.trim() ? { search: query.trim() } : {}),
      });
      setResults(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes.");
    } finally {
      setLoadingClients(false);
    }
  };

  createEffect(() => {
    if (!props.open) return;
    setTab("existing");
    setError(null);
    setBusy(false);
    setSearch("");
    setSelected(null);
    setName(props.gift?.recipientName ?? "");
    setSurname("");
    setTel("");
    setEmail("");
    setNotes("");
    void loadClients("");
  });

  const convertForClientId = async (targetClientId: string) => {
    const gift = props.gift;
    if (!gift) return;
    await props.desktopClient.orders.convertGiftToBonus.mutate({
      orderId: gift.orderId,
      giftId: gift.giftId,
      targetClientId,
    });
    props.onConverted(targetClientId);
  };

  const handleConfirmExisting = async () => {
    const client = selected();
    if (!client || busy()) return;
    setBusy(true);
    setError(null);
    try {
      await convertForClientId(client.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo convertir el regalo en bono.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAndConvert = async (event: SubmitEvent) => {
    event.preventDefault();
    if (busy()) return;
    if (!name().trim()) {
      setError("El nombre del cliente es obligatorio.");
      return;
    }

    const parsed = desktopClientCreateInputSchema.safeParse({
      name: name().trim(),
      surname: surname().trim(),
      tel: tel().trim(),
      email: email().trim(),
      notes: notes().trim(),
      wantsNewsletter: true,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Revisa los datos del cliente.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const created = await props.desktopClient.clients.create.mutate(parsed.data);
      await convertForClientId(created.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo crear el cliente o convertir el regalo.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <DesktopModal
      open={props.open}
      titleId="convert-gift-client-title"
      title="Convertir en bono para cliente"
      subtitle={props.gift ? `Para: ${props.gift.recipientName}` : undefined}
      busy={busy()}
      maxWidthClass="max-w-lg"
      onClose={() => props.onClose()}
    >
      <div class="space-y-4 p-5">
        {/* Gift content summary */}
        <Show when={props.gift}>
          {(gift) => (
            <div class="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
              <div class="space-y-1">
                <For each={gift().items}>
                  {(item) => (
                    <div class="flex items-baseline gap-1.5">
                      <span class="font-semibold text-[#36671b]">{item.count} ×</span>
                      <Show when={item.type}>
                        {(type) => <span class="text-stone-500">{type()}:</span>}
                      </Show>
                      <span class="font-medium text-stone-900">{item.title}</span>
                    </div>
                  )}
                </For>
                <Show when={gift().creditAmountEur > 0}>
                  <div class="flex items-baseline gap-1.5">
                    <span class="font-semibold text-[#36671b]">Tarjeta crédito:</span>
                    <span class="font-semibold text-stone-900">
                      {formatCurrencyEur(gift().creditAmountEur)}
                    </span>
                  </div>
                </Show>
              </div>
            </div>
          )}
        </Show>

        {/* Tab switcher */}
        <div role="tablist" class="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab() === "existing"}
            onClick={() => {
              setTab("existing");
              setError(null);
            }}
            class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab() === "existing"
                ? "bg-white text-stone-900 shadow-2xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            Cliente existente
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab() === "new"}
            onClick={() => {
              setTab("new");
              setError(null);
            }}
            class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab() === "new"
                ? "bg-white text-stone-900 shadow-2xs"
                : "text-stone-500 hover:text-stone-800"
            }`}
          >
            Nuevo cliente
          </button>
        </div>

        <Show when={error()}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        {/* Existing client tab */}
        <Show when={tab() === "existing"}>
          <div class="space-y-3">
            <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-700">
              Seleccionado:{" "}
              <strong class="text-stone-900">
                {selected() ? `${selected()!.name} ${selected()!.surname}`.trim() : "NINGUNO"}
              </strong>
            </div>

            <input
              type="text"
              aria-label="Buscar cliente destinatario"
              placeholder="Buscar cliente por nombre, teléfono o email..."
              value={search()}
              onInput={(e) => {
                const val = e.currentTarget.value;
                setSearch(val);
                void loadClients(val);
              }}
              class="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
            />

            <div class="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-stone-200 p-1.5">
              <Show
                when={!loadingClients()}
                fallback={<p class="p-2 text-xs text-stone-500">Buscando...</p>}
              >
                <Show
                  when={results().length > 0}
                  fallback={<p class="p-2 text-xs text-stone-500">Sin resultados.</p>}
                >
                  <For each={results()}>
                    {(cli) => (
                      <button
                        type="button"
                        onClick={() => setSelected(cli)}
                        class={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition ${
                          selected()?.id === cli.id
                            ? "bg-[#111111] text-white"
                            : "text-stone-800 hover:bg-stone-100"
                        }`}
                      >
                        <span class="truncate font-medium">
                          {`${cli.name} ${cli.surname}`.trim() || cli.email || cli.id}
                        </span>
                        <span
                          class={`ml-2 shrink-0 text-[11px] ${
                            selected()?.id === cli.id ? "text-stone-300" : "text-stone-500"
                          }`}
                        >
                          {formatClientPhone(cli.tel) || cli.email}
                        </span>
                      </button>
                    )}
                  </For>
                </Show>
              </Show>
            </div>

            <div class="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy()}
                onClick={() => props.onClose()}
                class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy() || !selected()}
                onClick={() => void handleConfirmExisting()}
                class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy() ? "Convirtiendo..." : "Confirmar"}
              </button>
            </div>
          </div>
        </Show>

        {/* New client tab */}
        <Show when={tab() === "new"}>
          <form onSubmit={(e) => void handleCreateAndConvert(e)} class="space-y-3">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label for="gift-new-client-name" class="block text-xs font-medium text-stone-700">
                  Nombre *
                </label>
                <input
                  id="gift-new-client-name"
                  type="text"
                  value={name()}
                  onInput={(e) => setName(e.currentTarget.value)}
                  class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>
              <div>
                <label
                  for="gift-new-client-surname"
                  class="block text-xs font-medium text-stone-700"
                >
                  Apellidos
                </label>
                <input
                  id="gift-new-client-surname"
                  type="text"
                  value={surname()}
                  onInput={(e) => setSurname(e.currentTarget.value)}
                  class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label for="gift-new-client-tel" class="block text-xs font-medium text-stone-700">
                  Teléfono
                </label>
                <input
                  id="gift-new-client-tel"
                  type="tel"
                  value={tel()}
                  onInput={(e) => setTel(e.currentTarget.value)}
                  class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>
              <div>
                <label for="gift-new-client-email" class="block text-xs font-medium text-stone-700">
                  Email
                </label>
                <input
                  id="gift-new-client-email"
                  type="email"
                  value={email()}
                  onInput={(e) => setEmail(e.currentTarget.value)}
                  class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label for="gift-new-client-notes" class="block text-xs font-medium text-stone-700">
                Notas
              </label>
              <textarea
                id="gift-new-client-notes"
                rows={2}
                value={notes()}
                onInput={(e) => setNotes(e.currentTarget.value)}
                class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
            </div>

            <div class="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy()}
                onClick={() => props.onClose()}
                class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy()}
                class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy() ? "Guardando..." : "Crear y convertir"}
              </button>
            </div>
          </form>
        </Show>
      </div>
    </DesktopModal>
  );
}
