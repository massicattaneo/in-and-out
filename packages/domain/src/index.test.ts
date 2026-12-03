import { describe, expect, it } from "vitest";
import {
  beautyCenterSchema,
  canOperateInCenter,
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
});
