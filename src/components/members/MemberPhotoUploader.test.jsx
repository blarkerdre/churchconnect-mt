import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DeleteConfirmProvider } from "@/components/shared/DeleteConfirmProvider";
import MemberPhotoUploader from "./MemberPhotoUploader";

const state = vi.hoisted(() => ({ verify: vi.fn(), upload: vi.fn(), remove: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "admin", email: "admin@example.com" } }) }));
vi.mock("@/hooks/useSignedMemberPhoto", () => ({ useSignedMemberPhoto: () => ({ url: null }) }));
vi.mock("@/components/exams/DangerConfirmDialog", () => ({ default: () => null }));
vi.mock("@/lib/image-upload", () => ({
  uploadProfilePhoto: state.upload, removeOldProfilePhoto: state.remove,
  friendlyUploadError: e => e.message, ACCEPTED_PHOTO_TYPES: "image/png",
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { signInWithPassword: state.verify },
  from: () => ({ update: values => {
    state.update(values);
    const chain = { eq: (...args) => { state.eq(...args); return chain; }, then: resolve => resolve({ error: null }) };
    return chain;
  } }),
} }));

const member = { id: "member-one", first_name: "Sample", last_name: "Member", photo_url: "member-member-one/old.jpg" };
let client;
let onChange;
function openUploader(tenantId = "church-one") {
  client = new QueryClient();
  onChange = vi.fn();
  render(<QueryClientProvider client={client}><DeleteConfirmProvider>
    <MemberPhotoUploader member={member} tenantId={tenantId} onChange={onChange} />
  </DeleteConfirmProvider></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Choose member profile photo"), {
    target: { files: [new File(["photo"], "photo.png", { type: "image/png" })] },
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  state.verify.mockResolvedValue({ error: null });
  state.upload.mockResolvedValue("member-member-one/new.jpg");
  state.remove.mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); client?.clear(); });

describe("admin member photo password requirement", () => {
  it("does not upload or save when password confirmation is cancelled", async () => {
    openUploader();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(state.upload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel", exact: true }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(state.update).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("does not upload or save after an incorrect admin password", async () => {
    state.verify.mockResolvedValue({ error: { message: "Invalid password" } });
    openUploader();
    fireEvent.change(screen.getByPlaceholderText("Your account password"), { target: { value: "wrong" } });
    fireEvent.click(screen.getByRole("button", { name: "Change photo", exact: true }));
    await waitFor(() => expect(state.verify).toHaveBeenCalledWith({ email: "admin@example.com", password: "wrong" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Change photo", exact: true })).toBeEnabled());
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(state.upload).not.toHaveBeenCalled();
    expect(state.update).not.toHaveBeenCalled();
  });
  it("uploads and saves in the member's church only after the admin password is verified", async () => {
    const order = [];
    state.verify.mockImplementation(async () => { order.push("verified"); return { error: null }; });
    state.upload.mockImplementation(async () => { order.push("uploaded"); return "member-member-one/new.jpg"; });
    openUploader();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    fireEvent.change(screen.getByPlaceholderText("Your account password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Change photo", exact: true }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("member-member-one/new.jpg"));
    expect(order).toEqual(["verified", "uploaded"]);
    expect(state.upload).toHaveBeenCalledWith(expect.objectContaining({ folder: "member-member-one", tenantId: "church-one" }));
    expect(state.update).toHaveBeenCalledWith({ photo_url: "member-member-one/new.jpg" });
    expect(state.eq.mock.calls).toEqual([["id", "member-one"], ["tenant_id", "church-one"]]);
    expect(state.remove).toHaveBeenCalledWith("member-member-one/old.jpg", "member-member-one/new.jpg");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["members"] });
  });
  it("refuses a photo change without a church context", () => {
    openUploader(null);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(state.upload).not.toHaveBeenCalled();
    expect(state.update).not.toHaveBeenCalled();
  });
});