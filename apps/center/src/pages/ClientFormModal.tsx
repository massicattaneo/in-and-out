import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  desktopClientCreateInputSchema,
  desktopClientUpdateInputSchema,
  type DesktopClientDetail,
} from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";

interface ClientFormValues {
  name: string;
  surname: string;
  tel: string;
  email: string;
  notes: string;
  wantsNewsletter: boolean;
}

type SaveClientResult = { ok: true; saved: DesktopClientDetail } | { ok: false; error: string };

async function saveClientForm(params: {
  mode: "create" | "edit";
  client: DesktopClientDetail | null | undefined;
  values: ClientFormValues;
  desktopClient: DesktopApiClient;
}): Promise<SaveClientResult> {
  if (params.mode === "edit" && params.client) {
    const parsed = desktopClientUpdateInputSchema.safeParse({
      id: params.client.id,
      ...params.values,
    });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Revisa los datos del cliente.",
      };
    }
    const saved = await params.desktopClient.clients.update.mutate(parsed.data);
    return { ok: true, saved };
  }

  const parsed = desktopClientCreateInputSchema.safeParse(params.values);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos del cliente.",
    };
  }
  const saved = await params.desktopClient.clients.create.mutate(parsed.data);
  return { ok: true, saved };
}

interface ClientFormFieldsProps {
  name: string;
  surname: string;
  tel: string;
  email: string;
  notes: string;
  wantsNewsletter: boolean;
  submitting: boolean;
  errorMsg: string | null;
  onNameInput: (value: string) => void;
  onSurnameInput: (value: string) => void;
  onTelInput: (value: string) => void;
  onEmailInput: (value: string) => void;
  onNotesInput: (value: string) => void;
  onNewsletterChange: (checked: boolean) => void;
}

function ClientFormFields(props: ClientFormFieldsProps) {
  return (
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
            value={props.name}
            onInput={(e) => props.onNameInput(e.currentTarget.value)}
            disabled={props.submitting}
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
            value={props.surname}
            onInput={(e) => props.onSurnameInput(e.currentTarget.value)}
            disabled={props.submitting}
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
            value={props.tel}
            onInput={(e) => props.onTelInput(e.currentTarget.value)}
            disabled={props.submitting}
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
            value={props.email}
            onInput={(e) => props.onEmailInput(e.currentTarget.value)}
            disabled={props.submitting}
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
          value={props.notes}
          onInput={(e) => props.onNotesInput(e.currentTarget.value)}
          disabled={props.submitting}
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
          checked={props.wantsNewsletter}
          onChange={(e) => props.onNewsletterChange(e.currentTarget.checked)}
          disabled={props.submitting}
          class="h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
        />
        <span>Suscrito a newsletter y promociones</span>
      </label>

      <Show when={props.errorMsg}>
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
  );
}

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
    const source = props.mode === "edit" ? props.client : null;
    setName(source?.name ?? "");
    setSurname(source?.surname ?? "");
    setTel(source?.tel ?? "");
    setEmail(source?.email ?? "");
    setNotes(source?.notes ?? "");
    setWantsNewsletter(source ? source.wantsNewsletter : true);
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
      const result = await saveClientForm({
        mode: props.mode,
        client: props.client,
        desktopClient: props.desktopClient,
        values: {
          name: name(),
          surname: surname(),
          tel: tel(),
          email: email(),
          notes: notes(),
          wantsNewsletter: wantsNewsletter(),
        },
      });
      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }
      props.onSaved(result.saved);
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
        <ClientFormFields
          name={name()}
          surname={surname()}
          tel={tel()}
          email={email()}
          notes={notes()}
          wantsNewsletter={wantsNewsletter()}
          submitting={submitting()}
          errorMsg={errorMsg()}
          onNameInput={setName}
          onSurnameInput={setSurname}
          onTelInput={setTel}
          onEmailInput={setEmail}
          onNotesInput={setNotes}
          onNewsletterChange={setWantsNewsletter}
        />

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
