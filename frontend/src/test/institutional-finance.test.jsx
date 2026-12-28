import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import InstitutionalFinance from "../components/billing/InstitutionalFinance";
import { setReadIdentity } from "../api/read-cache";

const statement = { grantId: "consent", expires: "2099-01-01T00:00:00Z", invoices: [
  { id: "private", year: "2029", term: "Summer", issued: "2029-01-01", due: "2029-01-02", currency: "LRD",
    cents: "10003", outstanding: "1", lines: [], entries: [{ action: "PAYMENT", id: "ABC", date: "2029-01-01", cents: "10002" }] },
] };
const response = data => Response.json({ success: true, data });
const denied = () => Response.json({ success: false, message: "Access denied" }, { status: 403 });
function toggle() { fireEvent.click(screen.getByRole("button", { name: /institutional fees|close institutional/i })); }

it("never reuses sponsor balances and clears them on focus", async () => {
  setReadIdentity("personal", "first");
  const fetcher = vi.fn().mockResolvedValueOnce(response(statement)).mockResolvedValueOnce(response({ grantId: "consent" })).mockResolvedValueOnce(denied());
  vi.stubGlobal("fetch", fetcher);
  render(<InstitutionalFinance campusId="one" linkId="sponsor" />);
  toggle();
  await screen.findByText(/Receipt ABC/);
  expect(screen.getByText("Outstanding · LRD 0.01")).toBeTruthy();
  expect(screen.queryByText("Record manual payment")).toBeNull();
  fireEvent.focus(window);
  expect(screen.queryByText(/Receipt ABC/)).toBeNull();
  toggle(); toggle();
  await screen.findByText("Access denied");
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it("rejects a delayed statement after financial consent was withdrawn", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(statement)).mockResolvedValueOnce(denied()));
  render(<InstitutionalFinance campusId="one" linkId="sponsor" />);
  toggle();
  await screen.findByText("Access denied");
  expect(screen.queryByText(/Receipt ABC/)).toBeNull();
});

it("discards a late learner response after an account switch", async () => {
  let finish;
  vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(response({ invoices: [] })));
  const view = render(<InstitutionalFinance key="first" campusId="one" />);
  toggle();
  view.rerender(<InstitutionalFinance key="second" campusId="one" />);
  toggle();
  await screen.findByText("No invoices issued.");
  await act(async () => finish(response(statement)));
  expect(screen.queryByText(/Receipt ABC/)).toBeNull();
});

it("withdraws sponsor data when a revalidation request stalls", async () => {
  vi.useFakeTimers();
  try {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(statement)).mockResolvedValueOnce(response({ grantId: "consent" }))
      .mockReturnValueOnce(new Promise(() => {})));
    render(<InstitutionalFinance campusId="one" linkId="sponsor" />);
    await act(async () => { toggle(); await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText(/Receipt ABC/)).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(15001); });
    expect(screen.queryByText(/Receipt ABC/)).toBeNull();
  } finally { vi.useRealTimers(); }
});
