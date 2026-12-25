import { describe, it, expect } from "vitest";
import { refundedFraction } from "./topup-refund.ts";
describe("refunded top-ups", () => {
  it("nothing taken back when not refunded", () => expect(refundedFraction({ amount: 1000, amount_refunded: 0 })).toBe(0));
  it("full refund takes everything back", () => expect(refundedFraction({ amount: 1000, amount_refunded: 1000, refunded: true })).toBe(1));
  it("a dispute takes everything back", () => expect(refundedFraction({ amount: 1000, amount_refunded: 0, disputed: true })).toBe(1));
  it("part refund takes the same share back", () => expect(refundedFraction({ amount: 1000, amount_refunded: 250 })).toBe(0.25));
  it("missing charge takes nothing back", () => expect(refundedFraction(null)).toBe(0));
});
