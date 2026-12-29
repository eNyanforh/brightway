import { render, screen, isInaccessible, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { opportunitiesApi } from "../api/opportunities";
import MyApplications from "../components/opportunities/MyApplications";

it("distinguishes an expired job offer from a refusal, withdrawal and an unclassified closure", async () => {
  const outcomes = ["Expired", "Declined", "Withdrawn", undefined];
  const items = outcomes.map((offerOutcome, i) => ({
    id: String(i),
    opportunitySnapshot: { organization: "Institute", title: "Field officer " + i },
    submittedAt: "2030-01-01T00:00:00Z",
    status: "NOT_SELECTED",
    jobStage: "OFFER_DECLINED",
    offerOutcome,
  }));
  const mine = vi.spyOn(opportunitiesApi, "mine").mockResolvedValue({ items });
  try {
    render(<MemoryRouter><MyApplications /></MemoryRouter>);
    const links = await screen.findAllByRole("link");
    expect(links).toHaveLength(items.length);
    for (const [index, label] of ["Offer expired", "Offer declined", "Offer withdrawn", "Offer closed"].entries()) {
      const badge = within(links[index]).getByText(label);
      expect(isInaccessible(badge)).toBe(false);
      expect(screen.getByRole("link", { name: new RegExp("Field officer " + index + ".*" + label) })).toBe(links[index]);
    }
  } finally {
    mine.mockRestore();
  }
});
