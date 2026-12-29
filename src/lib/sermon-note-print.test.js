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

describe("print logo", () => {
  it("accepts only inline raster pictures and escapes them into the page", async () => {
    const { safeLogoSrc, buildHtml } = await import("./sermon-note-print");
    expect(safeLogoSrc("data:image/png;base64,iVBORw0KGgo=")).toBe("data:image/png;base64,iVBORw0KGgo=");
    expect(safeLogoSrc('data:image/png;base64,AAAA" onerror="alert(1)')).toBeNull();
    expect(safeLogoSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(safeLogoSrc("data:text/html,<script>alert(1)</script>")).toBeNull();
    const html = buildHtml({ note: { title: "T", content: "<p>x</p>" }, logo: 'data:image/png;base64,AAAA"><script>alert(1)</script>', churchName: "C" });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=");
  });
});
