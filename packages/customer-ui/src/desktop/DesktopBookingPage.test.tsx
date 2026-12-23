import type { ApiClient, AuthApiClient } from "@in-and-out/api-client";
import type {
  AuthMeResponse,
  BookingAvailabilityResponse,
  CreateBookingInput,
  CreatedBookingResponse,
  PublicBonus,
  PublicCenter,
  PublicTreatment,
} from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { CustomerPlatformProvider } from "../CustomerHomePage";
import { DesktopBookingPage, toMadridDateStr } from "./DesktopBookingPage";
import { DesktopShell } from "./DesktopShell";

const CENTERS: PublicCenter[] = [
  {
    id: "salitre",
    index: 0,
    label: "Salitre",
    color: "#cdfaff",
    address: "C. Salitre, 11",
    phone: "951 131 460",
    mobile: "633 909 103",
    rooms: ["Cabina 1"],
    google: { latitude: "36.7", longitude: "-4.4", placeId: "p0", embedSrc: "e0" },
    weeklyHours: [
      { dayOfWeek: 1, open: "09:30", close: "20:00" },
      { dayOfWeek: 2, open: "09:30", close: "20:00" },
      { dayOfWeek: 3, open: "09:30", close: "20:00" },
      { dayOfWeek: 4, open: "09:30", close: "20:00" },
      { dayOfWeek: 5, open: "09:30", close: "20:00" },
      { dayOfWeek: 6, open: "10:00", close: "14:00" },
    ],
  },
  {
    id: "buenaventura",
    index: 1,
    label: "Buenaventura",
    color: "#ffdede",
    address: "C. Buenaventura, 18",
    phone: "951 222 333",
    mobile: "600 111 222",
    rooms: ["Cabina 1"],
    google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "e1" },
    weeklyHours: [
      { dayOfWeek: 1, open: "09:30", close: "20:00" },
      { dayOfWeek: 2, open: "09:30", close: "20:00" },
      { dayOfWeek: 3, open: "09:30", close: "20:00" },
      { dayOfWeek: 4, open: "09:30", close: "20:00" },
      { dayOfWeek: 5, open: "09:30", close: "20:00" },
    ],
  },
];

const TREATMENTS: PublicTreatment[] = [
  {
    id: "TRT-47",
    type: "Depilación con hilo",
    title: "Cejas con hilo",
    price: 15,
    position: 1,
    photo: "",
    description: "Diseño y depilación de cejas con hilo.",
    canBookOnline: true,
    averageDuration: 20,
  },
  {
    id: "TRT-48",
    type: "Depilación con hilo",
    title: "Labio superior con hilo",
    price: 10,
    position: 2,
    photo: "",
    description: "Depilación suave del labio superior.",
    canBookOnline: true,
    averageDuration: 10,
  },
  {
    id: "TRT-999",
    type: "Microblading",
    title: "Microblading Consulta",
    price: 50,
    position: 3,
    photo: "",
    description: "Valoración presencial en centro.",
    canBookOnline: false,
    averageDuration: 45,
  },
];

const BONUSES: PublicBonus[] = [];

function createMockAuthClient() {
  return {
    emailOtp: {
      sendVerificationOtp: vi.fn(async () => ({ data: { success: true }, error: null })),
      requestPasswordReset: vi.fn(async () => ({ data: { success: true }, error: null })),
      resetPassword: vi.fn(async () => ({ data: { success: true }, error: null })),
    },
    signIn: {
      emailOtp: vi.fn(async () => ({ data: { token: "tok-otp" }, error: null })),
      email: vi.fn(async () => ({ data: { token: "tok-pw" }, error: null })),
      social: vi.fn(async () => ({ data: { url: "https://oauth" }, error: null })),
    },
    signUp: {
      email: vi.fn(async () => ({ data: { token: "tok-reg" }, error: null })),
    },
    signOut: vi.fn(async () => ({ data: { success: true }, error: null })),
  } as unknown as AuthApiClient;
}

