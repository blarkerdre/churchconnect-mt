import { describe, expect, it } from "vitest";
import { offlineUserFrom } from "@/lib/offline-signin";

const token = (sub) => `x.${btoa(JSON.stringify({ sub }))}.y`;
const session = (id, sub = id) => ({ user: { id, email: "a@b.c" }, access_token: token(sub), refresh_token: "r" });

describe("opening the app without internet", () => {
  it("lets the account this device's notes belong to back in", () => {
    expect(offlineUserFrom(session("u1"), "u1")?.id).toBe("u1");
  });
  it("refuses a saved sign-in edited to name another person", () => {
    expect(offlineUserFrom(session("victim", "u1"), "victim")).toBeNull();
    expect(offlineUserFrom(session("victim"), "u1")).toBeNull();
  });
  it("refuses when the device holds nobody's notes or the record is incomplete", () => {
    expect(offlineUserFrom(session("u1"), null)).toBeNull();
    expect(offlineUserFrom({ user: { id: "u1" } }, "u1")).toBeNull();
    expect(offlineUserFrom(null, "u1")).toBeNull();
  });
});
