import React from "react";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, afterEach } from "vitest";
import ShareLinkDialog from "./ShareLinkDialog";
const payload = { title: "ChurchConnect", text: "Try ChurchConnect", url: "https://app.churchmanagementsuite.org/" };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("reviewed sharing", () => {
  it("does not share or copy when opening a preview", () => {
    const share = vi.fn(); const copy = vi.fn();
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
    render(<ShareLinkDialog label="Recommend ChurchConnect" payload={payload} />);
    fireEvent.click(screen.getByRole("button", { name: "Recommend ChurchConnect" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(share).not.toHaveBeenCalled(); expect(copy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(share).not.toHaveBeenCalled();
  });
  it("copies a reviewed message only on explicit action when native sharing is absent", async () => {
    const copy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
    render(<ShareLinkDialog label="Recommend ChurchConnect" payload={payload} />);
    fireEvent.click(screen.getByRole("button", { name: "Recommend ChurchConnect" }));
    fireEvent.click(screen.getByRole("button", { name: "Share message" }));
    await waitFor(() => expect(copy).toHaveBeenCalledWith(`${payload.text}\n${payload.url}`));
    expect(await screen.findByRole("status")).toHaveTextContent("Copied.");
  });
  it("treats a cancelled native share as cancellation, not a fallback copy", async () => {
    const copy = vi.fn();
    const share = vi.fn().mockRejectedValue(new DOMException("Cancelled", "AbortError"));
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: copy } });
    render(<ShareLinkDialog label="Recommend ChurchConnect" payload={payload} />);
    fireEvent.click(screen.getByRole("button", { name: "Recommend ChurchConnect" }));
    fireEvent.click(screen.getByRole("button", { name: "Share message" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Share message" })).not.toBeDisabled());
    expect(share).toHaveBeenCalledWith(payload); expect(copy).not.toHaveBeenCalled();
  });
  it("keeps text selectable when clipboard access fails", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) } });
    render(<ShareLinkDialog label="Recommend ChurchConnect" payload={payload} />);
    fireEvent.click(screen.getByRole("button", { name: "Recommend ChurchConnect" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy message" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("copy it manually"));
  });
});
