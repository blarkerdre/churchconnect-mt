import { describe, expect, it } from "vitest";
import { pastoralRequestMemberId } from "./pastoral-request";
describe("pastoral case member selection", () => {
  it("lets pastoral staff record care for the selected member", () => {
    expect(pastoralRequestMemberId({ canLogForMember: true, selectedMember: { id: "other" }, myMember: { id: "self" } })).toBe("other");
  });
  it("does not use another member for an ordinary member's request", () => {
    expect(pastoralRequestMemberId({ canLogForMember: false, selectedMember: { id: "other" }, myMember: { id: "self" } })).toBe("self");
  });
  it("defaults to the caller's own record", () => {
    expect(pastoralRequestMemberId({ canLogForMember: true, myMember: { id: "self" } })).toBe("self");
  });
});
