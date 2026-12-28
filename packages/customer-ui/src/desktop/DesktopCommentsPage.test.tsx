import type { AuthSessionUser, PublicReview, ReviewsPage } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopCommentsPage } from "./DesktopCommentsPage";
import { DesktopShell } from "./DesktopShell";

const VERIFIED_USER: AuthSessionUser = {
  id: "ba-1",
  email: "lucia@example.com",
  name: "Lucia",
  surname: "Gomez",
  phone: "611223344",
  emailVerified: true,
  role: "customer",
  legacyUserId: "641f447ae6e56816dae57001",
  preferredLocale: "es",
  notifications: { bookReminder: "email", promotions: "email" },
};

const PAGE_1: ReviewsPage = {
  items: [
    {
      id: "rev-1",
      name: "Laura",
      rate: 5,
      description: "Virginia ha realizado un gran trabajo en Puerta Nueva.",
      created: 1785174549993,
      lang: "es",
    },
    {
      id: "rev-2",
      name: "Sarah",
      rate: 5,
      description: "Best eyebrow threading studio in Málaga!",
      created: 1784000000000,
      lang: "en",
    },
  ],
  total: 3,
  ratedCount: 3,
  averageRating: 4.9,
  nextOffset: 2,
};

const PAGE_2: ReviewsPage = {
  items: [
    {
      id: "rev-3",
      name: "María",
      rate: 4,
      description: "Muy buena atención en Salitre.",
      created: 1783000000000,
      lang: "es",
    },
  ],
  total: 3,
  ratedCount: 3,
  averageRating: 4.9,
  nextOffset: null,
};

describe("DesktopCommentsPage", () => {
  it("renders comments in their original language, loads more pages, and switches ES/EN UI cleanly", async () => {
    const fetchReviewsPage = vi.fn(async ({ offset }: { offset: number; limit: number }) =>
      offset === 0 ? PAGE_1 : PAGE_2,
    );

    const history = createMemoryHistory();
    history.set({ value: "/es/comentarios" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
            initialCenters={[]}
            initialTreatments={[]}
            initialMostRequested={[]}
            initialBonuses={[]}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/comentarios"
          component={() => <DesktopCommentsPage pageSize={2} fetchReviewsPage={fetchReviewsPage} />}
        />
        <Route
          path="/en/comments"
          component={() => <DesktopCommentsPage pageSize={2} fetchReviewsPage={fetchReviewsPage} />}
        />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Comentarios de clientas/i }))
      .toBeVisible();
    await expect.element(screen.getByText("4.9", { exact: true })).toBeVisible();
    await expect
      .element(screen.getByText(/Virginia ha realizado un gran trabajo en Puerta Nueva/i))
      .toBeVisible();
    await expect
      .element(screen.getByText(/Best eyebrow threading studio in Málaga!/i))
      .toBeVisible();

    const sentinel = await screen.getByTestId("comments-scroll-sentinel").query();
    if (sentinel) {
      sentinel.scrollIntoView({ block: "center" });
    }
    await expect.element(screen.getByText(/Muy buena atención en Salitre/i)).toBeVisible();
    await expect
      .element(screen.getByText(/Has leído todos los comentarios publicados/i))
      .toBeVisible();

    // Switch UI language to EN: UI chrome translates, comment text stays verbatim in its written language
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/comments");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Client comments/i }))
      .toBeVisible();
    await expect
      .element(screen.getByText(/Virginia ha realizado un gran trabajo en Puerta Nueva/i))
      .toBeVisible();
  });

  it("opens sign-in modal when unauthenticated visitor clicks leave comment", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/comentarios" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
            initialAuth={{
              authenticated: false,
              user: null,
              providers: { google: false, apple: false, facebook: false },
            }}
            initialCenters={[]}
            initialTreatments={[]}
            initialMostRequested={[]}
            initialBonuses={[]}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/comentarios"
          component={() => <DesktopCommentsPage initialReviewsPage={PAGE_1} />}
        />
      </MemoryRouter>
    ));

    await screen.getByRole("button", { name: /Dejar un comentario/i }).click();
    await expect
      .element(screen.getByRole("dialog", { name: /Accede para publicar tu comentario/i }))
      .toBeVisible();
  });

  it("allows authenticated customers to submit a voluntary comment directly from the comments page", async () => {
    const submitReview = vi.fn(
      async (input: { rate: number; description: string; lang?: "es" | "en" }) =>
        ({
          id: "rev-voluntary-1",
          name: "Lucia",
          rate: input.rate,
          description: input.description,
          created: Date.now(),
          lang: input.lang ?? "es",
        }) satisfies PublicReview,
    );

    const history = createMemoryHistory();
    history.set({ value: "/es/comentarios" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
            initialAuth={{
              authenticated: true,
              user: VERIFIED_USER,
              providers: { google: false, apple: false, facebook: false },
            }}
            initialCenters={[]}
            initialTreatments={[]}
            initialMostRequested={[]}
            initialBonuses={[]}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/comentarios"
          component={() => (
            <DesktopCommentsPage initialReviewsPage={PAGE_1} submitReview={submitReview} />
          )}
        />
      </MemoryRouter>
    ));

    await screen.getByRole("button", { name: /Dejar un comentario/i }).click();
    const dialog = screen.getByRole("dialog", { name: /Deja tu comentario/i });
    await expect.element(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "5 / 5", exact: true }).click();
    await dialog
      .getByLabelText(/Tu comentario/i)
      .fill("Experiencia maravillosa desde la recepción hasta la cabina.");
    await dialog.getByRole("button", { name: /Enviar comentario/i }).click();

    await expect.element(dialog.getByText(/¡Gracias por tu valoración!/i)).toBeVisible();
    expect(submitReview).toHaveBeenCalledWith({
      rate: 5,
      description: "Experiencia maravillosa desde la recepción hasta la cabina.",
      lang: "es",
    });

    await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
    await expect
      .element(screen.getByText(/Experiencia maravillosa desde la recepción hasta la cabina/i))
      .toBeVisible();
  });

  it("displays only the first name in comments and review composer when user name contains surname", async () => {
    const googleUser: AuthSessionUser = {
      ...VERIFIED_USER,
      name: "Massimiliano Cattaneo",
      surname: null,
    };
    const pageWithFullName: ReviewsPage = {
      ...PAGE_1,
      items: [
        {
          id: "rev-google-1",
          name: "Massimiliano Cattaneo",
          rate: 5,
          description: "muy buena",
          created: 1785200000000,
          lang: "es",
        },
      ],
      total: 1,
      ratedCount: 1,
      nextOffset: null,
    };

    const history = createMemoryHistory();
    history.set({ value: "/es/comentarios" });

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => (
          <DesktopShell
            initialLocale="es"
            initialAuth={{
              authenticated: true,
              user: googleUser,
              providers: { google: true, apple: false, facebook: false },
            }}
            initialCenters={[]}
            initialTreatments={[]}
            initialMostRequested={[]}
            initialBonuses={[]}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route
          path="/es/comentarios"
          component={() => <DesktopCommentsPage initialReviewsPage={pageWithFullName} />}
        />
      </MemoryRouter>
    ));

    await expect.element(screen.getByText("Massimiliano", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Massimiliano Cattaneo")).not.toBeInTheDocument();

    await screen.getByRole("button", { name: /Dejar un comentario/i }).click();
    const dialog = screen.getByRole("dialog", { name: /Deja tu comentario/i });
    await expect.element(dialog.getByText("Massimiliano", { exact: true })).toBeVisible();
    await expect.element(dialog.getByText("Massimiliano Cattaneo")).not.toBeInTheDocument();
  });
});
