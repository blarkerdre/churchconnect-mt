import { describe, expect, it } from "vitest";
import { allowedRecipientIds, checkinsMatchingPin, pinHash } from "./rules.ts";

describe("pickup code delivery", () => {
  it("accepts only a code that was issued for the caller's check-in", async () => {
    const checkins = [
      { id: "a", child_id: "c1", pin_code_hash: await pinHash("123456", "a"), dropoff_parent_member_id: null },
      { id: "b", child_id: "c2", pin_code_hash: await pinHash("999999", "b"), dropoff_parent_member_id: null },
    ];
    expect((await checkinsMatchingPin("123456", checkins)).map((c) => c.id)).toEqual(["a"]);
    expect(await checkinsMatchingPin("111111", checkins)).toEqual([]);
  });
  it("sends the code only to adults linked to those children", () => {
    expect(allowedRecipientIds(["p1", "x9", "p1"], ["p1", "p2"])).toEqual(["p1"]);
    expect(allowedRecipientIds(["x9"], ["p1"])).toEqual([]);
  });
});
