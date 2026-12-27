import { describe, it, expect } from "vitest";
import { sanitizeNoteHtml } from "./sermon-note-print";

describe("sanitizeNoteHtml", () => {
  it("strips scripts, event handlers, inline styles and unsafe URLs", () => {
    const dirty =
      '<p style="color:red" onclick="alert(1)">Note</p>' +
      '<script>alert(2)</script>' +
      '<img src="javascript:alert(3)" onerror="alert(4)" alt="pic">' +
      '<img src="data:image/svg+xml,<svg onload=alert(5)>">';
    const clean = sanitizeNoteHtml(dirty);
    expect(clean).toContain("<p>Note</p>");
    expect(clean).not.toContain("script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("style=");
    expect(clean).not.toContain("javascript:");
    expect(clean).not.toContain("data:image");
  });

  it("turns Bible reference links into plain spans while keeping text", () => {
    const clean = sanitizeNoteHtml('<p>Read <a href="https://example.com">John 3:16</a></p>');
    expect(clean).toBe('<p>Read <span class="ref">John 3:16</span></p>');
  });
});