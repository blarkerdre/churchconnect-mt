import { describe, it, expect } from "vitest";
import { pageUrl } from "./page-url";

describe("pageUrl", () => {
  it("points each page at itself on the main site address", () => {
    expect(pageUrl("/")).toBe("https://app.churchmanagementsuite.org/");
    expect(pageUrl("/notes")).toBe("https://app.churchmanagementsuite.org/notes");
    expect(pageUrl("/trust/")).toBe("https://app.churchmanagementsuite.org/trust");
  });
});
