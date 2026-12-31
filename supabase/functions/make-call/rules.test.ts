import { describe, expect, it } from "vitest";
import { phoneBelongsToFollowup } from "./rules.ts";

describe("follow-up team calls", () => {
  it("allows the number of the person the follow-up is about, in any format", () => {
    expect(phoneBelongsToFollowup("+447911123456", ["07911 123456"])).toBe(true);
  });
  it("refuses any other church contact's number", () => {
    expect(phoneBelongsToFollowup("+447911999999", ["07911 123456"])).toBe(false);
  });
  it("refuses when the follow-up person has no number saved", () => {
    expect(phoneBelongsToFollowup("+447911123456", [null, ""])).toBe(false);
    expect(phoneBelongsToFollowup("", [""])).toBe(false);
  });
});
