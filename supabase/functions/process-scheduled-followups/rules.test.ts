import { describe, expect, it } from "vitest";
import { authorMayMessageFollowup, followupEmailLimitProblem } from "./rules.ts";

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

describe("followupEmailLimitProblem", () => {
  it("allows up to 3 emails about one follow-up in a day, for admins too", () => {
    expect(followupEmailLimitProblem({ sentForFollowupLastDay: 2, sentByAuthorLastDay: 0, authorIsAdmin: true })).toBeNull();
    expect(followupEmailLimitProblem({ sentForFollowupLastDay: 3, sentByAuthorLastDay: 0, authorIsAdmin: true })).toMatch(/3 follow-up emails/);
  });
  it("caps a non-admin author at 50 a day but not a church admin", () => {
    expect(followupEmailLimitProblem({ sentForFollowupLastDay: 0, sentByAuthorLastDay: 49, authorIsAdmin: false })).toBeNull();
    expect(followupEmailLimitProblem({ sentForFollowupLastDay: 0, sentByAuthorLastDay: 50, authorIsAdmin: false })).toMatch(/50 follow-up emails/);
    expect(followupEmailLimitProblem({ sentForFollowupLastDay: 0, sentByAuthorLastDay: 50, authorIsAdmin: true })).toBeNull();
  });
});
