import { describe, it, expect } from "vitest";
import { reminderDue } from "./event-reminder.ts";

const ev = { event_date: "2027-01-10", start_time: "18:00:00", reminder_days_before: [3, 1], reminder_hours_before: [6, 1] };
const at = (iso: string) => reminderDue(ev, new Date(iso));

describe("event reminders", () => {
  it("sends a day reminder once a day, not every hour", () => {
    expect(at("2027-01-07T07:00:00Z").notify).toBe(true);
    expect(at("2027-01-07T08:00:00Z").notify).toBe(false);
    expect(at("2027-01-09T07:00:00Z").notify).toBe(true);
    expect(at("2027-01-08T07:00:00Z").notify).toBe(false);
  });
  it("sends each hour reminder and keeps going until the last one", () => {
    const six = at("2027-01-10T12:00:00Z");
    expect(six.notify).toBe(true);
    expect(six.done).toBe(false);
    expect(at("2027-01-10T13:00:00Z").notify).toBe(false);
    const one = at("2027-01-10T17:00:00Z");
    expect(one.notify).toBe(true);
    expect(one.done).toBe(true);
  });
  it("is finished after the event has started", () => {
    const r = at("2027-01-10T19:00:00Z");
    expect(r.notify).toBe(false);
    expect(r.done).toBe(true);
  });
});