describe("DesktopBookingPage", () => {
  it("selects multiple treatments, keeps selected center without auto-switching, lets user switch manually, and completes login via modal", async () => {
    const authClient = createMockAuthClient();
    let authenticated = false;

    const fetchAuth = vi.fn(async (): Promise<AuthMeResponse> => {
      if (!authenticated) {
        return {
          authenticated: false,
          user: null,
          providers: { google: false, apple: false, facebook: false },
        };
      }
      return {
        authenticated: true,
        user: {
          id: "u-1",
          email: "lucia@example.com",
          name: "Lucía",
          surname: "Navarro",
          phone: "600111222",
          emailVerified: true,
          role: "customer",
          legacyUserId: null,
          preferredLocale: "es",
          notifications: null,
        },
        providers: { google: false, apple: false, facebook: false },
      };
    });

    const originalSignInEmailOtp = authClient.signIn.emailOtp as unknown as ReturnType<
      typeof vi.fn
    >;
    originalSignInEmailOtp.mockImplementation(async () => {
      authenticated = true;
      return { data: { token: "tok-otp" }, error: null };
    });

    const fetchAvailability = vi.fn(
      async (input: {
        date: string;
        treatmentIds: string[];
      }): Promise<BookingAvailabilityResponse> => ({
        date: input.date,
        bookingOnlineEnabled: true,
        totalDurationMinutes: input.treatmentIds.length * 15,
        centers: [
          {
            centerId: "salitre",
            centerIndex: 0,
            closed: false,
            slots: [],
          },
          {
            centerId: "buenaventura",
            centerIndex: 1,
            closed: false,
            slots: [
              {
                start: Date.now() + 3600_000,
                end: Date.now() + 5400_000,
                durationMinutes: 30,
                timeLabel: "10:30",
                endTimeLabel: "11:00",
                availableCount: 1,
              },
              {
                start: Date.now() + 7200_000,
                end: Date.now() + 9000_000,
                durationMinutes: 30,
                timeLabel: "16:00",
                endTimeLabel: "16:30",
                availableCount: 1,
              },
            ],
          },
        ],
      }),
    );

    const createBooking = vi.fn(
      async (input: CreateBookingInput): Promise<CreatedBookingResponse> => ({
        id: "bkg-new-1",
        start: input.start,
        end: input.start + 1800_000,
        durationMinutes: 30,
        timeLabel: "10:30",
        endTimeLabel: "11:00",
        centerId: input.centerId,
        centerLabel: "Buenaventura",
        centerAddress: "C. Buenaventura, 18",
        treatments: input.treatmentIds,
        summary: "Cejas con hilo, Labio superior con hilo",
        workerName: "Marta",
      }),
    );

    const history = createMemoryHistory();
    history.set({ value: "/es/reservar" });

    const screen = render(() => (
      <CustomerPlatformProvider
        adapter={{ platform: "web", authClient, apiClient: {} as ApiClient }}
      >
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              fetchAuth={fetchAuth}
              initialCenters={CENTERS}
              initialTreatments={TREATMENTS}
              initialMostRequested={TREATMENTS.slice(0, 2)}
              initialBonuses={BONUSES}
            >
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route
            path="/es/reservar"
            component={() => (
              <DesktopBookingPage
                initialDate={toMadridDateStr()}
                initialCenterId="salitre"
                fetchAvailability={fetchAvailability}
                createBooking={createBooking}
              />
            )}
          />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    // Offline treatment should not be offered in the online booking picker
    await expect.element(screen.getByText("Microblading Consulta")).not.toBeInTheDocument();

    // Progressive disclosure: steps 2 and 3 stay compact with clear waiting hints until a treatment is selected
    await expect.element(screen.getByText(/Elige al menos un tratamiento arriba/i)).toBeVisible();
    await expect
      .element(screen.getByText(/Añade al menos un tratamiento para empezar/i))
      .toBeVisible();

    // Select first treatment on desktop viewport -> Step 1 auto-collapses, shows Edit button, and smooth-scrolls to Step 2
    const desktopMatchMediaSpy = vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: false,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    );
    const scrollIntoViewSpy = vi.spyOn(HTMLElement.prototype, "scrollIntoView");
    try {
      await screen
        .getByRole("button", { name: /Cejas con hilo/i })
        .first()
        .click();

      await expect.element(screen.getByText(/Tu selección \(1\)/i)).toBeVisible();
      const editBtn = screen.getByRole("button", { name: /^Editar$/i });
      await expect.element(editBtn).toBeVisible();
      await expect
        .element(screen.getByRole("button", { name: /Labio superior con hilo/i }))
        .not.toBeInTheDocument();
      await vi.waitFor(() => {
        expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
      });

      // Click Edit to expand Step 1 again and add a second treatment
      await editBtn.click();
      await screen
        .getByRole("button", { name: /Labio superior con hilo/i })
        .first()
        .click();

      // Selected confirmation bar updates to 2 treatments; click Done to collapse back
      await expect.element(screen.getByText(/Tu selección \(2\)/i)).toBeVisible();
      await expect
        .element(screen.getByRole("button", { name: /Quitar Cejas con hilo/i }))
        .toBeVisible();
      await screen.getByRole("button", { name: /Listo/i }).click();
      await expect.element(screen.getByRole("button", { name: /^Editar$/i })).toBeVisible();
    } finally {
      scrollIntoViewSpy.mockRestore();
      desktopMatchMediaSpy.mockRestore();
    }

    // Stays on Salitre (0 slots) instead of auto-switching; user explicitly clicks to view Buenaventura
    const switchBtn = screen.getByRole("button", {
      name: /Hay horarios en otro centro: Buenaventura/i,
    });
    await expect.element(switchBtn).toBeVisible();
    await switchBtn.click();
    await expect.element(screen.getByRole("button", { name: "10:30" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "16:00" })).toBeVisible();

    // Pick 10:30 slot
    await screen.getByRole("button", { name: "10:30" }).click();

    // Summary shows combined price 25 € and slot 10:30 – 11:00
    await expect.element(screen.getByText("10:30 – 11:00", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("25 €").first()).toBeVisible();

    // Click continue -> opens branded login modal instead of navigating away
    await screen
      .getByRole("button", { name: /Continuar para reservar/i })
      .first()
      .click();
    const dialog = screen.getByRole("dialog", { name: /Accede para guardar tu cita/i });
    await expect.element(dialog).toBeVisible();
    await expect
      .element(dialog.getByText(/Cejas con hilo \+ Labio superior con hilo/i))
      .toBeVisible();

    // Complete Email OTP sign in inside the modal
    await dialog.getByLabelText(/Correo electrónico/i).fill("lucia@example.com");
    await dialog.getByRole("button", { name: /Enviar código a mi email/i }).click();
    await dialog.getByLabelText(/Código de 6 dígitos/i).fill("123456");
    await dialog.getByRole("button", { name: /Verificar y entrar/i }).click();

    // Modal closes and immediately confirms the appointment without any intermediate step
    await expect.element(dialog).not.toBeInTheDocument();
    expect(createBooking).toHaveBeenCalledTimes(1);
    await expect.element(screen.getByText(/¡Tu cita ha sido confirmada!/i)).toBeVisible();
    await expect.element(screen.getByText(/10:30 – 11:00/i)).toBeVisible();
    await expect.element(screen.getByRole("link", { name: /Ver mis citas/i })).toBeVisible();
  });

  it("shows a single unified treatment list without duplicating popular picks and expands full catalog on demand", async () => {
    const manyTreatments: PublicTreatment[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `TRT-${idx + 100}`,
      type: idx < 4 ? "Faciales" : "Masajes",
      title: `Tratamiento ${idx + 1}`,
      price: 30 + idx * 5,
      position: idx + 1,
      photo: "",
      description: "",
      canBookOnline: true,
      averageDuration: 45,
    }));

    const authClient = createMockAuthClient();
    const fetchAuth = vi.fn(async (): Promise<AuthMeResponse> => ({
      authenticated: false,
      user: null,
      providers: { google: false, apple: false, facebook: false },
    }));

    const history = createMemoryHistory();
    history.set({ value: "/es/reservar" });

    const screen = render(() => (
      <CustomerPlatformProvider
        adapter={{ platform: "web", authClient, apiClient: {} as ApiClient }}
      >
        <MemoryRouter
          history={history}
          root={(routeProps) => (
            <DesktopShell
              initialLocale="es"
              fetchAuth={fetchAuth}
              initialCenters={CENTERS}
              initialTreatments={manyTreatments}
              initialMostRequested={manyTreatments.slice(0, 2)}
              initialBonuses={BONUSES}
            >
              {routeProps.children}
            </DesktopShell>
          )}
        >
          <Route path="/es/reservar" component={() => <DesktopBookingPage />} />
        </MemoryRouter>
      </CustomerPlatformProvider>
    ));

    // Only the unified "Más solicitados" list renders initially (Tratamiento 1 & 2 once each, not duplicated)
    await expect.element(screen.getByText("Tratamiento 1")).toBeVisible();
    await expect.element(screen.getByText("Tratamiento 2")).toBeVisible();
    await expect.element(screen.getByText("Tratamiento 3")).not.toBeInTheDocument();

    // Expanding full catalog reveals all 8 treatments in the same list
    await screen.getByRole("button", { name: /Ver todos los tratamientos \(8\)/i }).click();
    await expect.element(screen.getByText("Tratamiento 8")).toBeVisible();

    // Category filter narrows down to Masajes
    await screen.getByRole("button", { name: /^Masajes\s*\(\d+\)$/i }).click();
    await expect.element(screen.getByText("Tratamiento 5")).toBeVisible();
    await expect.element(screen.getByText("Tratamiento 1")).not.toBeInTheDocument();
  });

  it("auto-scrolls to summary when selecting a slot on mobile and to the confirmation card when confirmed", async () => {
    const authClient = createMockAuthClient();
    const fetchAuth = vi.fn(async (): Promise<AuthMeResponse> => ({
      authenticated: true,
      user: {
        id: "user-1",
        email: "lucia@example.com",
        name: "Lucia",
        surname: null,
        phone: null,
        emailVerified: true,
        role: "customer",
        legacyUserId: null,
        preferredLocale: "es",
        notifications: null,
      },
      providers: { google: false, apple: false, facebook: false },
    }));

    const fetchAvailability = vi.fn(
      async (input: {
        date: string;
        treatmentIds: string[];
      }): Promise<BookingAvailabilityResponse> => ({
        date: input.date,
        bookingOnlineEnabled: true,
        totalDurationMinutes: input.treatmentIds.length * 15,
        centers: [
          {
            centerId: "salitre",
            centerIndex: 0,
            closed: false,
            slots: [
              {
                start: Date.now() + 86_400_000,
                end: Date.now() + 86_400_000 + 1200_000,
                durationMinutes: 20,
                timeLabel: "10:30",
                endTimeLabel: "10:50",
                availableCount: 1,
              },
            ],
          },
        ],
      }),
    );

    const createBooking = vi.fn(
      async (input: CreateBookingInput): Promise<CreatedBookingResponse> => ({
        id: "bkg-mobile-1",
        start: input.start,
        end: input.start + 1200_000,
        durationMinutes: 20,
        timeLabel: "10:30",
        endTimeLabel: "10:50",
        centerId: input.centerId,
        centerLabel: "Salitre",
        centerAddress: "C. Salitre, 11",
        treatments: input.treatmentIds,
        summary: "Cejas con hilo",
        workerName: "Marta",
      }),
    );

    const originalMatchMedia = window.matchMedia;
    const matchMediaSpy = vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
      if (query === "(max-width: 1023px)") {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        } as MediaQueryList;
      }
      return originalMatchMedia.call(window, query);
    });

    const scrolledIds: string[] = [];
    const scrollIntoViewSpy = vi
      .spyOn(HTMLElement.prototype, "scrollIntoView")
      .mockImplementation(function (this: HTMLElement) {
        scrolledIds.push(this.id);
      });

    try {
      const history = createMemoryHistory();
      history.set({ value: "/es/reservar" });

      const screen = render(() => (
        <CustomerPlatformProvider
          adapter={{ platform: "web", authClient, apiClient: {} as ApiClient }}
        >
          <MemoryRouter
            history={history}
            root={(routeProps) => (
              <DesktopShell
                initialLocale="es"
                fetchAuth={fetchAuth}
                initialCenters={CENTERS}
                initialTreatments={TREATMENTS}
                initialMostRequested={TREATMENTS.slice(0, 2)}
                initialBonuses={BONUSES}
              >
                {routeProps.children}
              </DesktopShell>
            )}
          >
            <Route
              path="/es/reservar"
              component={() => (
                <DesktopBookingPage
                  initialDate={toMadridDateStr()}
                  initialCenterId="salitre"
                  fetchAvailability={fetchAvailability}
                  createBooking={createBooking}
                />
              )}
            />
          </MemoryRouter>
        </CustomerPlatformProvider>
      ));

      await screen
        .getByRole("button", { name: /Cejas con hilo/i })
        .first()
        .click();

      await expect.element(screen.getByRole("button", { name: "10:30" })).toBeVisible();
      await screen.getByRole("button", { name: "10:30" }).click();

      await screen
        .getByRole("button", { name: /Confirmar cita/i })
        .first()
        .click();
      await expect.element(screen.getByText(/¡Tu cita ha sido confirmada!/i)).toBeVisible();

      await vi.waitFor(() => {
        expect(scrolledIds).toContain("booking-confirmed");
      });
    } finally {
      scrollIntoViewSpy.mockRestore();
      matchMediaSpy.mockRestore();
    }
  });
});
