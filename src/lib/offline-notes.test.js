import { describe, expect, it } from "vitest";
import {
  accessSnapshot, addChange, applyChanges, offlineCanWrite, queueChange, readQueue, syncQueue, withDeviceCopy,
  OFFLINE_COPY_SUFFIX,
} from "@/lib/offline-notes";

function memoryStore() {
  const map = new Map();
  return { get: async (k) => map.get(k), set: async (k, v) => { map.set(k, v); } };
}

// A tiny stand-in for the notes table.
function fakeClient(rows, { fail } = {}) {
  let tick = 0;
  const stamp = () => `2027-01-01T00:00:${String(++tick).padStart(2, "0")}.000Z`;
  return {
    rows,
    from() {
      const q = { filters: {}, op: "select", payload: null };
      const api = {
        insert(payload) { q.op = "insert"; q.payload = payload; return api; },
        update(payload) { q.op = "update"; q.payload = payload; return api; },
        select() { return api; },
        eq(col, val) { q.filters[col] = val; return api; },
        async maybeSingle() {
          if (fail) return { data: null, error: fail };
          if (q.op === "insert") {
            if (rows.some((r) => r.id === q.payload.id)) return { data: null, error: { code: "23505", message: "duplicate key" } };
            const row = { ...q.payload, updated_at: stamp() };
            rows.push(row);
            return { data: row, error: null };
          }
          const row = rows.find((r) => r.id === q.filters.id && r.user_id === q.filters.user_id);
          if (q.op === "update") {
            if (!row) return { data: null, error: null };
            Object.assign(row, q.payload, { updated_at: stamp() });
          }
          return { data: row || null, error: null };
        },
      };
      return api;
    },
  };
}

const fields = (over = {}) => ({ title: "Faith", speaker: null, category: null, service_date: "2027-01-03", content: "<p>Hi</p>", folder_id: null, ...over });

