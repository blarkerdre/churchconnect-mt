import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import BroadcastAlertSection from "./BroadcastAlertSection";
const state = vi.hoisted(() => ({ roles: ["super_admin"], confirm: vi.fn(), update: vi.fn(), remove: vi.fn(), insert: vi.fn(), alert: { id: "alert-one", title: "Saved alert", message: "Original message", tenant_id: null, active: false, expires_at: null } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "me" }, roles: state.roles }) }));
vi.mock("@/components/shared/DeleteConfirmProvider", () => ({ useConfirmDelete: () => state.confirm }));
vi.mock("@/components/ui/TenantDialogHeader", () => ({ default: ({ children }) => <h2>{children}</h2> }));
vi.mock("@tanstack/react-query", () => ({ useQuery: ({ queryKey }) => ({ data: queryKey[0] === "platform-alerts-recent" ? [state.alert] : [] }), useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  const q = { eq: vi.fn(() => q), is: vi.fn(() => q), select: vi.fn(() => q), single: vi.fn(async () => ({ data: { id: "alert-one" }, error: null })), update: vi.fn(v => { state.update(v); return q; }), delete: vi.fn(() => { state.remove(); return q; }), insert: vi.fn(v => { state.insert(v); return q; }) }; return q;
} } }));
beforeEach(() => { state.roles = ["super_admin"]; state.confirm.mockReset(); state.update.mockReset(); state.remove.mockReset(); state.insert.mockReset(); });
afterEach(cleanup);
describe("broadcast management safety", () => {
  it("previews a draft without writing and preserves it", () => {
    render(<BroadcastAlertSection />);
    fireEvent.change(screen.getByLabelText("Message *"), { target: { value: "Christmas draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview Alert" }));
    expect(within(screen.getByRole("dialog")).getByText("Christmas draft")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));
    expect(screen.getByLabelText("Message *")).toHaveValue("Christmas draft");
    expect(state.insert).not.toHaveBeenCalled(); expect(state.update).not.toHaveBeenCalled();
  });
  it("updates an existing alert rather than creating another", async () => {
    render(<BroadcastAlertSection />); fireEvent.click(screen.getByRole("button", { name: "Edit", exact: true }));
    fireEvent.change(screen.getByLabelText("Message *"), { target: { value: "Updated message" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(state.update).toHaveBeenCalledWith(expect.objectContaining({ message: "Updated message", expires_at: null, active: false })));
    expect(state.insert).not.toHaveBeenCalled();
  });
  it("never deletes when password confirmation is cancelled", async () => {
    state.confirm.mockResolvedValue(false); render(<BroadcastAlertSection />);
    fireEvent.click(screen.getByRole("button", { name: "Delete", exact: true }));
    await waitFor(() => expect(state.confirm).toHaveBeenCalled()); expect(state.remove).not.toHaveBeenCalled();
  });
  it("deletes only after password confirmation succeeds", async () => {
    state.confirm.mockResolvedValue(true); render(<BroadcastAlertSection />);
    fireEvent.click(screen.getByRole("button", { name: "Delete", exact: true }));
    await waitFor(() => expect(state.remove).toHaveBeenCalledOnce());
  });
  it("hides management from ordinary church users", () => { state.roles = ["member"]; const { container } = render(<BroadcastAlertSection />); expect(container).toBeEmptyDOMElement(); });
});
