import { describe, expect, it } from "vitest";
import { allowedRecipientIds, checkinsMatchingPin } from "./rules.ts";

describe("pickup code delivery", () => {
  it("accepts only check-ins the database confirmed for this code", () => {
    const checkins = [
      { id: "a", child_id: "c1", dropoff_parent_member_id: null },
      { id: "b", child_id: "c2", dropoff_parent_member_id: null },
    ];
    expect(checkinsMatchingPin(checkins, ["a"]).map((c) => c.id)).toEqual(["a"]);
    expect(checkinsMatchingPin(checkins, ["zz"])).toEqual([]);
    expect(checkinsMatchingPin(checkins, null)).toEqual([]);
  });
  it("sends the code only to adults linked to those children", () => {
    expect(allowedRecipientIds(["p1", "x9", "p1"], ["p1", "p2"])).toEqual(["p1"]);
    expect(allowedRecipientIds(["x9"], ["p1"])).toEqual([]);
  });
});
