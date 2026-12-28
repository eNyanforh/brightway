import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DegreeLinks from "../components/organizations/DegreeLinks";
import { campusApi } from "../api/campus";

vi.mock("../api/campus", () => ({ campusApi: { degrees: vi.fn(), degree: vi.fn() } }));
const mount = () => render(<MemoryRouter><DegreeLinks /></MemoryRouter>);
const active = { status: "ACTIVE" };
beforeEach(() => { vi.resetAllMocks(); });
afterEach(cleanup);

it("keeps pre-enrollment discovery and excludes staff-only and denied dashboards", async () => {
  campusApi.degrees.mockResolvedValue(["a","b","c"].map(campusId => ({ campusId })));
  campusApi.degree.mockResolvedValueOnce({ institution: "College A", me: active, offerings: [] })
    .mockResolvedValueOnce({ institution: "College B", me: null, teacher: true })
    .mockRejectedValueOnce({ status: 403 });
  mount();
  expect((await screen.findByRole("link")).getAttribute("href")).toBe("/campus/a/degree");
  expect(screen.queryByText(/College B/)).toBeNull();
});

it("withdraws a suspended student's personal link even while staff duties continue", async () => {
  campusApi.degrees.mockResolvedValue([{ campusId: "a" }]);
  campusApi.degree.mockResolvedValueOnce({ institution: "College", me: active, duties: [{}] })
    .mockResolvedValueOnce({ institution: "College", me: null, duties: [{}] });
  mount();
  await screen.findByRole("link");
  fireEvent.focus(window);
  await waitFor(() => expect(campusApi.degree).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("link")).toBeNull();
});
