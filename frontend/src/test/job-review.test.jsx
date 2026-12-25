import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import JobReview from "../components/opportunities/JobReview";
import ApplicationHistory from "../components/opportunities/ApplicationHistory";

it("keeps private notes out of applicant stage messages and requires confirmation", async () => {
  const user = userEvent.setup(), save = vi.fn();
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    render(<JobReview app={{ recruitment: { role: "HIRING_MANAGER", canNote: true, moves: ["FINAL_SELECTION"], notes: [] } }} save={save} />);
    await user.click(screen.getByText(/Private recruitment notes/));
    await user.type(screen.getByLabelText("Private note"), "Check references");
    await user.click(screen.getByText("Add private note"));
    expect(save).toHaveBeenCalledWith({ action: "NOTE", body: "Check references" });
    await user.selectOptions(screen.getByLabelText("Next stage"), "FINAL_SELECTION");
    await user.type(screen.getByLabelText("Message to applicant"), "You have been selected.");
    await user.click(screen.getByText("Update stage"));
    expect(save).toHaveBeenCalledTimes(1);
    await user.click(screen.getByText("Update stage"));
    expect(save).toHaveBeenLastCalledWith({ action: "MOVE", stage: "FINAL_SELECTION", message: "You have been selected." });
  } finally { confirm.mockRestore(); }
});
it("shows screening in applicant history while retaining legacy status labels", () => {
  render(<ApplicationHistory events={[
    { id: "1", toStatus: "UNDER_REVIEW", createdAt: "2027-01-01" },
    { id: "2", jobStage: "SCREENING", toStatus: "UNDER_REVIEW", createdAt: "2027-01-02" },
  ]} />);
  expect(screen.getByText("Under review")).toBeTruthy();
  expect(screen.getByText("Screening")).toBeTruthy();
});
