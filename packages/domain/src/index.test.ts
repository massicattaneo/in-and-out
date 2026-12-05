import { describe, expect, it } from "vitest";
import {
  beautyCenterSchema,
  canOperateInCenter,
  publicCenterSchema,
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
});
