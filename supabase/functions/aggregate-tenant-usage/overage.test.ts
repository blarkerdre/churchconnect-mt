import { describe, it, expect } from "vitest";
import { periodsToRun, unbilledOverage } from "./overage.ts";

describe("unbilledOverage", () => {
  it("charges only the units not yet billed this month", () => {
    expect(unbilledOverage({ overageUnits: 120, unitPrice: 0.05, allowOverage: true, billedUnits: 100 })).toEqual({ units: 20, amount: 1 });
  });
  it("charges nothing when a repeated run finds no new usage", () => {
    expect(unbilledOverage({ overageUnits: 100, unitPrice: 0.05, allowOverage: true, billedUnits: 100 })).toEqual({ units: 0, amount: 0 });
  });
  it("never goes negative when more was billed than is now counted", () => {
    expect(unbilledOverage({ overageUnits: 80, unitPrice: 0.05, allowOverage: true, billedUnits: 100 }).units).toBe(0);
  });
  it("charges nothing when the plan does not allow extra usage or has no price", () => {
    expect(unbilledOverage({ overageUnits: 50, unitPrice: 0.05, allowOverage: false, billedUnits: 0 }).amount).toBe(0);
    expect(unbilledOverage({ overageUnits: 50, unitPrice: 0, allowOverage: true, billedUnits: 0 }).amount).toBe(0);
  });
});

describe("periodsToRun", () => {
  it("covers only the current month on an ordinary day", () => {
    const p = periodsToRun(new Date("2027-03-15T02:10:00Z"));
    expect(p.map((x) => [x.ps, x.pe, x.closed])).toEqual([["2027-03-01", "2027-03-31", false]]);
  });
  it("also closes last month on the 1st, across a year end", () => {
    const p = periodsToRun(new Date("2027-01-01T02:10:00Z"));
    expect(p.map((x) => [x.ps, x.pe, x.closed])).toEqual([["2026-12-01", "2026-12-31", true], ["2027-01-01", "2027-01-31", false]]);
  });
});
