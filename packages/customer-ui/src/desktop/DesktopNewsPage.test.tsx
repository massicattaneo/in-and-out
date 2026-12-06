import type { NewsDetail, NewsPage, PublicNews } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopNewsDetailPage } from "./DesktopNewsDetailPage";
import { DesktopNewsPage } from "./DesktopNewsPage";
import { DesktopShell } from "./DesktopShell";
import { getNewsItemSlug } from "./highlightHelpers";

const ALL_SAMPLE_NEWS: PublicNews[] = [
  {
    id: "NOV-49",
    title: "Laminado de cejas Elan",
    description: "<p>Cejas perfectas y definidas durante 6 semanas.</p>",
    photo: "",
    date: 1717065452022,
    translations: {
      en: {
        title: "Elan Brow Lamination",
        description: "<p>Flawless, sculpted brows for up to 6 weeks.</p>",
      },
    },
  },
  {
    id: "NOV-48",
    title: "Extensiones de pestañas pelo a pelo",
    description: "<p>Pestañas diseñadas a medida con efecto natural.</p>",
    photo: "",
    date: 1705077141310,
  },
  {
    id: "NOV-47",
    title: "DiarioSur habla de nosotras",
    description: "<p>In&amp;Out consolida su crecimiento en Málaga con su tercer centro.</p>",
    photo: "",
    date: 1690365178847,
  },
  {
    id: "NOV-45",
    title: "Nuevas tarjetas regalo In&Out",
    description: "<p>Regala belleza digital con entrega inmediata.</p>",
    photo: "",
    date: 1684258440534,
  },
];

describe("DesktopNewsPage + DesktopNewsDetailPage", () => {
  it("renders infinite-scroll news list, navigates to SEO detail URL, and translates ES/EN routes", async () => {
    const history = createMemoryHistory();
    history.set({ value: "/es/novedades" });

    const requestedOffsets: number[] = [];
    const fetchNewsPage = async ({
      offset,
      limit,
    }: {
      offset: number;
      limit: number;
    }): Promise<NewsPage> => {
      requestedOffsets.push(offset);
      const slice = ALL_SAMPLE_NEWS.slice(offset, offset + limit);
      const nextOffset =
        offset + slice.length < ALL_SAMPLE_NEWS.length ? offset + slice.length : null;
      return {
        items: slice,
        total: ALL_SAMPLE_NEWS.length,
        nextOffset,
      };
    };

    const fetchNewsBySlug = async (slug: string): Promise<NewsDetail | null> => {
      const matched = ALL_SAMPLE_NEWS.find(
        (item) => getNewsItemSlug(item, ALL_SAMPLE_NEWS) === slug,
      );
      if (!matched) return null;
      return {
        item: matched,
        related: ALL_SAMPLE_NEWS.filter((item) => item.id !== matched.id).slice(0, 3),
        slug: getNewsItemSlug(matched, ALL_SAMPLE_NEWS),
      };
    };

    const NewsRoute = () => <DesktopNewsPage fetchNewsPage={fetchNewsPage} pageSize={2} />;
    const NewsDetailRoute = () => <DesktopNewsDetailPage fetchNewsBySlug={fetchNewsBySlug} />;

    const screen = render(() => (
      <MemoryRouter
        history={history}
        root={(routeProps) => <DesktopShell>{routeProps.children}</DesktopShell>}
      >
        <Route path="/es/novedades" component={NewsRoute} />
        <Route path="/es/novedades/:newsSlug" component={NewsDetailRoute} />
        <Route path="/en/news" component={NewsRoute} />
        <Route path="/en/news/:newsSlug" component={NewsDetailRoute} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Todas las novedades/i }))
      .toBeVisible();
    await expect.element(screen.getByText("4 novedades")).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: "Laminado de cejas Elan" }))
      .toBeVisible();
    await expect
      .element(
        screen.getByRole("heading", { level: 2, name: "Extensiones de pestañas pelo a pelo" }),
      )
      .toBeVisible();

    const sentinel = await screen.getByTestId("news-scroll-sentinel").query();
    if (sentinel) {
      sentinel.scrollIntoView({ block: "center" });
    }

    await expect
      .element(screen.getByRole("heading", { level: 2, name: "DiarioSur habla de nosotras" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 2, name: "Nuevas tarjetas regalo In&Out" }))
      .toBeVisible();
    await expect
      .element(screen.getByText("Has llegado al final de todas nuestras novedades."))
      .toBeVisible();
    expect(requestedOffsets).toContain(0);
    expect(requestedOffsets).toContain(2);

    // Clicking "Leer más" navigates to the SEO detail page URL
    const readMoreLink = screen.getByRole("link", { name: /Leer más/i }).first();
    await expect
      .element(readMoreLink)
      .toHaveAttribute("href", "/es/novedades/laminado-de-cejas-elan");
    await readMoreLink.click();

    expect(history.get()).toContain("/es/novedades/laminado-de-cejas-elan");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Laminado de cejas Elan" }))
      .toBeVisible();
    await expect
      .element(screen.getByText("Cejas perfectas y definidas durante 6 semanas."))
      .toBeVisible();

    // Switching ES -> EN preserves the SEO detail route and displays translated English content
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toContain("/en/news/laminado-de-cejas-elan");
    await expect.element(screen.getByRole("link", { name: /Back to news/i })).toBeVisible();
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Elan Brow Lamination" }))
      .toBeVisible();
    await expect
      .element(screen.getByText("Flawless, sculpted brows for up to 6 weeks."))
      .toBeVisible();
  });
});
