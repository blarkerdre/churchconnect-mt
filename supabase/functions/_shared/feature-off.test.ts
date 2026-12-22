import { test, expect, vi } from "vitest";
// The server-only database client isn't needed for this pure check.
vi.mock("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({}) }));
import { featureOffIn } from "./sender-guard.ts";
test("feature on when not listed", () => expect(featureOffIn({ disabled_features: ["/trivia"] }, "/sms")).toBe(false));
test("feature off when listed", () => expect(featureOffIn({ disabled_features: ["/sms"] }, "/sms")).toBe(true));
test("feature on with no settings", () => expect(featureOffIn(null, "/phone-call")).toBe(false));
