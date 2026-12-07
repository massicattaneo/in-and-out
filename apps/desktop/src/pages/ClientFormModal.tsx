import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  desktopClientCreateInputSchema,
  desktopClientUpdateInputSchema,
  type DesktopClientDetail,
} from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";

export interface ClientFormModalProps {
  open: boolean;
  mode: "create" | "edit";
  client?: DesktopClientDetail | null;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onSaved: (saved: DesktopClientDetail) => void;
}

/** Shared modal dialog for creating (`+`) and editing (`/clientes/:id`) client details. */
export function ClientFormModal(props: ClientFormModalProps) {
  const [name, setName] = createSignal("");
  const [surname, setSurname] = createSignal("");
  const [tel, setTel] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [notes, setNotes] = createSignal("");
  const [wantsNewsletter, setWantsNewsletter] = createSignal(true);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  createEffect(() => {
    if (!props.open) return;
    setErrorMsg(null);
    if (props.mode === "edit" && props.client) {
      setName(props.client.name);
      setSurname(props.client.surname);
      setTel(props.client.tel);
      setEmail(props.client.email);
      setNotes(props.client.notes);
      setWantsNewsletter(props.client.wantsNewsletter);
    } else {
      setName("");
      setSurname("");
      setTel("");
      setEmail("");
      setNotes("");
      setWantsNewsletter(true);
    }
  });

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (submitting()) return;
    if (props.mode === "edit" && !props.client) return;

    if (!name().trim()) {
      setErrorMsg("El nombre es obligatorio.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      let saved: DesktopClientDetail;
      if (props.mode === "edit" && props.client) {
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
        saved = await props.desktopClient.clients.update.mutate(parsed.data);
      } else {
        const parsed = desktopClientCreateInputSchema.safeParse({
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
        saved = await props.desktopClient.clients.create.mutate(parsed.data);
      }
      props.onSaved(saved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudieron guardar los cambios.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DesktopModal
      open={props.open && (props.mode === "create" || Boolean(props.client))}
      titleId="client-form-modal-title"
      title={props.mode === "edit" ? "Editar cliente" : "Nuevo cliente"}
      subtitle={
        props.mode === "edit"
          ? "Actualiza los datos de contacto, notas y newsletter."
          : "Crea la ficha básica del cliente."
      }
      busy={submitting()}
      onClose={() => props.onClose()}
    >
      <form
        class="flex min-h-0 flex-1 flex-col overflow-y-auto p-5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div class="space-y-3.5">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label for="client-form-name" class="block text-xs font-medium text-stone-700">
                Nombre *
              </label>
              <input
                id="client-form-name"
                type="text"
                maxLength={120}
                value={name()}
                onInput={(e) => setName(e.currentTarget.value)}
                disabled={submitting()}
                autofocus
                class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
              />
            </div>

            <div>
              <label for="client-form-surname" class="block text-xs font-medium text-stone-700">
                Apellidos
              </label>
              <input
                id="client-form-surname"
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
              <label for="client-form-tel" class="block text-xs font-medium text-stone-700">
                Teléfono
              </label>
              <input
                id="client-form-tel"
                type="tel"
                maxLength={40}
                value={tel()}
                onInput={(e) => setTel(e.currentTarget.value)}
                disabled={submitting()}
                class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
              />
            </div>

            <div>
              <label for="client-form-email" class="block text-xs font-medium text-stone-700">
                Email
              </label>
              <input
                id="client-form-email"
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
            <label for="client-form-notes" class="block text-xs font-medium text-stone-700">
              Notas
            </label>
            <textarea
              id="client-form-notes"
              rows={3}
              maxLength={4000}
              value={notes()}
              onInput={(e) => setNotes(e.currentTarget.value)}
              disabled={submitting()}
              class="mt-1 w-full resize-y rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100"
            />
          </div>

          <label
            for="client-form-newsletter"
            class="flex cursor-pointer items-center gap-2.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800 select-none"
          >
            <input
              id="client-form-newsletter"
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
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:opacity-50"
          >
            {submitting()
              ? "Guardando..."
              : props.mode === "edit"
                ? "Guardar cambios"
                : "Crear cliente"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
