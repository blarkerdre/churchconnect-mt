import { describe, it, expect } from "vitest";
import { personalNotesActive, pickCurrentSubscription, subscriptionPeriodEnd } from "./personal-notes.ts";

const now = Date.parse("2026-12-26T12:00:00Z");
const day = 24 * 60 * 60 * 1000;
const at = (ms: number) => new Date(ms).toISOString();

describe("personal Sermon Notes plan", () => {
  it("no plan means notes are read-only", () => {
    expect(personalNotesActive(null, now)).toBe(false);
    expect(personalNotesActive({ status: "none", current_period_end: null }, now)).toBe(false);
  });
  it("a paid plan or a free trial allows writing", () => {
    expect(personalNotesActive({ status: "active", current_period_end: at(now + 10 * day) }, now)).toBe(true);
    expect(personalNotesActive({ status: "trialing", current_period_end: at(now + 5 * day) }, now)).toBe(true);
  });
  it("a cancelled or failed-payment plan is read-only", () => {
    expect(personalNotesActive({ status: "canceled", current_period_end: at(now + 10 * day) }, now)).toBe(false);
    expect(personalNotesActive({ status: "past_due", current_period_end: at(now + 10 * day) }, now)).toBe(false);
  });
  it("a renewal that is a little late keeps working for 3 days, then stops", () => {
    expect(personalNotesActive({ status: "active", current_period_end: at(now - 2 * day) }, now)).toBe(true);
    expect(personalNotesActive({ status: "active", current_period_end: at(now - 4 * day) }, now)).toBe(false);
  });
  it("the running subscription wins over an older cancelled one", () => {
    const picked = pickCurrentSubscription([
      { id: "old", status: "canceled", created: 300 },
      { id: "live", status: "active", created: 200 },
    ] as any);
    expect((picked as any).id).toBe("live");
    expect(pickCurrentSubscription([])).toBe(null);
  });
  it("reads the paid-until date from either place Stripe reports it", () => {
    expect(subscriptionPeriodEnd({ current_period_end: 1800000000 })).toBe(at(1800000000 * 1000));
    expect(subscriptionPeriodEnd({ items: { data: [{ current_period_end: 1800000000 }] } })).toBe(at(1800000000 * 1000));
    expect(subscriptionPeriodEnd({})).toBe(null);
  });
});
