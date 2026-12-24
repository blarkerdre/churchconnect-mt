import { describe, expect, it } from "vitest";
import { careStatusCounts, lifeEventCareStatus, lifeEventTitle, matchesRecordFilters } from "./pastoral-records";

describe("life event stage as a case status", () => {
  it("follows approval, rejection and completion", () => {
    expect(lifeEventCareStatus("awaiting_leader")).toBe("Open");
    expect(lifeEventCareStatus("awaiting_altar_ministry")).toBe("In Progress");
    expect(lifeEventCareStatus("approved")).toBe("In Progress");
    expect(lifeEventCareStatus("completed")).toBe("Resolved");
    expect(lifeEventCareStatus("rejected")).toBe("Closed");
  });
});

describe("combined pastoral totals", () => {
  it("counts cases and life events together", () => {
    const counts = careStatusCounts(
      [{ status: "Open" }, { status: "Resolved" }],
      [{ stage: "awaiting_leader" }, { stage: "approved" }, { stage: "rejected" }],
    );
    expect(counts).toEqual({ total: 5, Open: 2, "In Progress": 1, Resolved: 1, Closed: 1 });
  });
});

describe("record filters", () => {
  const record = { text: lifeEventTitle({ subtype: "naming_dedication", subject_name: "Baby Joseph" }), state: "approved", createdAt: "2026-12-10T09:00:00Z" };
  it("matches on search text, stage and date range", () => {
    expect(matchesRecordFilters(record, { search: "joseph", state: "approved", from: "2026-12-01", to: "2026-12-10" })).toBe(true);
    expect(matchesRecordFilters(record, { search: "dedication" })).toBe(true);
  });
  it("rejects a different stage, text or date", () => {
    expect(matchesRecordFilters(record, { state: "completed" })).toBe(false);
    expect(matchesRecordFilters(record, { search: "wedding" })).toBe(false);
    expect(matchesRecordFilters(record, { from: "2026-12-11" })).toBe(false);
    expect(matchesRecordFilters(record, { to: "2026-12-09" })).toBe(false);
  });
});
