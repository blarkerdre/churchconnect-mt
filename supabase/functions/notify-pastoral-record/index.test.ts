import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ scheduler: false, lookup: vi.fn() }));
vi.mock("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({
  from: () => { const q = { select: () => q, eq: () => q, maybeSingle: state.lookup }; return q; },
}) }));
vi.mock("npm:@supabase/supabase-js@2/cors", () => ({ corsHeaders: {} }));
vi.mock("npm:zod@3", async () => await import("zod"));
vi.mock("../_shared/scheduler-auth.ts", () => ({ isAuthorizedScheduler: async () => state.scheduler }));
vi.mock("../_shared/sms-sender.ts", () => ({ resolveSmsFrom: vi.fn() }));
vi.mock("../_shared/sms-quota.ts", () => ({ checkSmsQuota: vi.fn() }));
vi.mock("../_shared/managed-email.ts", () => ({ sendRawManagedEmail: vi.fn() }));
vi.mock("../_shared/notice-dedupe.ts", () => ({ emailSentRecently: vi.fn(), smsSentRecently: vi.fn() }));
vi.mock("../_shared/sender-guard.ts", () => ({ tenantSuspended: vi.fn(), featureDisabled: vi.fn(), authorIsChurchAdmin: vi.fn() }));
vi.mock("../_shared/call-bridge.ts", () => ({ normalizeCallNumber: vi.fn() }));
let handler: (req: Request) => Promise<Response>;
const ids = { record_id: "00000000-0000-4000-8000-000000000001", tenant_id: "00000000-0000-4000-8000-000000000002" };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  handler(new Request("https://example.test", { method: "POST", headers, body: JSON.stringify(body) }));
beforeAll(async () => {
  vi.stubGlobal("Deno", { env: { get: () => "test-only" }, serve: (fn: typeof handler) => { handler = fn; } });
  await import("./index.ts");
});
beforeEach(() => { state.scheduler = false; state.lookup.mockResolvedValue({ data: null, error: null }); });
describe("pastoral case and life event notice access", () => {
  it("refuses anyone but the trusted saved-record job, signed-in people included", async () => {
    expect((await post({ ...ids, kind: "case", event: "status_changed" }, { Authorization: "Bearer someone" })).status).toBe(401);
  });
  it("requires a notice that belongs to the kind of record", async () => {
    state.scheduler = true;
    expect((await post({ ...ids, kind: "case", event: "approved" })).status).toBe(400);
  });
  it("sends nothing for a record that does not exist", async () => {
    state.scheduler = true;
    expect((await post({ ...ids, kind: "life_event", event: "submitted" })).status).toBe(404);
  });
});
