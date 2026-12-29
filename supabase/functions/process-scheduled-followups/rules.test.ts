import { describe, expect, it } from "vitest";
import { authorMayMessageFollowup } from "./rules.ts";

describe("authorMayMessageFollowup", () => {
  it("allows church admins on any follow-up", () => {
    expect(authorMayMessageFollowup("a", { assigned_to: "b", created_by: "c" }, true)).toBe(true);
  });
  it("allows the assigned person and the creator", () => {
    expect(authorMayMessageFollowup("a", { assigned_to: "a", created_by: "c" }, false)).toBe(true);
    expect(authorMayMessageFollowup("a", { assigned_to: null, created_by: "a" }, false)).toBe(true);
  });
  it("refuses a leader who is not on the follow-up, and unknown authors", () => {
    expect(authorMayMessageFollowup("a", { assigned_to: "b", created_by: "c" }, false)).toBe(false);
    expect(authorMayMessageFollowup(null, { assigned_to: null, created_by: null }, false)).toBe(false);
  });
});
