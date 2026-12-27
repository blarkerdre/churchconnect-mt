import { describe, it, expect, vi } from "vitest";
// The server-only database client is not needed for this pure check.
vi.mock("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({}) }));
import { premiumRateNumber } from "./sender-guard.ts";

describe("premiumRateNumber", () => {
  it("blocks premium-rate, personal and special-service numbers", () => {
    for (const n of ["+449011234567", "+447012345678", "+448712345678", "+448451234567", "+19005551234"]) {
      expect(premiumRateNumber(n)).toBe(true);
    }
  });
  it("allows ordinary mobiles and landlines", () => {
    for (const n of ["+447911123456", "+442920123456", "+441189123456", "+447624123456", "+12025550123", "+2348031234567"]) {
      expect(premiumRateNumber(n)).toBe(false);
    }
  });
});
