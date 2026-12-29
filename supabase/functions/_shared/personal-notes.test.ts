import { describe, it, expect } from "vitest";
import { checkoutTrialEnd, overrideInEffect, personalNotesAccess, personalNotesActive, pickCurrentSubscription, subscriptionPeriodEnd } from "./personal-notes.ts";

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
  it("a no-card free trial ends right at its end date with no extra grace days", () => {
    expect(personalNotesActive({ status: "trialing", stripe_subscription_id: null, current_period_end: at(now + 1000) }, now)).toBe(true);
    expect(personalNotesActive({ status: "trialing", stripe_subscription_id: null, current_period_end: at(now - 1000) }, now)).toBe(false);
    expect(personalNotesActive({ status: "trialing", stripe_subscription_id: "sub_1", current_period_end: at(now - 2 * day) }, now)).toBe(true);
  });
  it("subscribing during a no-card trial keeps remaining days when 48h+ remain, and starts billing right away after the trial", () => {
    const inFiveDays = now + 5 * day;
    expect(checkoutTrialEnd({ status: "trialing", stripe_subscription_id: null, current_period_end: at(inFiveDays) }, now))
      .toBe(Math.floor(inFiveDays / 1000));
    expect(checkoutTrialEnd({ status: "trialing", stripe_subscription_id: null, current_period_end: at(now + day) }, now))
      .toBeUndefined();
    expect(checkoutTrialEnd({ status: "trialing", stripe_subscription_id: null, current_period_end: at(now - day) }, now))
      .toBeUndefined();
    expect(checkoutTrialEnd({ status: "trialing", stripe_subscription_id: "sub_1", current_period_end: at(inFiveDays) }, now))
      .toBeUndefined();
    expect(checkoutTrialEnd(null, now)).toBeUndefined();
  });
  it("a cancelled or failed-payment plan is read-only", () => {
    expect(personalNotesActive({ status: "canceled", current_period_end: at(now + 10 * day) }, now)).toBe(false);
    expect(personalNotesActive({ status: "past_due", current_period_end: at(now + 10 * day) }, now)).toBe(false);
  });
  it("a renewal that is a little late keeps working for 3 days, then stops", () => {
    expect(personalNotesActive({ status: "active", current_period_end: at(now - 2 * day) }, now)).toBe(true);
    expect(personalNotesActive({ status: "active", current_period_end: at(now - 4 * day) }, now)).toBe(false);
  });
  it("an admin grant allows writing without a paid plan", () => {
    expect(personalNotesAccess(null, { mode: "grant", expires_at: null }, now)).toBe(true);
    expect(personalNotesAccess({ status: "canceled", current_period_end: at(now - 30 * day) }, { mode: "grant", expires_at: at(now + day) }, now)).toBe(true);
  });
  it("an admin block makes a paid plan read-only", () => {
    expect(personalNotesAccess({ status: "active", current_period_end: at(now + 10 * day) }, { mode: "block", expires_at: null }, now)).toBe(false);
  });
  it("an override stops counting once its end date has passed", () => {
    expect(overrideInEffect({ mode: "grant", expires_at: at(now - day) }, now)).toBe(null);
    expect(personalNotesAccess(null, { mode: "grant", expires_at: at(now - day) }, now)).toBe(false);
    expect(personalNotesAccess({ status: "active", current_period_end: at(now + 10 * day) }, { mode: "block", expires_at: at(now - day) }, now)).toBe(true);
  });
  it("with no override the paid plan decides", () => {
    expect(personalNotesAccess({ status: "active", current_period_end: at(now + 10 * day) }, null, now)).toBe(true);
    expect(personalNotesAccess(null, null, now)).toBe(false);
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
