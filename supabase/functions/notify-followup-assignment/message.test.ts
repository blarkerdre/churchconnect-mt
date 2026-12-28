import { describe, expect, it } from "vitest";
import { EVENTS, followupNotice, noticeRecipients, isOverdue } from "./message.ts";
describe("Follow-up notification rules", () => {
  it("every alert has email wording and a private text", () => {
    for (const event of EVENTS) {
      const n = followupNotice(event,"In Progress","2026-12-24");
      expect(n.heading.length).toBeGreaterThan(0);
      expect(n.intro).toContain("Follow-ups");
      expect(n.sms).toContain("Follow-ups");
      expect(n.sms).not.toMatch(/https?:|2026|In Progress/);
    }
  });
  it("assignments go to the responsible worker, not the member receiving care", () => {
    expect(noticeRecipients("assigned",{assigned_to:"worker",created_by:"creator"},"creator")).toEqual(["worker"]);
  });
  it("new tasks alert only the assigned person and unassigned tasks alert nobody", () => {
    expect(noticeRecipients("created",{assigned_to:"worker",created_by:"creator"},"creator")).toEqual(["worker"]);
    expect(noticeRecipients("created",{assigned_to:null,created_by:"creator"},"creator")).toEqual([]);
  });
  it("reassignment alerts only the new assignee", () => {
    expect(noticeRecipients("assigned",{assigned_to:"new-worker",created_by:"creator"},"admin")).toEqual(["new-worker"]);
  });
  it("status updates reach creator and worker except the person making the change", () => {
    expect(noticeRecipients("status_changed",{assigned_to:"worker",created_by:"creator"},"worker")).toEqual(["creator"]);
  });
  it("sign-post updates reach referrer and leader once, excluding the author", () => {
    expect(noticeRecipients("referral_updated",{referred_by:"referrer",assigned_leader_id:"leader"},"leader")).toEqual(["referrer"]);
    expect(noticeRecipients("referral_updated",{referred_by:"same",assigned_leader_id:"same"},null)).toEqual(["same"]);
  });
  it("overdue reminders exclude completed, cancelled and not-yet-due tasks", () => {
    expect(isOverdue("Pending","2026-12-24","2026-12-25")).toBe(true);
    expect(isOverdue("In Progress","2026-12-24","2026-12-25")).toBe(true);
    for (const status of ["Completed","Cancelled"]) expect(isOverdue(status,"2026-12-24","2026-12-25")).toBe(false);
    expect(isOverdue("Pending","2026-12-25","2026-12-25")).toBe(false);
    expect(isOverdue("Pending",null,"2026-12-25")).toBe(false);
  });
});
