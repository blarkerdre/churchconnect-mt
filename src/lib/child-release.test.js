import { describe, expect, it } from "vitest";
import { releaseErrorMessage } from "./child-release";

describe("refused child release", () => {
  const now = Date.parse("2027-01-03T10:00:00Z");
  it("passes on the server's own wording", () => {
    expect(releaseErrorMessage({ message: "Adult is not on the authorised pickup list" }, now)).toBe("Adult is not on the authorised pickup list");
  });
  it("counts down the 5 tries after a wrong code", () => {
    expect(releaseErrorMessage({ id: "c", failed_release_attempts: 1, release_locked_until: null }, now)).toContain("4 tries left");
    expect(releaseErrorMessage({ id: "c", failed_release_attempts: 4, release_locked_until: null }, now)).toContain("1 try left");
  });
  it("says PIN and code release is paused for 15 minutes after the fifth wrong code", () => {
    const msg = releaseErrorMessage({ id: "c", failed_release_attempts: 0, release_locked_until: "2027-01-03T10:15:00Z" }, now);
    expect(msg).toContain("Try again in 15 minutes");
    expect(msg).toContain("leader");
  });
  it("never reads a refusal as a success", () => {
    expect(releaseErrorMessage({}, now)).not.toBe("");
  });
});