describe("offline sermon notes", () => {
  it("shows notes written offline and offline edits straight away", () => {
    const saved = [{ id: "a", title: "Old", content: "x", updated_at: "t1" }];
    let queue = addChange([], { type: "create", id: "n1", fields: fields(), at: "t2" });
    queue = addChange(queue, { type: "update", id: "a", fields: { title: "New" }, base_updated_at: "t1", at: "t3" });
    const shown = applyChanges(saved, queue, "u1");
    expect(shown.map((n) => n.id)).toEqual(["n1", "a"]);
    expect(shown[1].title).toBe("New");
    expect(shown.every((n) => n._pending)).toBe(true);
  });

  it("folds repeat edits of one note into a single waiting change", () => {
    let queue = addChange([], { type: "create", id: "n1", fields: fields(), at: "t1" });
    queue = addChange(queue, { type: "update", id: "n1", fields: { content: "<p>More</p>" }, at: "t2" });
    expect(queue).toHaveLength(1);
    expect(queue[0].type).toBe("create");
    expect(queue[0].fields.content).toBe("<p>More</p>");
  });

  it("saves offline notes and edits online once back", async () => {
    const store = memoryStore();
    const client = fakeClient([{ id: "a", user_id: "u1", title: "Old", updated_at: "2027-01-01T00:00:00.000Z" }]);
    await queueChange("u1", { type: "create", id: "n1", fields: fields() }, store);
    await queueChange("u1", { type: "update", id: "a", fields: fields({ title: "Edited" }), base_updated_at: "2027-01-01T00:00:00.000Z" }, store);
    const result = await syncQueue("u1", client, store);
    expect(result).toMatchObject({ saved: 2, copied: 0, stopped: null, remaining: 0 });
    expect(client.rows.find((r) => r.id === "a").title).toBe("Edited");
    expect(client.rows.some((r) => r.id === "n1")).toBe(true);
  });

  it("keeps both versions when the note was also changed on another device", async () => {
    const store = memoryStore();
    const client = fakeClient([{ id: "a", user_id: "u1", title: "Other device", updated_at: "2027-01-02T00:00:00.000Z" }]);
    await queueChange("u1", { type: "update", id: "a", fields: fields({ title: "Mine" }), base_updated_at: "2027-01-01T00:00:00.000Z" }, store);
    const result = await syncQueue("u1", client, store);
    expect(result).toMatchObject({ saved: 0, copied: 1, remaining: 0 });
    expect(client.rows.find((r) => r.id === "a").title).toBe("Other device");
    expect(client.rows.map((r) => r.title)).toContain(`Mine${OFFLINE_COPY_SUFFIX}`);
  });

  it("keeps changes waiting when there is no internet or the plan has ended", async () => {
    for (const [fail, stopped] of [[{ message: "TypeError: Failed to fetch" }, "offline"], [{ code: "42501", message: "new row violates row-level security policy" }, "blocked"]]) {
      const store = memoryStore();
      await queueChange("u1", { type: "create", id: "n1", fields: fields() }, store);
      const result = await syncQueue("u1", fakeClient([], { fail }), store);
      expect(result).toMatchObject({ saved: 0, stopped, remaining: 1 });
      expect(await readQueue("u1", store)).toHaveLength(1);
    }
  });

  it("does not save a note twice when a sync is repeated", async () => {
    const store = memoryStore();
    const client = fakeClient([{ id: "n1", user_id: "u1", title: "Faith", updated_at: "2027-01-01T00:00:00.000Z" }]);
    await queueChange("u1", { type: "create", id: "n1", fields: fields() }, store);
    const result = await syncQueue("u1", client, store);
    expect(result.remaining).toBe(0);
    expect(client.rows).toHaveLength(1);
  });

  it("falls back to the copy on the device only when there is no internet", async () => {
    const store = memoryStore();
    await store.set("device-owner", "u1");
    expect(await withDeviceCopy("u1:k", async () => [1, 2], store)).toEqual([1, 2]);
    expect(await withDeviceCopy("u1:k", async () => { throw new Error("Failed to fetch"); }, store)).toEqual([1, 2]);
    await expect(withDeviceCopy("u1:k", async () => { throw new Error("permission denied"); }, store)).rejects.toThrow("permission denied");
  });

  it("never shows a copy to anyone but the account the device belongs to", async () => {
    const store = memoryStore();
    await store.set("device-owner", "u1");
    await store.set("u2:notes", ["someone else's note"]);
    await expect(withDeviceCopy("u2:notes", async () => { throw new Error("Failed to fetch"); }, store)).rejects.toThrow("Failed to fetch");
    const unowned = memoryStore();
    await unowned.set("u1:notes", ["left behind"]);
    await expect(withDeviceCopy("u1:notes", async () => { throw new Error("Failed to fetch"); }, unowned)).rejects.toThrow("Failed to fetch");
  });

  it("stops offline editing when a free trial or time-limited access has run out", () => {
    const trial = accessSnapshot({ canWrite: true, church: false, superAdmin: false, status: { active: true, plan_active: true, subscription: { status: "trialing", has_stripe_subscription: false, current_period_end: "2027-01-12T14:24:00Z" } } });
    expect(offlineCanWrite(trial, new Date("2027-01-10T00:00:00Z"))).toBe(true);
    expect(offlineCanWrite(trial, new Date("2027-01-13T00:00:00Z"))).toBe(false);
    const paid = accessSnapshot({ canWrite: true, church: false, superAdmin: false, status: { active: true, plan_active: true, subscription: { status: "active", has_stripe_subscription: true, current_period_end: "2027-01-12T14:24:00Z" } } });
    expect(offlineCanWrite(paid, new Date("2027-02-01T00:00:00Z"))).toBe(false);
    expect(offlineCanWrite(paid, new Date("2027-01-10T00:00:00Z"))).toBe(true);
    expect(offlineCanWrite(accessSnapshot({ canWrite: false }), new Date())).toBe(false);
    expect(offlineCanWrite(undefined)).toBe(false);
  });
});
