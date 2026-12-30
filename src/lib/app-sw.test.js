import { describe, expect, it } from "vitest";
import { appSwAllowed } from "@/lib/app-sw";

const at = (hostname, over = {}) => appSwAllowed({ prod: true, framed: false, hostname, search: "", ...over });

describe("where the offline copy of the app may be installed", () => {
  it("is allowed on the published app and its own domains", () => {
    expect(at("churchconnect-mt.lovable.app")).toBe(true);
    expect(at("app.churchmanagementsuite.org")).toBe(true);
    expect(at("preview-v2--shop.example.com")).toBe(true);
  });

  it("is refused in previews, development, frames and when switched off", () => {
    expect(at("id-preview--1edfff3c-782e-429b-b0ad-97087fdfd80e.lovable.app")).toBe(false);
    expect(at("preview-3--churchconnect-mt.lovable.app")).toBe(false);
    expect(at("project--1edfff3c-782e-429b-b0ad-97087fdfd80e-dev.lovable.app")).toBe(false);
    expect(at("abc.lovableproject.com")).toBe(false);
    expect(at("beta.lovable.dev")).toBe(false);
    expect(at("app.churchmanagementsuite.org", { prod: false })).toBe(false);
    expect(at("app.churchmanagementsuite.org", { framed: true })).toBe(false);
    expect(at("app.churchmanagementsuite.org", { search: "?sw=off" })).toBe(false);
  });
});
