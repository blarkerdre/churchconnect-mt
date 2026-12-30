import { describe, expect, it, vi } from "vitest";
import { personalAccountProtected } from "./rules.ts";

function clientWith(subscription: any = { data: [], error: null }, override: any = { data: [], error: null }) {
  return { from: vi.fn((table: string) => ({
    select: () => ({ eq: (column: string, id: string) => {
      expect(column).toBe("user_id");
      expect(id).toBe("personal-user");
      return { limit: () => Promise.resolve(table === "personal_note_subscriptions" ? subscription : override) };
    } }),
  })) };
}

describe("personal account cleanup protection", () => {
  it("protects personal sign-ups even without any subscription or override", async () => {
    const client = clientWith();
    expect(await personalAccountProtected(client, { id: "personal-user", user_metadata: { account_type: "personal_notes" } })).toBe(true);
    expect(client.from).not.toHaveBeenCalled();
  });
  it.each(["trialing", "active", "past_due", "canceled", "expired"])("protects an existing %s subscription without a sign-up marker", async (status) => {
    expect(await personalAccountProtected(clientWith({ data: [{ user_id: "personal-user", status }], error: null }), { id: "personal-user" })).toBe(true);
  });
  it.each(["grant", "block", "expired"])("protects an existing %s admin override without a subscription", async (access) => {
    expect(await personalAccountProtected(clientWith(undefined, { data: [{ user_id: "personal-user", access }], error: null }), { id: "personal-user" })).toBe(true);
  });
  it("does not exempt an account with no personal sign-up or records", async () => {
    expect(await personalAccountProtected(clientWith(), { id: "personal-user" })).toBe(false);
  });
  it.each(["subscription", "override"])("fails closed when the %s lookup fails", async (lookup) => {
    const failure = { data: null, error: { message: "unavailable" } };
    const client = lookup === "subscription" ? clientWith(failure) : clientWith(undefined, failure);
    await expect(personalAccountProtected(client, { id: "personal-user" })).rejects.toThrow("cleanup skipped");
  });
});