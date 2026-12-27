import { describe, expect, it } from "vitest";
import { registrationMayTidyAccess } from "./rules.ts";

describe("registration and church access", () => {
  it("does nothing for someone without access to the church", () => {
    expect(registrationMayTidyAccess({ emailConfirmed: true, emailMatches: true, alreadyHasAccess: false })).toBe(false);
  });
  it("only tidies rows for an existing member registering themselves", () => {
    expect(registrationMayTidyAccess({ emailConfirmed: true, emailMatches: true, alreadyHasAccess: true })).toBe(true);
    expect(registrationMayTidyAccess({ emailConfirmed: false, emailMatches: true, alreadyHasAccess: true })).toBe(false);
    expect(registrationMayTidyAccess({ emailConfirmed: true, emailMatches: false, alreadyHasAccess: true })).toBe(false);
  });
});
