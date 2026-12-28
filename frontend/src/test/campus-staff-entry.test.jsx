import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CampusActivationEntry from "../components/organizations/CampusActivationEntry";
import { campusApi } from "../api/campus";

vi.mock("../api/campus", () => ({ campusApi: { onboarding: vi.fn(), workspace: vi.fn() } }));
const view = id => <MemoryRouter><CampusActivationEntry id={id} /></MemoryRouter>;
const workspace = (id, keys) => ({ organization: { id }, areas: keys.map(key => ({ key })) });
const degree = "Open Higher education";
beforeEach(() => {
  vi.resetAllMocks();
  campusApi.onboarding.mockRejectedValue({ status: 403 });
});
afterEach(cleanup);

it("opens scoped staff links and withdraws them on focus after revocation", async () => {
  campusApi.workspace.mockResolvedValueOnce(workspace("a", ["overview", "degree"])).mockRejectedValueOnce({ status: 403 });
  render(view("a"));
  expect((await screen.findByText(degree)).getAttribute("href")).toBe("/campus/a/degree");
  fireEvent.focus(window);
  await waitFor(() => expect(campusApi.workspace).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("link")).toBeNull();
});

it("drops prior institutional access when switching organizations", async () => {
  campusApi.workspace.mockResolvedValueOnce(workspace("a", ["overview", "degree"]))
    .mockResolvedValueOnce(workspace("b", ["overview", "billing"]));
  const { rerender } = render(view("a"));
  await screen.findByText(degree);
  rerender(view("b"));
  expect((await screen.findByText("Open Virtual Campus")).getAttribute("href")).toBe("/campus/b");
  expect(screen.queryByText(degree)).toBeNull();
});

it("keeps primary setup available without reading a staff workspace", async () => {
  campusApi.onboarding.mockResolvedValue({ eligible: true, draft: { version: 1 } });
  render(view("a"));
  expect((await screen.findByText("Resume Campus setup")).getAttribute("href")).toBe("/campus/a/setup");
  expect(campusApi.workspace).not.toHaveBeenCalled();
});
