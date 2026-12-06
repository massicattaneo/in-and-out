import type { PublicCenter, PublicGift, PublicTreatment } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopGiftCardPage } from "./DesktopGiftCardPage";
import { DesktopShell } from "./DesktopShell";

const SAMPLE_CENTERS: PublicCenter[] = [
  {
    id: "salitre",
    index: 0,
    label: "Salitre",
    color: "#cdfaff",
    address: "C. Salitre, 11, 29002 Málaga",
    phone: "951 131 460",
    mobile: "633 909 103",
    rooms: ["Cera"],
    google: {
      latitude: "36.7137894",
      longitude: "-4.4268794",
      placeId: "p0",
      embedSrc: "",
    },
    weeklyHours: [{ dayOfWeek: 1, open: "09:30", close: "20:00" }],
  },
];

const SAMPLE_TREATMENTS: PublicTreatment[] = [
  {
    id: "TRT-47",
    type: "Depilación con Hilo",
    title: "Cejas con hilo",
    price: 12,
    position: 1,
    photo: "",
    description: "Diseño milimétrico de cejas con hilo.",
    canBookOnline: true,
    averageDuration: 20,
  },
  {
    id: "TRT-10",
    type: "Faciales",
    title: "Higiene Facial",
    price: 60,
    position: 2,
    photo: "",
    description: "Limpieza facial profunda.",
    canBookOnline: true,
    averageDuration: 60,
  },
];

const loadSampleCenters = async () => SAMPLE_CENTERS;
const loadSampleTreatments = async () => SAMPLE_TREATMENTS;
const loadNullGift = async () => null;

describe("DesktopGiftCardPage", () => {
  it("displays recipient greeting, unused and used treatments, gift credit, and centers", async () => {
    const onBookTreatment = vi.fn();
    const gift: PublicGift = {
      id: "order-10-0",
      name: "Carmen Ruiz",
      amount: 122,
      message: "Disfruta tu sesión!",
      cart: [
        { id: "TRT-47", used: false },
        { id: "TRT-10", used: true },
      ],
      credit: { amount: 50, used: false },
    };
    const loadGift = async () => gift;

    const history = createMemoryHistory();
    history.set({ value: "/es/mi-tarjeta-regalo/order-10-0" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            fetchCenters={loadSampleCenters}
            fetchTreatments={loadSampleTreatments}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/mi-tarjeta-regalo/:id"
          component={() => (
            <DesktopGiftCardPage
              fetchGift={loadGift}
              onBookTreatment={onBookTreatment}
            />
          )}
        />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Enhorabuena, Carmen Ruiz!/i }))
      .toBeVisible();
    await expect.element(screen.getByText(/1 × Cejas con hilo/i)).toBeVisible();
    await expect.element(screen.getByText(/1 × Higiene Facial/i)).toBeVisible();
    await expect.element(screen.getByText("Ya has usado los tratamientos")).toBeVisible();
    await expect.element(screen.getByText("50 €")).toBeVisible();
    await expect
      .element(screen.getByRole("main").getByText("Salitre", { exact: true }))
      .toBeVisible();

    await screen.getByRole("main").getByRole("button", { name: "Reservar cita" }).click();
    expect(onBookTreatment).toHaveBeenCalledWith("TRT-47");
  });

  it("renders fallback state when the gift is missing or not completed", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/mi-tarjeta-regalo/missing-0" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            fetchCenters={loadSampleCenters}
            fetchTreatments={loadSampleTreatments}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/mi-tarjeta-regalo/:id"
          component={() => <DesktopGiftCardPage fetchGift={loadNullGift} />}
        />
      </MemoryRouter>
    ));

    await expect
      .element(
        screen.getByRole("heading", { level: 1, name: /Este regalo aún no ha sido completado/i }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Crear tarjeta regalo/i }))
      .toHaveAttribute("href", "/es/regala");
  });
});
