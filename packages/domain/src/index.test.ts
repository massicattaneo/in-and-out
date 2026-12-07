import { describe, expect, it } from "vitest";
import {
  getCatalogBeautyPartiesBasePath,
  getCatalogProductsBasePath,
  getCatalogTreatmentsBasePath,
  getNewsItemSlug,
  slugifyCatalogText,
} from "./catalogPaths.js";
import {
  beautyCenterSchema,
  canOperateInCenter,
  publicBonusSchema,
  publicCenterSchema,
  publicTreatmentSchema,
  userRoleSchema,
  type CenterMembership,
} from "./index.js";

describe("domain schemas", () => {
  it("validates user roles", () => {
    expect(userRoleSchema.parse("customer")).toBe("customer");
    expect(userRoleSchema.parse("worker")).toBe("worker");
    expect(userRoleSchema.parse("admin")).toBe("admin");
    expect(() => userRoleSchema.parse("unknown")).toThrow();
  });

  it("validates beauty center objects", () => {
    const center = beautyCenterSchema.parse({
      id: "c1",
      slug: "center-1",
      name: "Beauty Center 1",
    });

    expect(center.active).toBe(true);
  });

  it("checks multi-center membership access", () => {
    const memberships: CenterMembership[] = [
      { userId: "u1", centerId: "c1", role: "worker" },
      { userId: "u1", centerId: "c2", role: "admin" },
    ];

    expect(canOperateInCenter(memberships, "c1")).toBe(true);
    expect(canOperateInCenter(memberships, "c2")).toBe(true);
    expect(canOperateInCenter(memberships, "c3")).toBe(false);
  });

  it("validates public center DTO and strips internal billing fields", () => {
    const parsed = publicCenterSchema.parse({
      _id: "640f8baea6ec0f3ec1f7132d",
      id: "salitre",
      index: 0,
      label: "Salitre",
      color: "#cdfaff",
      address: "C. Salitre, 11, 29002 Málaga",
      phone: "951 131 460",
      mobile: "633 909 103",
      closed: false,
      physical: true,
      billRef: "14",
      bbvaRef: "14",
      rooms: ["Cera", "Faciales"],
      google: {
        latitude: "36.7137894",
        longitude: "-4.4268794",
        placeId: "ChIJB7Rj8ZD3cg0R6eAKD3N_mD4",
        embedSrc: "https://www.google.com/maps/embed?pb=test",
      },
      weeklyHours: [{ dayOfWeek: 1, open: "09:30", close: "20:00" }],
    });

    expect(parsed.id).toBe("salitre");
    expect(parsed.weeklyHours).toEqual([{ dayOfWeek: 1, open: "09:30", close: "20:00" }]);
    expect("billRef" in parsed).toBe(false);
    expect("bbvaRef" in parsed).toBe(false);
    expect("_id" in parsed).toBe(false);
  });

  it("validates public treatment DTO and strips internal operational fields", () => {
    const parsed = publicTreatmentSchema.parse({
      _id: "61546afe46050e003668c1b4",
      id: "TRT-47",
      type: "Depilación con Hilo",
      title: "Cejas con hilo",
      price: 12,
      promoPrice: 10.2,
      promotionTitle: "Promo Cejas",
      position: 1,
      photo: "",
      description: "Diseño de cejas",
      canBookOnline: true,
      creation: 1700000000000,
      active: true,
      averageDuration: 20,
      equipments: ["EQUI-2"],
      needRoom: true,
      deleted: false,
    });

    expect(parsed.id).toBe("TRT-47");
    expect(parsed.promoPrice).toBe(10.2);
    expect("equipments" in parsed).toBe(false);
    expect("needRoom" in parsed).toBe(false);
    expect("creation" in parsed).toBe(false);
    expect("_id" in parsed).toBe(false);
  });

  it("validates public bonus DTO and strips internal fields", () => {
    const parsed = publicBonusSchema.parse({
      _id: "641f447be6e56816dae57219",
      id: "TAR-25",
      position: 1,
      title: "Hilo Cejas (5 sesiones)",
      description: "Bono de cinco sesiones de depilación con hilo de cejas.",
      translations: {
        en: {
          title: "Eyebrow Threading (5 sessions)",
          description: "Pack of five eyebrow threading sessions.",
        },
      },
      price: 40,
      regularPrice: 50,
      credit: 0,
      totalSessions: 5,
      from: 1514761200000,
      to: 4102527599000,
      deleted: false,
      treatments: [
        {
          id: "TRT-47",
          quantity: 5,
          title: "Diseño y depilación de cejas",
          type: "Depilación con Hilo",
          price: 10,
          photo: "",
          averageDuration: 20,
        },
      ],
    });

    expect(parsed.id).toBe("TAR-25");
    expect(parsed.regularPrice).toBe(50);
    expect(parsed.totalSessions).toBe(5);
    expect("_id" in parsed).toBe(false);
    expect("from" in parsed).toBe(false);
    expect("to" in parsed).toBe(false);
    expect("deleted" in parsed).toBe(false);
  });

  it("exports browser-safe catalog path helpers from catalogPaths subpath", () => {
    expect(getCatalogTreatmentsBasePath("es")).toBe("/es/tratamientos");
    expect(getCatalogProductsBasePath("en")).toBe("/en/products");
    expect(getCatalogBeautyPartiesBasePath("es")).toBe("/es/beauty-parties");
    expect(slugifyCatalogText("Depilación con Hilo")).toBe("depilacion-con-hilo");
    expect(getNewsItemSlug({ id: "NOV-1", title: "Nuevo Tratamiento" }, [], "es")).toBe(
      "nuevo-tratamiento",
    );
  });
});
