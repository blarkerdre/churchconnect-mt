import { describe, it, expect } from "vitest";
import { deleteProblem, endOfDay, overrideProblem } from "./rules.ts";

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

describe("overriding Personal Sermon Notes access", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const base = { isSelf: false, isSuperAdmin: false, now };
  it("allows granting or blocking with no end date, or one that is still to come", () => {
    expect(overrideProblem({ ...base, mode: "grant", expiresAt: null })).toBeNull();
    expect(overrideProblem({ ...base, mode: "block", expiresAt: endOfDay("2026-12-26") })).toBeNull();
  });
  it("refuses an end date that is already over", () => {
    expect(overrideProblem({ ...base, mode: "grant", expiresAt: endOfDay("2026-12-25") })).toMatch(/today or later/);
  });
  it("always allows removing an override", () => {
    expect(overrideProblem({ ...base, mode: "clear", expiresAt: null })).toBeNull();
  });
  it("refuses platform admins and the admin's own account", () => {
    expect(overrideProblem({ ...base, isSuperAdmin: true, mode: "block", expiresAt: null })).toMatch(/Platform admins/);
    expect(overrideProblem({ ...base, isSelf: true, mode: "grant", expiresAt: null })).toMatch(/your own/);
  });
});
