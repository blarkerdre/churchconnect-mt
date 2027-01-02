import { describe, expect, it } from "vitest";
import { inviteLimitProblem, INVITES_PER_ADDRESS_PER_DAY, INVITES_PER_ADMIN_PER_DAY, mayChangeExistingLevel } from "./rules.ts";

describe("invitation limits", () => {
  it("allows a first invitation", () => {
    expect(inviteLimitProblem({ sentToAddress: 0, createdByCaller: 0, isSuperAdmin: false })).toBeNull();
  });
  it("refuses a fourth invitation email to the same address in a day", () => {
    expect(inviteLimitProblem({ sentToAddress: INVITES_PER_ADDRESS_PER_DAY - 1, createdByCaller: 0, isSuperAdmin: false })).toBeNull();
    expect(inviteLimitProblem({ sentToAddress: INVITES_PER_ADDRESS_PER_DAY, createdByCaller: 0, isSuperAdmin: false })).toMatch(/already been sent/);
  });
  it("refuses more than 100 new invitations from one admin in a day", () => {
    expect(inviteLimitProblem({ sentToAddress: 0, createdByCaller: INVITES_PER_ADMIN_PER_DAY - 1, isSuperAdmin: false })).toBeNull();
    expect(inviteLimitProblem({ sentToAddress: 0, createdByCaller: INVITES_PER_ADMIN_PER_DAY, isSuperAdmin: false })).toMatch(/today's limit/);
  });
  it("does not limit platform admins", () => {
    expect(inviteLimitProblem({ sentToAddress: 50, createdByCaller: 500, isSuperAdmin: true })).toBeNull();
  });
});

describe("mayChangeExistingLevel", () => {
  it("refuses a church admin changing the level of someone who already belongs", () => {
    expect(mayChangeExistingLevel({ callerIsOwner: false, callerIsSuperAdmin: false, targetIsCaller: false })).toBe(false);
  });
  it("allows the church owner or a platform admin, but never on themselves", () => {
    expect(mayChangeExistingLevel({ callerIsOwner: true, callerIsSuperAdmin: false, targetIsCaller: false })).toBe(true);
    expect(mayChangeExistingLevel({ callerIsOwner: false, callerIsSuperAdmin: true, targetIsCaller: false })).toBe(true);
    expect(mayChangeExistingLevel({ callerIsOwner: true, callerIsSuperAdmin: false, targetIsCaller: true })).toBe(false);
  });
});
