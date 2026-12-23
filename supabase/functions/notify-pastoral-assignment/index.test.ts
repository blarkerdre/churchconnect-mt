import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ scheduler: false, getUser: vi.fn(), lookup: vi.fn() }));
vi.mock("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({
  auth: { getUser: state.getUser },
  from: () => { const q = { select: () => q, eq: () => q, maybeSingle: state.lookup }; return q; },
}) }));
vi.mock("npm:@supabase/supabase-js@2/cors", () => ({ corsHeaders: {} }));
vi.mock("npm:zod@3", async () => await import("zod"));
vi.mock("../_shared/scheduler-auth.ts", () => ({ isAuthorizedScheduler: async () => state.scheduler }));
vi.mock("../_shared/sms-sender.ts", () => ({ resolveSmsFrom: vi.fn() }));
vi.mock("../_shared/sms-quota.ts", () => ({ checkSmsQuota: vi.fn() }));
vi.mock("../_shared/managed-email.ts", () => ({ sendRawManagedEmail: vi.fn() }));
vi.mock("../_shared/notice-dedupe.ts", () => ({ emailSentRecently: vi.fn(), smsSentRecently: vi.fn() }));
vi.mock("../_shared/sender-guard.ts", () => ({ tenantSuspended: vi.fn(), featureDisabled: vi.fn() }));
let handler: (req: Request) => Promise<Response>;
beforeAll(async () => {
  vi.stubGlobal("Deno", { env: { get: () => "test-only" }, serve: (fn: typeof handler) => { handler = fn; } });
  await import("./index.ts");
});
beforeEach(() => {
  state.scheduler = false;
  state.getUser.mockResolvedValue({ data: { user: { id: "caller" } } });
  state.lookup.mockResolvedValue({ data: null, error: null });
});
describe("pastoral assignment notification access", () => {
  it("refuses requests without sign-in or trusted job authentication", async () => {
    expect((await handler(new Request("https://example.test", { method: "POST", body: "{}" }))).status).toBe(401);
  });
  it("requires valid church and case identifiers from signed-in callers", async () => {
    expect((await handler(new Request("https://example.test", { method: "POST", headers: { Authorization: "Bearer test" }, body: "{}" }))).status).toBe(400);
  });
  it("accepts trusted background authentication but will not send for a missing case", async () => {
    state.scheduler = true;
    expect((await handler(new Request("https://example.test", { method: "POST", body: JSON.stringify({ case_id: "00000000-0000-4000-8000-000000000001", tenant_id: "00000000-0000-4000-8000-000000000002" }) }))).status).toBe(404);
  });
});
