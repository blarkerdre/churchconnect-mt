import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import MessagePreview from "./MessagePreview";

vi.mock("@/components/ui/TenantDialogHeader", () => ({ default: ({ children }) => <h2>{children}</h2> }));
afterEach(cleanup);

describe("local message preview", () => {
  it("opens and closes without a send action and retains the draft", () => {
    render(<MessagePreview channel="email" subject="Christmas" message={"Peace\nand joy"} recipientCount={3} />);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Christmas")).toBeInTheDocument();
    expect(screen.getByText("3 recipients")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /send/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByText("Peace and joy")).toBeInTheDocument();
  });
  it("does not interpret message markup as HTML", () => {
    render(<MessagePreview channel="announcement" message={'<img src=x onerror="alert(1)">'} audience="All Members" />);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByText('<img src=x onerror="alert(1)">')).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
  it("shows the selected SMS picture locally", () => {
    render(<MessagePreview channel="sms" message="Merry Christmas" picture={{ preview: "blob:local-picture" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("img", { name: "Message attachment preview" })).toHaveAttribute("src", "blob:local-picture");
  });
  it("does not open a blank draft", () => {
    render(<MessagePreview channel="email" message="  " />);
    expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
  });
});