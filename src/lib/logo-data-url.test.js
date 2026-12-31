import { describe, expect, it } from "vitest";
import { safeImageDataUrl } from "./logo-data-url";

describe("print image values", () => {
  it("keeps plain base64 pictures", () => {
    expect(safeImageDataUrl("data:image/png;base64,iVBORw0KGgo=")).toBe("data:image/png;base64,iVBORw0KGgo=");
  });
  it("refuses values that could break out of the image tag", () => {
    expect(safeImageDataUrl('data:image/png;base64,AAAA" onerror="alert(1)')).toBeNull();
    expect(safeImageDataUrl("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
    expect(safeImageDataUrl('data:image/png,"><script>alert(1)</script>')).toBeNull();
    expect(safeImageDataUrl(null)).toBeNull();
  });
});
