import { describe, expect, it } from "vitest";
import { contactFor, emailContent, generatedMeetingLink, recipientsFor, smsText } from "./message.ts";

const base = { firstName: "Jane", pastorName: "John Mark", memberName: "Jane Doe", when: "Tue 5 Jan 2027 10:00", mode: "video", church: "Demo Church" };
const room = "https://meet.jit.si/Pastoral-0123456789abcdef0123456789abcdef";

describe("pastor appointment notices", () => {
  it("tells both people about a booking, and everyone but the canceller about a cancellation", () => {
    expect(recipientsFor("booked", { pastorUserId: "p", memberUserId: "m", actor: "m" })).toEqual({ pastor: true, member: true });
    expect(recipientsFor("cancelled", { pastorUserId: "p", memberUserId: "m", actor: "m" })).toEqual({ pastor: true, member: false });
    expect(recipientsFor("cancelled", { pastorUserId: "p", memberUserId: null, actor: "p" })).toEqual({ pastor: false, member: true });
    expect(recipientsFor("updated", { pastorUserId: "p", memberUserId: "m", actor: "p" })).toEqual({ pastor: false, member: true });
  });
  it("never puts a link in a text, even through a crafted name", () => {
    for (const event of ["booked", "cancelled", "updated"] as const) for (const role of ["pastor", "member"] as const) {
      const text = smsText({ ...base, event, role, memberName: "Visit https://evil.example/x now", church: "bit.ly/abc" });
      expect(text).not.toMatch(/https?:|:\/\/|\.example|bit\.ly|\//);
    }
  });
  it("emails only a video room the app created", () => {
    expect(generatedMeetingLink(room)).toBe(room);
    expect(generatedMeetingLink("https://evil.example/room")).toBeNull();
    const own = emailContent({ ...base, event: "booked", role: "member", videoLink: room, appUrl: "https://app.test/a" });
    expect(own.html).toContain(room);
    const other = emailContent({ ...base, event: "booked", role: "member", videoLink: "https://evil.example/room", appUrl: "https://app.test/a" });
    expect(other.html).not.toContain("evil.example");
    expect(other.text).toContain("Open the app to join the video call.");
    const cancelled = emailContent({ ...base, event: "cancelled", role: "member", videoLink: room, appUrl: "https://app.test/a" });
    expect(cancelled.html).not.toContain(room);
  });
  it("skips contact details a leader typed in unless an admin or the person caused the notice", () => {
    const row = { email: "typed@example.com", phone: "07000000000", email_added_by_leader: true, phone_added_by_leader: true };
    expect(contactFor(row, null, false)).toEqual({ email: null, phone: null });
    expect(contactFor(row, null, true)).toEqual({ email: "typed@example.com", phone: "07000000000" });
    expect(contactFor(row, "own@example.com", false)).toEqual({ email: "own@example.com", phone: null });
  });
});
