import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import RecruitmentBoard from "../components/opportunities/RecruitmentBoard";
import { opportunitiesApi as api } from "../api/opportunities";

afterEach(() => vi.restoreAllMocks());

async function openBoard(board) {
  vi.spyOn(api, "recruitmentBoard").mockResolvedValue({ id: "job", team: [], ...board });
  vi.spyOn(api, "reviews").mockResolvedValue({ items: [] });
  render(<RecruitmentBoard organizationId="org" selected={{ id: "job", name: "No matching applicant" }} />);
  return within(await screen.findByRole("group", { name: "Vacancy utilization" }));
}

it("keeps vacancy totals independent of filtered rows and marks only confirmed hires as filled", async () => {
  const user = userEvent.setup();
  const summary = await openBoard({ capacity: 2, used: 2, counts: { OFFER_ACCEPTED: 1, HIRED: 1, REJECTED: 1 } });
  expect(screen.getByText("No applications match these filters.")).toBeTruthy();
  expect(summary.getByText("3 applications")).toBeTruthy();
  expect(summary.getByText("1 held for candidates")).toBeTruthy();
  expect(summary.getByText("1 hired")).toBeTruthy();
  expect(summary.getByText("0 remaining")).toBeTruthy();
  expect(summary.queryByText("All positions filled")).toBeNull();

  api.recruitmentBoard.mockResolvedValueOnce({ id: "job", team: [], capacity: 2, used: 2,
    counts: { HIRED: 2, REJECTED: 1 } });
  await user.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText("All positions filled")).toBeTruthy();
  expect(screen.getByText("2 hired")).toBeTruthy();
  expect(screen.getByText("0 held for candidates")).toBeTruthy();
});

it("does not infer free places or full capacity for historical jobs with unknown capacity", async () => {
  const summary = await openBoard({ capacity: null, used: 1, counts: { HIRED: 1 } });
  expect(summary.getByText("Capacity not set")).toBeTruthy();
  expect(summary.getByText("1 application")).toBeTruthy();
  expect(summary.getByText("1 hired")).toBeTruthy();
  expect(summary.queryByText(/remaining|All positions filled/)).toBeNull();
});
