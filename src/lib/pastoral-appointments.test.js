import { describe, expect, it } from "vitest";
import { addDays, appointmentActions, availabilityProblem, safeMeetingLink, slotsForChoice } from "./pastoral-appointments";

const past = "2027-01-01T10:00:00Z";
const future = "2027-03-01T10:00:00Z";
const now = new Date("2027-02-01T10:00:00Z");
const appt = (over = {}) => ({ member_id: "m1", pastor_user_id: "pastor", booked_by: "u1", status: "Scheduled", starts_at: future, ...over });

describe("who can change an appointment", () => {
  it("lets the member cancel their own appointment but not record its outcome", () => {
    const a = appointmentActions({ appointment: appt({ starts_at: past }), userId: "u1", myMemberId: "m1", now });
    expect(a).toEqual({ canCancel: true, canManage: false, canRecordOutcome: false });
  });
  it("stops an admin recording the outcome of their own appointment", () => {
    const a = appointmentActions({ appointment: appt({ starts_at: past }), userId: "u1", isAdmin: true, myMemberId: "m1", now });
    expect(a.canRecordOutcome).toBe(false);
  });
  it("lets the pastor record the outcome only once the time has come", () => {
    expect(appointmentActions({ appointment: appt(), userId: "pastor", now }).canRecordOutcome).toBe(false);
    expect(appointmentActions({ appointment: appt({ starts_at: past }), userId: "pastor", now }).canRecordOutcome).toBe(true);
  });
  it("gives an unrelated member nothing", () => {
    const a = appointmentActions({ appointment: appt(), userId: "u9", myMemberId: "m9", now });
    expect(a).toEqual({ canCancel: false, canManage: false, canRecordOutcome: false });
  });
  it("does not allow a cancelled appointment to be cancelled or changed again", () => {
    const a = appointmentActions({ appointment: appt({ status: "Cancelled" }), userId: "pastor", now });
    expect(a).toEqual({ canCancel: false, canManage: false, canRecordOutcome: false });
  });
});

describe("choosing a time", () => {
  const slots = [
    { pastor_user_id: "a", modes: ["video"], slot_date: "2027-02-02" },
    { pastor_user_id: "b", modes: ["physical", "video"], slot_date: "2027-02-03" },
  ];
  it("only offers times for the chosen kind of meeting and pastor", () => {
    expect(slotsForChoice(slots, { mode: "physical", pastorId: "any" })).toHaveLength(1);
    expect(slotsForChoice(slots, { mode: "video", pastorId: "a" })).toHaveLength(1);
    expect(slotsForChoice(slots, { mode: "physical", pastorId: "a" })).toHaveLength(0);
  });
  it("moves between weeks across a month end", () => {
    expect(addDays("2027-01-29", 7)).toBe("2027-02-05");
  });
});

describe("pastor times", () => {
  const base = { pastor_user_id: "p", kind: "weekly", weekday: "2", start_time: "10:00", end_time: "12:00", modes: ["video"], video_link: "" };
  it("accepts a valid weekly time", () => expect(availabilityProblem(base)).toBeNull());
  it("refuses an end time before the start", () => expect(availabilityProblem({ ...base, end_time: "09:00" })).toMatch(/end time/));
  it("refuses a video link that is not https", () => {
    expect(availabilityProblem({ ...base, video_link: "javascript:alert(1)" })).toMatch(/https/);
    expect(safeMeetingLink("http://example.com")).toBeNull();
    expect(safeMeetingLink("https://meet.example.com/abc")).toBe("https://meet.example.com/abc");
  });
  it("needs only a date for a day off", () => {
    expect(availabilityProblem({ pastor_user_id: "p", kind: "day_off", specific_date: "2027-02-02" })).toBeNull();
  });
});
