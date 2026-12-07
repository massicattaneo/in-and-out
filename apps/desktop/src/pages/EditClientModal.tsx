import type { DesktopApiClient } from "@in-and-out/api-client";
import { desktopClientUpdateInputSchema, type DesktopClientDetail } from "@in-and-out/domain";
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js";

export interface EditClientModalProps {
  open: boolean;
  client: DesktopClientDetail | null;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onUpdated: (updated: DesktopClientDetail) => void;
}

/** Modal dialog for editing a client's basic profile details from `/clientes/:id`. */
export function EditClientModal(props: EditClientModalProps) {
  const [name, setName] = createSignal("");
  const [surname, setSurname] = createSignal("");
  const [tel, setTel] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [notes, setNotes] = createSignal("");
  const [wantsNewsletter, setWantsNewsletter] = createSignal(false);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  createEffect(() => {
    if (props.open && props.client) {
      setName(props.client.name);
      setSurname(props.client.surname);
      setTel(props.client.tel);
      setEmail(props.client.email);
      setNotes(props.client.notes);
      setWantsNewsletter(props.client.wantsNewsletter);
      setErrorMsg(null);
    }
  });

  const handleClose = () => {
    if (submitting()) return;
    props.onClose();
  };

  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.open && !submitting()) {
        handleClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => document.removeEventListener("keydown", handleKeyDown));
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (submitting() || !props.client) return;

    if (!name().trim()) {
      setErrorMsg("El nombre es obligatorio.");
      return;
    }

    const parsed = desktopClientUpdateInputSchema.safeParse({
      id: props.client.id,
      name: name(),
      surname: surname(),
      tel: tel(),
      email: email(),
      notes: notes(),
      wantsNewsletter: wantsNewsletter(),
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Revisa los datos del cliente.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const updated = await props.desktopClient.clients.update.mutate(parsed.data);
      props.onUpdated(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudieron guardar los cambios.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Show when={props.open && props.client}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-client-modal-title"
      >
        <div
          class="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          aria-hidden="true"
          onClick={handleClose}
        />

        <div class="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between gap-3 bg-[#111111] px-5 py-3.5 text-white">
            <div class="min-w-0">
              <h2 id="edit-client-modal-title" class="text-sm font-semibold tracking-wide">
                Editar cliente
              </h2>
              <p class="truncate text-xs text-stone-400">
                Actualiza los datos de contacto, notas y newsletter.
              </p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              disabled={submitting()}
              onClick={handleClose}
              class="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-stone-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              ✕
            </button>
          </div>

          <form
            class="flex min-h-0 flex-1 flex-col overflow-y-auto p-5"
            onSubmit={(e) => void handleSubmit(e)}
          >
            <div class="space-y-3.5">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label for="edit-client-name" class="block text-xs font-medium text-stone-700">
                    Nombre *
                  </label>
                  <input
                    id="edit-client-name"
                    type="text"
                    maxLength={120}
                    value={name()}
                    onInput={(e) => setName(e.currentTarget.value)}
                    disabled={submitting()}
                    class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
                  />
                </div>

                <div>
                  <label for="edit-client-surname" class="block text-xs font-medium text-stone-700">
                    Apellidos
                  </label>
                  <input
                    id="edit-client-surname"
                    type="text"
                    maxLength={120}
                    value={surname()}
                    onInput={(e) => setSurname(e.currentTarget.value)}
                    disabled={submitting()}
                    class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label for="edit-client-tel" class="block text-xs font-medium text-stone-700">
                    Teléfono
                  </label>
                  <input
                    id="edit-client-tel"
                    type="tel"
                    maxLength={40}
                    value={tel()}
                    onInput={(e) => setTel(e.currentTarget.value)}
                    disabled={submitting()}
                    class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
                  />
                </div>

                <div>
                  <label for="edit-client-email" class="block text-xs font-medium text-stone-700">
                    Email
                  </label>
                  <input
                    id="edit-client-email"
                    type="email"
                    maxLength={160}
                    value={email()}
                    onInput={(e) => setEmail(e.currentTarget.value)}
                    disabled={submitting()}
                    class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
                  />
                </div>
              </div>

              <div>
                <label for="edit-client-notes" class="block text-xs font-medium text-stone-700">
                  Notas
                </label>
                <textarea
                  id="edit-client-notes"
                  rows={3}
                  maxLength={4000}
                  value={notes()}
                  onInput={(e) => setNotes(e.currentTarget.value)}
                  disabled={submitting()}
                  class="mt-1 w-full resize-y rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
                />
              </div>

              <label
                for="edit-client-newsletter"
                class="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800 select-none"
              >
                <input
                  id="edit-client-newsletter"
                  type="checkbox"
                  checked={wantsNewsletter()}
                  onChange={(e) => setWantsNewsletter(e.currentTarget.checked)}
                  disabled={submitting()}
                  class="h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
                />
                <span>Suscrito a newsletter y promociones</span>
              </label>

              <Show when={errorMsg()}>
                {(err) => (
                  <p
                    role="alert"
                    class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                  >
                    {err()}
                  </p>
                )}
              </Show>
            </div>

            <div class="mt-5 flex items-center justify-end gap-2 border-t border-stone-100 pt-3.5">
              <button
                type="button"
                disabled={submitting()}
                onClick={handleClose}
                class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting()}
                class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:opacity-50"
              >
                {submitting() ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Show>
  );
}
