import { describe, expect, it } from "vitest";
import { passengerNoticeLimitReached } from "./rules.ts";

describe("passenger ride alerts", () => {
  it("sends a status update once a day per booking", () => {
    expect(passengerNoticeLimitReached("Confirmed", 0)).toBe(false);
    expect(passengerNoticeLimitReached("Confirmed", 1)).toBe(true);
    expect(passengerNoticeLimitReached("Cancelled", 1)).toBe(true);
  });
  it("allows a route update up to three times a day", () => {
    expect(passengerNoticeLimitReached("Pickup Scheduled", 2)).toBe(false);
    expect(passengerNoticeLimitReached("Pickup Scheduled", 3)).toBe(true);
  });
});
