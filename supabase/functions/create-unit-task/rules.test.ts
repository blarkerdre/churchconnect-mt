import { describe, expect, it, vi } from "vitest";

vi.mock("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({}) }));

import { TASK_DESCRIPTION_MAX, TASK_TITLE_MAX, taskText } from "./rules.ts";

describe("unit task text", () => {
  it("accepts an ordinary task and tidies it", () => {
    const r = taskText({ title: "  Set up chairs ", description: "Before <b>9am</b>", unit_name: "Ushers" }, false);
    expect(r).toEqual({ title: "Set up chairs", description: "Before 9am", unit_name: "Ushers", problem: null });
  });
  it("refuses a title or description that is too long", () => {
    expect(taskText({ title: "x".repeat(TASK_TITLE_MAX + 1), description: "", unit_name: "Ushers" }, true).problem).toMatch(/150/);
    expect(taskText({ title: "ok", description: "x".repeat(TASK_DESCRIPTION_MAX + 1), unit_name: "Ushers" }, true).problem).toMatch(/2000/);
  });
  it("lets only church admins include a web link", () => {
    const input = { title: "Read this", description: "See https://example.org/rota", unit_name: "Ushers" };
    expect(taskText(input, false).problem).toMatch(/Only church admins/);
    expect(taskText(input, true).problem).toBeNull();
  });
  it("refuses requests for passwords or codes from anyone", () => {
    expect(taskText({ title: "Urgent", description: "Reply with your password", unit_name: "Ushers" }, true).problem).toBeTruthy();
  });
});
