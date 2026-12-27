import { describe, it, vi, expect, afterEach } from "vitest";
import { act, renderHook, waitFor, cleanup } from "@testing-library/react";
import { useTourCompletion, notifyTourCompletion, resetTourCompletions } from "./useTourCompletion";
const state = vi.hoisted(() => ({ user: { id: 'tour-user-one' }, read: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: () => state.read() }; return chain;
} } }));
afterEach(cleanup);
describe('tour completion reset and account isolation', () => {
  it('reset immediately updates existing hook instances', async () => {
    state.user = { id: 'tour-reset-user' }; state.read.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useTourCompletion('members-v1'));
    await waitFor(() => expect(result.current.completed).toBe(false));
    act(() => notifyTourCompletion(state.user.id, 'members-v1'));
    expect(result.current.completed).toBe(true);
    act(() => resetTourCompletions(state.user.id));
    expect(result.current.completed).toBe(false);
  });
  it('does not reuse completion when the signed-in user changes', async () => {
    state.user = { id: 'tour-complete-user' }; state.read.mockResolvedValue({ data: null, error: null });
    notifyTourCompletion(state.user.id, 'members-v1');
    const { result, rerender } = renderHook(() => useTourCompletion('members-v1'));
    await waitFor(() => expect(result.current.completed).toBe(true));
    state.user = { id: 'tour-new-user' }; rerender();
    await waitFor(() => expect(result.current.completed).toBe(false));
  });
  it('does not auto-run a tour when the saved completion read fails', async () => {
    state.user = { id: 'tour-error-user' }; state.read.mockResolvedValue({ data: null, error: { message: 'offline' } });
    const { result } = renderHook(() => useTourCompletion('members-v1'));
    await waitFor(() => expect(state.read).toHaveBeenCalled());
    expect(result.current.completed).toBeNull();
  });
});
