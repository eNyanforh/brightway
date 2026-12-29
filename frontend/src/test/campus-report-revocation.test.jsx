import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import MyCampus from "../components/grade-school/MyCampus";
import { schoolApi } from "../api/grade-school";
import { tvetApi } from "../api/tvet";

vi.mock("../api/grade-school", () => ({ schoolApi: { guardians: vi.fn(), guardianReport: vi.fn() } }));
vi.mock("../api/tvet", () => ({ tvetApi: { supporterReport: vi.fn() } }));
vi.mock("../components/grade-school/AcademicReport", () => ({ default: () => <p>Private grades</p> }));
vi.mock("../components/tvet/TvetReport", () => ({ default: () => <p>Private training</p> }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it.each(["SCHOOL", "TVET"])("clears revoked %s reports on focus and ignores stale reads", async engine => {
  const row = { id: "link", schoolName: "Example", status: "CONFIRMED", engine,
    student: { fullName: "Private learner" }, registrations: [{ id: "reg", period: "2026", status: "ACTIVE" }] };
  schoolApi.guardians.mockResolvedValueOnce({ items: [row] }).mockResolvedValue({ items: [] });
  const report = engine === "TVET" ? tvetApi.supporterReport : schoolApi.guardianReport;
  let finish;
  report.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<MemoryRouter><MyCampus guardians /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: /View 2026/ }));
  if (engine === "SCHOOL") {
    await act(async () => finish({ engine }));
    await screen.findByText("Private grades");
  }
  fireEvent.focus(window);
  if (engine === "TVET") await act(async () => finish({ engine }));
  await screen.findByText("No guardian requests");
  expect(screen.queryByText(/Private/)).toBeNull();
  expect(report.mock.calls[0][1].aborted).toBe(true);
});
