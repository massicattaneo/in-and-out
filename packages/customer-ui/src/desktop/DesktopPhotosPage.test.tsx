import type { PublicGalleryPhoto } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Route } from "@solidjs/router";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-solid";
import { DesktopGallerySection } from "./DesktopGallerySection";
import { DesktopPhotosPage } from "./DesktopPhotosPage";
import { DesktopShell } from "./DesktopShell";
import { selectFeaturedGalleryPhotos } from "./galleryCatalog";

function buildMockGalleryPhotos(): PublicGalleryPhoto[] {
  const photos: PublicGalleryPhoto[] = [
    {
      id: "center-1",
      category: "centers",
      title: { es: "Centro Puerta Nueva", en: "Puerta Nueva Studio" },
      featured: true,
      order: 10,
      urlMobile: "/google/drive/fotos/mobile.center-1.jpg",
      urlTablet: "/google/drive/fotos/tablet.center-1.jpg",
      urlDesktop: "/google/drive/fotos/desktop.center-1.jpg",
    },
    {
      id: "brows-1",
      category: "brows",
      title: { es: "Nanobrows Málaga", en: "Nanobrows Málaga" },
      featured: true,
      order: 20,
      urlMobile: "/google/drive/fotos/mobile.brows-1.jpg",
      urlTablet: "/google/drive/fotos/tablet.brows-1.jpg",
      urlDesktop: "/google/drive/fotos/desktop.brows-1.jpg",
    },
    {
      id: "party-1",
      category: "parties",
      title: { es: "Beauty Parties privadas con amigas", en: "Private Beauty Parties" },
      featured: true,
      order: 30,
      urlMobile: "/google/drive/fotos/mobile.party-1.jpg",
      urlTablet: "/google/drive/fotos/tablet.party-1.jpg",
      urlDesktop: "/google/drive/fotos/desktop.party-1.jpg",
    },
    {
      id: "party-2",
      category: "parties",
      title: { es: "Celebraciones Beauty Party", en: "Beauty Party celebrations" },
      featured: false,
      order: 40,
      urlMobile: "/google/drive/fotos/mobile.party-2.jpg",
      urlTablet: "/google/drive/fotos/tablet.party-2.jpg",
      urlDesktop: "/google/drive/fotos/desktop.party-2.jpg",
    },
    {
      id: "party-3",
      category: "parties",
      title: { es: "Mesa de bienvenida Beauty Party", en: "Beauty Party welcome table" },
      featured: false,
      order: 50,
      urlMobile: "/google/drive/fotos/mobile.party-3.jpg",
      urlTablet: "/google/drive/fotos/tablet.party-3.jpg",
      urlDesktop: "/google/drive/fotos/desktop.party-3.jpg",
    },
  ];

  // Add 25 more facial photos so total = 30 (> 24 page size) to test load-more pagination
  for (let i = 1; i <= 25; i += 1) {
    photos.push({
      id: `facial-${i}`,
      category: "facials",
      title: { es: `Tratamiento facial ${i}`, en: `Facial treatment ${i}` },
      featured: i <= 3,
      order: 50 + i * 10,
      urlMobile: `/uploads/fotos/mobile.facial-${i}.jpg`,
      urlTablet: `/uploads/fotos/tablet.facial-${i}.jpg`,
      urlDesktop: `/uploads/fotos/desktop.facial-${i}.jpg`,
    });
  }
  return photos;
}

describe("DesktopPhotosPage & DesktopGallerySection", () => {
  it("returns strictly the photos marked as featured without backfilling non-featured ones", () => {
    const photos = buildMockGalleryPhotos();
    const featured = selectFeaturedGalleryPhotos(photos);
    expect(featured.length).toBe(6);
    expect(featured.every((p) => p.featured)).toBe(true);

    const onlyTwoFeatured = photos.map((p, idx) => ({ ...p, featured: idx < 2 }));
    expect(selectFeaturedGalleryPhotos(onlyTwoFeatured).map((p) => p.id)).toEqual([
      "center-1",
      "brows-1",
    ]);
  });

  it("renders the gallery page with category filters, lightbox navigation, and ES/EN locale switch", async () => {
    const mockPhotos = buildMockGalleryPhotos();
    const history = createMemoryHistory();
    history.set({ value: "/es/fotos" });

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
            initialGalleryPhotos={mockPhotos}
            showWelcomeModal={false}
            showFeedbackModal={false}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es/fotos" component={DesktopPhotosPage} />
        <Route path="/en/photos" component={DesktopPhotosPage} />
      </MemoryRouter>
    ));

    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Galería de fotos/i }))
      .toBeVisible();
    await expect.element(screen.getByRole("tab", { name: /Todas \(30\)/i })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: /Mostrar más fotos/i })).toBeVisible();

    // Filter to Beauty Parties (3 photos) -> load more button disappears
    await screen.getByRole("tab", { name: /Beauty Parties \(3\)/i }).click();
    await expect
      .element(screen.getByRole("button", { name: /Mostrar más fotos/i }))
      .not.toBeInTheDocument();

    // Open lightbox on first Beauty Party photo and navigate to next
    await screen
      .getByRole("button", { name: /Ampliar foto: Beauty Parties privadas/i })
      .click();
    await expect.element(screen.getByRole("dialog")).toBeVisible();
    await expect.element(screen.getByText("1 / 3")).toBeVisible();

    await screen.getByRole("button", { name: /Siguiente foto/i }).click();
    await expect.element(screen.getByText("2 / 3")).toBeVisible();

    await screen.getByRole("button", { name: /Cerrar visor/i }).click();
    await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();

    // Switch locale ES -> EN
    await screen.getByRole("button", { name: "EN", exact: true }).click();
    expect(history.get()).toBe("/en/photos");
    await expect
      .element(screen.getByRole("heading", { level: 1, name: /Photo gallery/i }))
      .toBeVisible();
  });

  it("renders the homepage Bento gallery section, footer link, and search gallery pill", async () => {
    const mockPhotos = buildMockGalleryPhotos();
    const history = createMemoryHistory();
    history.set({ value: "/es" });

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
            initialGalleryPhotos={mockPhotos}
            showWelcomeModal={false}
            showFeedbackModal={false}
          >
            {routeProps.children}
          </DesktopShell>
        )}
      >
        <Route path="/es" component={DesktopGallerySection} />
      </MemoryRouter>
    ));

    await expect
      .element(
        screen.getByRole("heading", { level: 2, name: /Resultados reales y espacios con alma/i }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: /Ver galería completa \(30 fotos\)/i }))
      .toHaveAttribute("href", "/es/fotos");

    // Footer links to /es/fotos
    await expect
      .element(screen.getByRole("contentinfo").getByRole("link", { name: /^Galería de fotos$/i }))
      .toHaveAttribute("href", "/es/fotos");

    // Opening header search reveals the promo-style gallery shortcut pill
    await screen.getByRole("button", { name: /Buscar tratamientos/i }).click();
    await expect
      .element(screen.getByRole("banner").getByRole("link", { name: /Galería de fotos/i }))
      .toHaveAttribute("href", "/es/fotos");
  });
});
