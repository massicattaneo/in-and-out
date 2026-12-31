import type { DesktopApiClient } from "@in-and-out/api-client";
import { InOutLogo } from "@in-and-out/ui";
import { A, useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";
import { QrScannerModal } from "../pages/QrScannerModal";
import { HeaderClock } from "./HeaderClock";

const NAV_ACTIVE_CLASS = "bg-white/15 text-white";
const NAV_INACTIVE_CLASS = "text-stone-400 hover:bg-white/[0.06] hover:text-stone-200";
const NAV_LINK_CLASS = "rounded-lg px-3 py-1.5 text-xs font-medium transition";

interface HeaderQrControlProps {
  desktopClient: DesktopApiClient;
}

function HeaderQrControl(props: HeaderQrControlProps) {
  const [qrModalOpen, setQrModalOpen] = createSignal(false);
  const navigate = useNavigate();

  return (
    <>
      <button
        type="button"
        onClick={() => setQrModalOpen(true)}
        aria-label="Escanear QR"
        title="Escanear código QR"
        class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5">
          <path d="M3 3h5v5H3V3Zm1.5 1.5v2h2v-2h-2ZM12 3h5v5h-5V3Zm1.5 1.5v2h2v-2h-2ZM3 12h5v5H3v-5Zm1.5 1.5v2h2v-2h-2ZM12 12h2v2h-2v-2Zm3 0h2v2h-2v-2Zm-3 3h2v2h-2v-2Zm3 0h2v2h-2v-2Z" />
        </svg>
        <span>QR</span>
      </button>

      <QrScannerModal
        open={qrModalOpen()}
        desktopClient={props.desktopClient}
        onClose={() => setQrModalOpen(false)}
        onResolved={(result) => {
          if (result.kind === "gift") {
            navigate(`/regalos/${encodeURIComponent(result.giftId)}`);
          } else {
            navigate(`/clientes/${encodeURIComponent(result.clientId)}`);
          }
        }}
      />
    </>
  );
}

interface DesktopNavLinksProps {
  isWorker: boolean;
  pendingOrdersCount: number;
}

function DesktopNavLinks(props: DesktopNavLinksProps) {
  const pendingTitle = () =>
    `${props.pendingOrdersCount} ${
      props.pendingOrdersCount === 1 ? "pedido pendiente" : "pedidos pendientes"
    }`;

  return (
    <nav aria-label="Navegación principal" class="flex items-center gap-1">
      <A
        href="/"
        end
        activeClass={NAV_ACTIVE_CLASS}
        inactiveClass={NAV_INACTIVE_CLASS}
        class={NAV_LINK_CLASS}
      >
        Inicio
      </A>
      <A
        href="/citas"
        activeClass={NAV_ACTIVE_CLASS}
        inactiveClass={NAV_INACTIVE_CLASS}
        class={NAV_LINK_CLASS}
      >
        Citas
      </A>
      <A
        href="/clientes"
        activeClass={NAV_ACTIVE_CLASS}
        inactiveClass={NAV_INACTIVE_CLASS}
        class={NAV_LINK_CLASS}
      >
        Clientes
      </A>
      <Show when={!props.isWorker}>
        <A
          href="/caja"
          activeClass={NAV_ACTIVE_CLASS}
          inactiveClass={NAV_INACTIVE_CLASS}
          class={NAV_LINK_CLASS}
        >
          Caja
        </A>
        <A
          href="/regalos"
          activeClass={NAV_ACTIVE_CLASS}
          inactiveClass={NAV_INACTIVE_CLASS}
          class={NAV_LINK_CLASS}
        >
          Regalos
        </A>
        <A
          href="/pedidos"
          activeClass={NAV_ACTIVE_CLASS}
          inactiveClass={NAV_INACTIVE_CLASS}
          class={`inline-flex items-center gap-1.5 ${NAV_LINK_CLASS}`}
        >
          <span>Pedidos</span>
          <Show when={props.pendingOrdersCount > 0}>
            <span
              data-testid="pending-orders-badge"
              title={pendingTitle()}
              class="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] leading-none font-bold text-white"
            >
              {props.pendingOrdersCount}
            </span>
          </Show>
        </A>
      </Show>
    </nav>
  );
}

export interface DesktopHeaderProps {
  authenticated: boolean;
  isWorker: boolean;
  pendingOrdersCount: number;
  desktopClient: DesktopApiClient;
  onSignOut: () => void;
}

export function DesktopHeader(props: DesktopHeaderProps) {
  const navigate = useNavigate();

  return (
    <header class="flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#111111] px-4 text-white">
      <Show when={props.authenticated} fallback={<InOutLogo tone="light" size="sm" />}>
        <div class="flex items-center">
          <div class="flex items-center gap-2.5 md:w-[260px] md:shrink-0">
            <button
              type="button"
              aria-label="Volver atrás"
              title="Volver atrás"
              onClick={() => navigate(-1)}
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-stone-200 transition hover:bg-white/15 hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                class="h-4 w-4"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
            </button>
            <A href="/" aria-label="Inicio" class="inline-flex items-center">
              <InOutLogo tone="light" size="sm" />
            </A>
          </div>
          <div class="ml-3 md:ml-0 md:pl-2.5">
            <HeaderClock />
          </div>
        </div>
      </Show>

      <Show when={props.authenticated}>
        <div class="flex items-center gap-3">
          <DesktopNavLinks
            isWorker={props.isWorker}
            pendingOrdersCount={props.pendingOrdersCount}
          />

          <Show when={!props.isWorker}>
            <HeaderQrControl desktopClient={props.desktopClient} />
          </Show>

          <button
            type="button"
            onClick={() => props.onSignOut()}
            class="cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white"
          >
            Logout
          </button>
        </div>
      </Show>
    </header>
  );
}
