import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import StudentInvitations from "../components/organizations/StudentInvitations";
import { campusApi } from "../api/campus";

vi.mock("../api/campus", () => ({ campusApi: {
  invitations: vi.fn(), inviteStudent: vi.fn(), respondStudent: vi.fn(), revokeStudent: vi.fn(),
} }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const row = { id: "inv", engine: "TVET", recipient: { username: "student" }, institution: "Test College", expiresAt: "2030-02-01", state: "PENDING" };

it("sends and revokes a scoped invitation", async () => {
  const user = userEvent.setup();
  campusApi.invitations.mockResolvedValueOnce([]).mockResolvedValueOnce([row]).mockResolvedValue([]);
  render(<StudentInvitations id="org" engine="TVET" />);
  await screen.findByText("No invitations yet.");
  await user.type(screen.getByLabelText("BrightWay username"), "student");
  await user.click(screen.getByRole("button", { name: "Send invitation" }));
  expect(campusApi.inviteStudent).toHaveBeenCalledWith("org", "TVET", "student");
  await user.click(await screen.findByRole("button", { name: "Revoke" }));
  expect(campusApi.revokeStudent).toHaveBeenCalledWith("org", "inv");
  await screen.findByText("Invitation revoked.");
});
it.each(["Accept", "Decline"])("allows a student to %s without sending an account ID", async label => {
  const user = userEvent.setup();
  campusApi.invitations.mockResolvedValueOnce([row]).mockResolvedValue([]);
  render(<StudentInvitations id="org" />);
  await user.click(await screen.findByRole("button", { name: label }));
  expect(campusApi.respondStudent).toHaveBeenCalledWith("org", "inv", label.toUpperCase());
  await waitFor(() => expect(screen.queryByText(/Test College/)).toBeNull());
});
