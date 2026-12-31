import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import ScoreboardNicknamesCard from "./ScoreboardNicknamesCard";

const state = vi.hoisted(() => ({
  confirm: vi.fn(),
  rpc: vi.fn(),
  audit: vi.fn(),
  rows: [{ user_id: "person-one", nickname: "RudeName1", email: "sample@example.com", joined_at: "2026-12-30T10:00:00Z", total_count: 1 }],
}));
vi.mock("@/components/shared/DeleteConfirmProvider", () => ({ useConfirmDelete: () => state.confirm }));
vi.mock("@/lib/audit", () => ({ logAudit: (...args) => state.audit(...args) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-query", () => ({
  keepPreviousData: undefined,
  useQuery: () => ({ data: state.rows, isLoading: false, isError: false, refetch: vi.fn() }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...args) => state.rpc(...args) } }));

beforeEach(() => {
  state.confirm.mockReset();
  state.audit.mockReset();
  state.rpc.mockReset();
  state.rpc.mockResolvedValue({ data: "RudeName1", error: null });
});
afterEach(cleanup);

describe("removing a scoreboard nickname", () => {
  it("lists the nickname with the person's email", () => {
    render(<ScoreboardNicknamesCard />);
    expect(screen.getByText("RudeName1")).toBeInTheDocument();
    expect(screen.getByText(/sample@example\.com/)).toBeInTheDocument();
  });

  it("removes nothing when the password confirmation is cancelled", async () => {
    state.confirm.mockResolvedValue(false);
    render(<ScoreboardNicknamesCard />);
    fireEvent.click(screen.getByRole("button", { name: "Remove nickname RudeName1" }));
    await waitFor(() => expect(state.confirm).toHaveBeenCalledWith(expect.objectContaining({ itemName: "RudeName1" })));
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("removes that person's nickname only after the password is confirmed, and records it", async () => {
    state.confirm.mockResolvedValue(true);
    render(<ScoreboardNicknamesCard />);
    fireEvent.click(screen.getByRole("button", { name: "Remove nickname RudeName1" }));
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith("admin_remove_scoreboard_nickname", { _user_id: "person-one" }));
    await waitFor(() => expect(state.audit).toHaveBeenCalledWith("personal_notes_nickname_removed", "personal_scoreboard_names", "person-one", expect.objectContaining({ nickname: "RudeName1" })));
  });
});
