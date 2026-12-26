import { describe, it, expect } from "vitest";
import { deleteProblem } from "./rules.ts";

describe("deleting a Personal Sermon Notes account", () => {
  it("allows an account that belongs to no church", () => {
    expect(deleteProblem({ isSelf: false, isSuperAdmin: false, churchCount: 0 })).toBeNull();
  });
  it("refuses someone who belongs to a church", () => {
    expect(deleteProblem({ isSelf: false, isSuperAdmin: false, churchCount: 1 })).toMatch(/belongs to a church/);
  });
  it("refuses someone still waiting to join a church", () => {
    expect(deleteProblem({ isSelf: false, isSuperAdmin: false, churchCount: 0, awaitingChurch: true })).toMatch(/waiting to join/);
  });
  it("refuses platform admins and the admin's own account", () => {
    expect(deleteProblem({ isSelf: false, isSuperAdmin: true, churchCount: 0 })).toMatch(/Platform admin/);
    expect(deleteProblem({ isSelf: true, isSuperAdmin: false, churchCount: 0 })).toMatch(/your own account/);
  });
});
