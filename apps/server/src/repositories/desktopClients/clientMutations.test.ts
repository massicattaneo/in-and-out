import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { updateDesktopClient } from "./clientMutations.js";

function createInMemoryClientDb(initialUser: Record<string, unknown>) {
  const user: Record<string, unknown> = structuredClone(initialUser);

  const db = {
    collection(name: string) {
      if (name === "users") {
        return {
          findOne: async () => user,
          updateOne: async (
            _filter: Record<string, unknown>,
            update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown> },
          ) => {
            if (update.$set) {
              Object.assign(user, update.$set);
            }
            if (update.$unset) {
              for (const key of Object.keys(update.$unset)) {
                delete user[key];
              }
            }
            return { modifiedCount: 1 };
          },
        };
      }
      if (name === "centers") {
        return { find: () => ({ toArray: async () => [] }) };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;

  return { db, user };
}

describe("updateDesktopClient bounce flag lifecycle", () => {
  it("clears emailBounced and restores bookReminder when email is corrected", async () => {
    const { db, user } = createInMemoryClientDb({
      _id: "c1",
      name: "María",
      surname: "López",
      tel: "600111222",
      email: "maria@gamil.com",
      emailBounced: true,
      emailBouncedAt: 1700000000000,
      emailBounceReason: "550 Bad recipient",
      notes: "",
      notifications: { promotions: "none", bookReminder: "none" },
    });

    const updated = await updateDesktopClient(db, {
      id: "c1",
      name: "María",
      surname: "López",
      tel: "600111222",
      email: "maria@gmail.com",
      notes: "",
      wantsNewsletter: true,
    });

    expect(updated?.email).toBe("maria@gmail.com");
    expect(updated?.emailBounced).toBe(false);
    expect(updated?.emailBounceReason).toBeNull();
    expect(user.emailBounced).toBeUndefined();
    expect(user.emailBouncedAt).toBeUndefined();
    expect(user.emailBounceReason).toBeUndefined();
    expect(user.notifications).toEqual({ promotions: "email", bookReminder: "email" });
  });

  it("keeps emailBounced intact when other fields change without changing email", async () => {
    const { db, user } = createInMemoryClientDb({
      _id: "c2",
      name: "Ana",
      surname: "Ruiz",
      tel: "600333444",
      email: "ana@hotmal.com",
      emailBounced: true,
      emailBouncedAt: 1700000000000,
      emailBounceReason: "550 User unknown",
      notes: "",
      notifications: { promotions: "none", bookReminder: "none" },
    });

    const updated = await updateDesktopClient(db, {
      id: "c2",
      name: "Ana",
      surname: "Ruiz",
      tel: "600333555",
      email: "ANA@hotmal.com",
      notes: "Llamar por teléfono",
      wantsNewsletter: false,
    });

    expect(updated?.emailBounced).toBe(true);
    expect(updated?.emailBounceReason).toBe("550 User unknown");
    expect(user.emailBounced).toBe(true);
    expect(user.notifications).toEqual({ promotions: "none", bookReminder: "none" });
  });
});
