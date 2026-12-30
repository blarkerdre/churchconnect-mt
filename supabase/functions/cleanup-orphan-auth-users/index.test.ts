import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("npm:@supabase/supabase-js@2", () => ({ createClient: mocks.createClient }));
vi.mock("npm:@supabase/supabase-js@2/cors", () => ({ corsHeaders: {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
} }));

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.clearAllMocks(); });

describe("daily cleanup handler", () => {
  it.each(["personal_signup", "expired_subscription", "blocked_override", "lookup_failure"])(
    "never deletes or clears records for %s", async (kind) => {
      const user = { id: "personal-user", created_at: "2020-01-01T00:00:00Z", email_confirmed_at: "2020-01-01T00:01:00Z",
        user_metadata: kind === "personal_signup" ? { account_type: "personal_notes" } : {} };
      const deleteUser = vi.fn();
      const destructiveWrite = vi.fn();
      const auditInsert = vi.fn().mockResolvedValue({ error: null });
      const client = {
        auth: { admin: { listUsers: vi.fn().mockResolvedValue({ data: { users: [user] }, error: null }), deleteUser } },
        from: vi.fn((table: string) => ({
          select: () => ({ eq: () => ({ limit: () => Promise.resolve(
            kind === "lookup_failure" ? { data: null, error: { message: "offline" } } : {
              data: (kind === "expired_subscription" && table === "personal_note_subscriptions") ||
                (kind === "blocked_override" && table === "personal_note_overrides") ? [{ user_id: user.id }] : [], error: null,
            },
          ) }) }),
          delete: destructiveWrite, update: destructiveWrite, insert: auditInsert,
        })),
        rpc: vi.fn(),
      };
      mocks.createClient.mockReturnValue(client);
      let handler: (request: Request) => Promise<Response>;
      vi.stubGlobal("Deno", { env: { get: () => "test-only" }, serve: (fn: typeof handler) => { handler = fn; } });
      await import("./index.ts");
      const response = await handler!(new Request("https://example.test/cleanup", {
        method: "POST", headers: { "x-cron-secret": "test-only" },
      }));
      expect(response.status).toBe(200);
      const result = await response.json();
      expect(result).toMatchObject({ scanned: 1, deleted: 0, skipped: 1 });
      expect(deleteUser).not.toHaveBeenCalled();
      expect(destructiveWrite).not.toHaveBeenCalled();
      expect(client.rpc).not.toHaveBeenCalled();
      if (kind === "lookup_failure") expect(result.errors).toHaveLength(1);
      else expect(result.errors).toHaveLength(0);
    },
  );
});