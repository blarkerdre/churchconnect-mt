import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SpotlightOverlay } from "./TourProvider";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({}) }));
vi.mock("@/contexts/TenantContext", () => ({ useTenant: () => ({}) }));
vi.mock("@/hooks/useSubFeature", () => ({ isTenantFeatureEnabled: () => true }));
const steps = [ { title: 'Welcome', body: 'Introduction' }, { title: 'Unavailable', selector: '[data-tour="missing"]', body: 'Hidden' }, { title: 'Last step', body: 'Finish here' } ];
beforeEach(() => { global.ResizeObserver = class { observe() {} disconnect() {} }; });
afterEach(cleanup);
describe('tour navigation', () => {
  it('skips missing targets in both directions and finishes once', () => {
    const close = vi.fn(); render(<SpotlightOverlay steps={steps} onClose={close} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('dialog', { name: 'Last step' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('dialog', { name: 'Welcome' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('does not hijack Enter on the Back button', () => {
    render(<SpotlightOverlay steps={steps} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Back' }), { key: 'Enter' });
    expect(screen.getByRole('dialog', { name: 'Last step' })).toBeInTheDocument();
  });
  it('closes with Escape and traps keyboard focus in the guide', () => {
    const close = vi.fn(); render(<SpotlightOverlay steps={steps} onClose={close} />);
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Close tour' })).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('shows Finish when the remaining target disappears', () => {
    document.body.innerHTML = '<button data-tour="temporary">Temporary</button>';
    const target = document.querySelector('[data-tour="temporary"]');
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ width: 100, height: 40 });
    const close = vi.fn();
    const list = [{ title: 'Intro', body: 'Start' }, { title: 'Conditional', selector: '[data-tour="temporary"]', body: 'Optional' }];
    const view = render(<SpotlightOverlay steps={list} onClose={close} />);
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
    target.remove();
    view.rerender(<SpotlightOverlay steps={[...list]} onClose={close} />);
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(close).toHaveBeenCalledTimes(1);
  });

});
