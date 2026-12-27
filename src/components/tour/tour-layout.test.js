import { describe, it, expect, vi } from "vitest";
import { visibleTarget, tooltipPosition } from "./tour-layout";
import { resolveSteps } from "./tours";

describe("tour availability and layout", () => {
  it("keeps the tooltip inside the viewport after scrolling", () => {
    const p = tooltipPosition({ top: 900, left: 1200, width: 200, height: 100 }, 360, 240, 1280, 1000);
    expect(p.left).toBe(908); expect(p.top).toBe(648);
  });
  it("places a tooltip below a target when space allows", () => {
    expect(tooltipPosition({ top: 100, left: 100, width: 100, height: 40 }, 360, 240, 1280, 1800)).toEqual({ left: 12, top: 152 });
  });
  it("centres an untargeted introduction within the viewport", () => {
    expect(tooltipPosition(null, 360, 240, 1280, 1800)).toEqual({ left: 460, top: 780 });
  });
  it("ignores hidden copies and finds the displayed target", () => {
    document.body.innerHTML = '<div hidden><button data-tour="sample">Hidden</button></div><button data-tour="sample">Visible</button>';
    document.querySelectorAll('button').forEach(el => vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ width: 100, height: 40 }));
    expect(visibleTarget('[data-tour="sample"]').textContent).toBe("Visible");
    document.body.innerHTML = '';
  });
  it("returns no target for missing or inactive content", () => {
    document.body.innerHTML = '<div role="tabpanel" data-state="inactive"><button data-tour="sample">Hidden</button></div>';
    expect(visibleTarget('[data-tour="sample"]')).toBeNull();
    expect(visibleTarget('[data-tour="missing"]')).toBeNull();
    document.body.innerHTML = '';
  });
  it("does not offer tours for switched-off modules", () => {
    expect(resolveSteps("members-v1", { isFeatureEnabled: p => p !== "/members" })).toEqual([]);
  });
  it("omits new note guidance when personal access has lapsed", () => {
    expect(resolveSteps("personal-notes-v1", { canWrite: false }).some(s => s.selector.includes('sn-new'))).toBe(false);
    expect(resolveSteps("personal-notes-v1", { canWrite: true }).some(s => s.selector.includes('sn-new'))).toBe(true);
  });
  it("keeps role-specific member actions out of the member tour", () => {
    const steps = resolveSteps("members-v1", { isAdmin: false, isLeader: false });
    expect(steps.some(s => s.selector.includes('members-import') || s.selector.includes('members-add'))).toBe(false);
  });
});

describe('phone navigation targets', () => {
  it('skips the closed offscreen sidebar', () => {
    document.body.innerHTML = '<aside><nav data-tour="sidebar-nav"></nav></aside>';
    vi.spyOn(document.querySelector('aside'), 'getBoundingClientRect').mockReturnValue({ left: -288, right: 0, width: 288, height: 673 });
    vi.spyOn(document.querySelector('nav'), 'getBoundingClientRect').mockReturnValue({ width: 288, height: 300 });
    expect(visibleTarget('[data-tour="sidebar-nav"]')).toBeNull();
    document.body.innerHTML = '';
  });
});
