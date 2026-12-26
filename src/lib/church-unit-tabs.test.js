import { describe, it, expect } from "vitest";
import { churchUnitTabs } from "./church-unit-tabs";

describe("churchUnitTabs", () => {
  it("shows both tabs when nothing is switched off", () => {
    expect(churchUnitTabs([], false)).toEqual(["attendance", "tasks"]);
  });
  it("hides Unit Tasks when Unit Tasks is switched off", () => {
    expect(churchUnitTabs(["/unit-tasks"], false)).toEqual(["attendance"]);
  });
  it("keeps Unit Tasks when only Attendance is switched off", () => {
    expect(churchUnitTabs(["/attendance"], false)).toEqual(["tasks"]);
  });
  it("shows nothing when both are switched off", () => {
    expect(churchUnitTabs(["/attendance", "/unit-tasks"], false)).toEqual([]);
  });
  it("platform admins always see both", () => {
    expect(churchUnitTabs(["/attendance", "/unit-tasks"], true)).toEqual(["attendance", "tasks"]);
  });
});
