import { describe, expect, it } from "vitest";
import { escHtml, tenantPageUrl } from "./tenant-link.ts";

describe("church links in emails", () => {
  it("builds the church's own page link from a normal web address", () => {
    expect(tenantPageUrl("wci-cardiff", "settings")).toBe("https://app.churchmanagementsuite.org/t/wci-cardiff/settings");
  });
  it("never puts markup from a crafted web address into the link", () => {
    const url = tenantPageUrl('x"><a href="https://evil.example">win</a>', "my-profile");
    expect(url).toBe("https://app.churchmanagementsuite.org/my-profile");
    expect(escHtml('a"><b>')).toBe("a&quot;&gt;&lt;b&gt;");
  });
});
