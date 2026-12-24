import { describe, expect, it } from "vitest";
import { EVENTS, recordNotice, stateAllows } from "./message.ts";

const base = { firstName: "Jane", church: "Demo Church" };

describe("pastoral case and life event notices", () => {
  it("never puts a link or the confidential case subject in a text", () => {
    const crafted = "Visit https://evil.example/x now";
    for (const kind of ["case", "life_event"] as const) for (const event of EVENTS[kind]) for (const role of ["requester", "team"] as const) {
      const { sms } = recordNotice({ ...base, kind, event, role, church: "bit.ly/abc", status: "In Progress", careType: crafted,
        subject: "Marriage trouble www.evil.example", subtype: "naming_dedication", subjectName: crafted, eventDate: "2027-01-05", pastorNames: [crafted] });
      expect(sms).not.toMatch(/https?:|:\/\/|\.example|bit\.ly|www\./);
      expect(sms).not.toContain("Marriage trouble");
    }
  });
  it("tells the requester the new case status", () => {
    const n = recordNotice({ ...base, kind: "case", event: "status_changed", role: "requester", status: "Resolved", subject: "Prayer" });
    expect(n.sms).toBe("Hi Jane, your pastoral care request is now Resolved. Details are in the church app. - Demo Church");
    expect(n.rows).toContainEqual(["Request", "Prayer"]);
  });
  it("words life event notices by who is being told", () => {
    const life = { ...base, kind: "life_event" as const, subtype: "marriage", subjectName: "Ada Obi", eventDate: "2027-02-14" };
    expect(recordNotice({ ...life, event: "submitted", role: "approver" }).sms).toContain("awaiting your review");
    expect(recordNotice({ ...life, event: "approved", role: "team" }).sms).toContain("you have been assigned to a Marriage life event for Ada Obi on 14/02/2027");
    expect(recordNotice({ ...life, event: "approved", role: "requester", pastorNames: ["John Mark"] }).sms).toContain("approved. Assigned pastor(s): John Mark.");
    expect(recordNotice({ ...life, event: "rejected", role: "requester" }).sms).toContain("was not approved");
  });
  it("sends nothing when the saved record has moved on", () => {
    expect(stateAllows("life_event", "submitted", "awaiting_leader")).toBe(true);
    expect(stateAllows("life_event", "submitted", "approved")).toBe(false);
    expect(stateAllows("life_event", "approved", "rejected")).toBe(false);
    expect(stateAllows("life_event", "rejected", "rejected")).toBe(true);
    expect(stateAllows("case", "status_changed", "In Progress")).toBe(true);
  });
});
